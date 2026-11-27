import { deriveConfidence } from './confidence';
import type {
  DetectedEntity,
  DetectionResult,
  DetectOptions,
  EntityType,
  RejectedCandidate,
} from './entityTypes';
import { resolveOverlaps } from './overlapResolver';
import {
  extractEmailCandidates,
  extractIpCandidates,
  extractNumericRuns,
  extractPanCandidates,
  extractSecretCandidates,
} from './patterns';
import {
  validateAadhaar,
  validateCreditCard,
  validateEmail,
  validateIPv4,
  validateIPv6,
  validatePAN,
  validatePhone,
  validateSecret,
} from './validators';

function makeEntityId(prefix: string, idx: number, start: number, end: number): string {
  return `${prefix}_${idx}_${start}_${end}`;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function recordAccepted(
  accepted: DetectedEntity[],
  nextId: () => number,
  type: EntityType,
  raw: string,
  start: number,
  end: number,
  outcome: {
    canonical: string;
    status: DetectedEntity['status'];
    metadata: DetectedEntity['metadata'];
  },
  options: DetectOptions,
): void {
  const headerBoost = options.headerHintType === type;
  accepted.push({
    id: makeEntityId('ent', nextId(), start, end),
    type,
    value: raw,
    canonical: outcome.canonical,
    start,
    end,
    status: outcome.status,
    confidence: deriveConfidence(outcome.status, headerBoost),
    metadata: headerBoost ? { ...outcome.metadata, headerBoost: true } : outcome.metadata,
  });
}

function recordRejected(
  rejected: RejectedCandidate[],
  nextId: () => number,
  type: EntityType,
  raw: string,
  start: number,
  end: number,
  outcome: { reason: RejectedCandidate['reason']; detail?: string },
): void {
  rejected.push({
    id: makeEntityId('rej', nextId(), start, end),
    type,
    value: raw,
    start,
    end,
    reason: outcome.reason,
    detail: outcome.detail,
  });
}

function classifyNumericRun(
  raw: string,
  start: number,
  end: number,
  options: DetectOptions,
  accepted: DetectedEntity[],
  rejected: RejectedCandidate[],
  nextId: () => number,
): void {
  const digits = raw.replace(/\D/g, '');
  const hasPlus = raw.startsWith('+');
  const hasParens = raw.includes('(') || raw.includes(')');
  const hasDots = raw.includes('.');
  const startsWithDoubleZero = raw.startsWith('00');

  // Phone-specific indicators: leading +, leading 00, parens, or dots (when not IPv4)
  if (hasPlus || hasParens || hasDots || startsWithDoubleZero) {
    const outcome = validatePhone(raw);
    if (outcome.ok) {
      recordAccepted(accepted, nextId, 'PHONE', raw, start, end, outcome, options);
    } else if (hasPlus || startsWithDoubleZero || hasParens) {
      recordRejected(rejected, nextId, 'PHONE', raw, start, end, outcome);
    }
    return;
  }

  // Credit Card range: 13-19 digits without +, 00, (), or dots
  if (digits.length >= 13 && digits.length <= 19) {
    const outcome = validateCreditCard(raw);
    if (outcome.ok) {
      recordAccepted(accepted, nextId, 'CREDIT_CARD', raw, start, end, outcome, options);
    } else {
      recordRejected(rejected, nextId, 'CREDIT_CARD', raw, start, end, outcome);
    }
    return;
  }

  // 12 digits: could be bare 91-prefixed Indian mobile (91-9876543210) OR 12-digit Aadhaar
  if (digits.length === 12) {
    if (/^91[ -][6-9]\d{4}[ -]?\d{5}$/.test(raw) || /^91[ -][6-9]\d{9}$/.test(raw)) {
      const phoneOutcome = validatePhone(raw);
      if (phoneOutcome.ok) {
        const headerBoost = options.headerHintType === 'PHONE';
        accepted.push({
          id: makeEntityId('ent', nextId(), start, end),
          type: 'PHONE',
          value: raw,
          canonical: phoneOutcome.canonical,
          start,
          end,
          status: phoneOutcome.status,
          confidence: deriveConfidence(phoneOutcome.status, headerBoost),
          metadata: headerBoost ? { ...phoneOutcome.metadata, headerBoost: true } : phoneOutcome.metadata,
        });
        return;
      }
    }

    const aadhaarOutcome = validateAadhaar(raw);
    if (aadhaarOutcome.ok) {
      const headerBoost = options.headerHintType === 'AADHAAR';
      accepted.push({
        id: makeEntityId('ent', nextId(), start, end),
        type: 'AADHAAR',
        value: raw,
        canonical: aadhaarOutcome.canonical,
        start,
        end,
        status: aadhaarOutcome.status,
        confidence: deriveConfidence(aadhaarOutcome.status, headerBoost),
        metadata: headerBoost ? { ...aadhaarOutcome.metadata, headerBoost: true } : aadhaarOutcome.metadata,
      });
    } else {
      rejected.push({
        id: makeEntityId('rej', nextId(), start, end),
        type: 'AADHAAR',
        value: raw,
        start,
        end,
        reason: aadhaarOutcome.reason,
        detail: aadhaarOutcome.detail,
      });
    }
    return;
  }

  // 20+ digits: longer numeric run (e.g. embedded bank ref or overlong number)
  if (digits.length >= 20) {
    rejected.push({
      id: makeEntityId('rej', nextId(), start, end),
      type: 'CREDIT_CARD',
      value: raw,
      start,
      end,
      reason: 'EMBEDDED_IN_LONGER_RUN',
      detail: `${digits.length}-digit run exceeds card/Aadhaar lengths`,
    });
    return;
  }

  // 10 or 11 digits: try phone (Indian mobile or separator-delimited NANP)
  if (digits.length === 10 || digits.length === 11) {
    const phoneOutcome = validatePhone(raw);
    if (phoneOutcome.ok) {
      const headerBoost = options.headerHintType === 'PHONE';
      accepted.push({
        id: makeEntityId('ent', nextId(), start, end),
        type: 'PHONE',
        value: raw,
        canonical: phoneOutcome.canonical,
        start,
        end,
        status: phoneOutcome.status,
        confidence: deriveConfidence(phoneOutcome.status, headerBoost),
        metadata: headerBoost ? { ...phoneOutcome.metadata, headerBoost: true } : phoneOutcome.metadata,
      });
    }
  }
}

function addTypedCandidate(
  type: EntityType,
  raw: string,
  start: number,
  end: number,
  options: DetectOptions,
  accepted: DetectedEntity[],
  rejected: RejectedCandidate[],
  nextId: () => number,
  validator: (value: string) => ReturnType<typeof validateEmail>,
): void {
  const outcome = validator(raw);
  if (outcome.ok) {
    const headerBoost = options.headerHintType === type;
    accepted.push({
      id: makeEntityId('ent', nextId(), start, end),
      type,
      value: raw,
      canonical: outcome.canonical,
      start,
      end,
      status: outcome.status,
      confidence: deriveConfidence(outcome.status, headerBoost),
      metadata: headerBoost ? { ...outcome.metadata, headerBoost: true } : outcome.metadata,
    });
  } else {
    rejected.push({
      id: makeEntityId('rej', nextId(), start, end),
      type,
      value: raw,
      start,
      end,
      reason: outcome.reason,
      detail: outcome.detail,
    });
  }
}

/**
 * Pure, deterministic PII detection pipeline over UTF-16 strings.
 * Never mutates input. Returns sorted non-overlapping entities + rejected candidates.
 */
export function detectPii(text: string, options: DetectOptions = {}): DetectionResult {
  const startedAt = nowMs();

  if (text.length === 0) {
    return {
      entities: [],
      rejected: [],
      stats: { candidatesExamined: 0, durationMs: 0 },
    };
  }

  let seq = 0;
  const nextId = () => {
    seq += 1;
    return seq;
  };

  const accepted: DetectedEntity[] = [];
  const rejected: RejectedCandidate[] = [];
  let candidatesExamined = 0;

  // 1. Emails
  const emailCandidates = extractEmailCandidates(text);
  candidatesExamined += emailCandidates.length;
  for (const c of emailCandidates) {
    addTypedCandidate('EMAIL', c.value, c.start, c.end, options, accepted, rejected, nextId, validateEmail);
  }

  // 2. PANs
  const panCandidates = extractPanCandidates(text);
  candidatesExamined += panCandidates.length;
  for (const c of panCandidates) {
    addTypedCandidate('PAN', c.value, c.start, c.end, options, accepted, rejected, nextId, validatePAN);
  }

  // 3. IP Addresses (v4 & v6)
  const ipCandidates = extractIpCandidates(text);
  candidatesExamined += ipCandidates.length;
  for (const c of ipCandidates) {
    if (c.preRejectedReason) {
      rejected.push({
        id: makeEntityId('rej', nextId(), c.start, c.end),
        type: 'IP_ADDRESS',
        value: c.value,
        start: c.start,
        end: c.end,
        reason: c.preRejectedReason,
        detail: c.preRejectedDetail,
      });
      continue;
    }

    const validator = c.value.includes(':') ? validateIPv6 : validateIPv4;
    addTypedCandidate('IP_ADDRESS', c.value, c.start, c.end, options, accepted, rejected, nextId, validator);
  }

  // 4. Developer Secrets & Credentials
  const secretCandidates = extractSecretCandidates(text);
  candidatesExamined += secretCandidates.length;
  for (const c of secretCandidates) {
    addTypedCandidate('SECRET', c.value, c.start, c.end, options, accepted, rejected, nextId, validateSecret);
  }

  // 5. Whole numeric runs (Credit Cards, Aadhaar, Phone)
  const numericRuns = extractNumericRuns(text);
  candidatesExamined += numericRuns.length;
  for (const run of numericRuns) {
    classifyNumericRun(run.value, run.start, run.end, options, accepted, rejected, nextId);
  }

  // 6. Resolve overlaps deterministically
  const entities = resolveOverlaps(accepted);

  // Filter out rejected candidates that are completely contained inside a kept accepted entity
  // using binary search over sorted entities (O(R log E)).
  const filteredRejected = rejected.filter((rej) => {
    let lo = 0;
    let hi = entities.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const ent = entities[mid]!;
      if (rej.start >= ent.start && rej.end <= ent.end) {
        return false;
      }
      if (rej.start < ent.start) {
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }
    return true;
  });
  filteredRejected.sort((a, b) => a.start - b.start || a.end - b.end);

  const durationMs = Math.max(0, nowMs() - startedAt);

  return {
    entities,
    rejected: filteredRejected,
    stats: {
      candidatesExamined,
      durationMs,
    },
  };
}
