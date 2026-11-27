import type { EntityType, RejectionReason } from './entityTypes';

export interface RawCandidate {
  type: EntityType;
  value: string;
  start: number;
  end: number;
  preRejectedReason?: RejectionReason;
  preRejectedDetail?: string;
}

const ASCII_ALNUM_RE = /[A-Za-z0-9]/;

function isAlnumAt(text: string, idx: number): boolean {
  if (idx < 0 || idx >= text.length) return false;
  return ASCII_ALNUM_RE.test(text[idx]!);
}

const EMAIL_LOCAL_CHAR_RE = /[A-Za-z0-9._%+-]/;
const EMAIL_DOMAIN_CHAR_RE = /[A-Za-z0-9.-]/;

/**
 * Extracts email candidates in strict O(N) time by anchoring on `@` symbols
 * instead of scanning long alphanumeric/hyphen runs with a regex prefix.
 * Trims trailing `.` / `-` that belongs to surrounding prose.
 */
export function extractEmailCandidates(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];
  let searchFrom = 0;

  while (searchFrom < text.length) {
    const atIdx = text.indexOf('@', searchFrom);
    if (atIdx === -1) break;
    searchFrom = atIdx + 1;

    // Walk backward from '@' (cap at 256 to stay strictly O(1) per '@' while still flagging oversized locals)
    let start = atIdx;
    let stepsBack = 0;
    while (start > 0 && stepsBack < 256 && EMAIL_LOCAL_CHAR_RE.test(text[start - 1]!)) {
      start -= 1;
      stepsBack += 1;
    }

    // No local part before '@'
    if (start === atIdx) continue;

    // Walk forward from '@' (cap at 512 to stay O(1) per '@')
    let end = atIdx + 1;
    let stepsFwd = 0;
    while (end < text.length && stepsFwd < 512 && EMAIL_DOMAIN_CHAR_RE.test(text[end]!)) {
      end += 1;
      stepsFwd += 1;
    }

    // Trim trailing '.' and '-' punctuation
    while (end > atIdx + 1 && (text[end - 1] === '.' || text[end - 1] === '-')) {
      end -= 1;
    }

    if (end <= atIdx + 1) continue;

    results.push({
      type: 'EMAIL',
      value: text.slice(start, end),
      start,
      end,
    });

    searchFrom = Math.max(searchFrom, end);
  }

  return results;
}

/**
 * Extracts PAN candidates ([A-Z]{5}[0-9]{4}[A-Z], case-insensitive) with non-alphanumeric boundaries.
 */
export function extractPanCandidates(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];
  const re = /[A-Za-z]{5}[0-9]{4}[A-Za-z]/g;
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    if (isAlnumAt(text, start - 1) || isAlnumAt(text, end)) {
      continue;
    }

    results.push({
      type: 'PAN',
      value: match[0],
      start,
      end,
    });
  }

  return results;
}

/**
 * Extracts IPv4 dotted-digit runs (3+ dot-separated groups) and IPv6 colon-hex runs.
 */
export function extractIpCandidates(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];

  // IPv4 / dotted numeric runs with 3+ groups (4 groups = IPv4 candidate, 5+ = rejected IPv4)
  const ipv4Re = /\d+(?:\.\d+){3,}/g;
  let match: RegExpExecArray | null;

  while ((match = ipv4Re.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const value = match[0];

    // If preceded immediately by 'v' or 'V' (e.g. v2.4.1.7) or preceded by "version "
    const before = text.slice(Math.max(0, start - 16), start);
    const hasLetterBefore = start > 0 && /[A-Za-z]/.test(text[start - 1]!);
    const isVersionPrefix =
      /(?:^|[^A-Za-z0-9])v$/i.test(before) ||
      /\bversion\s*[:=]?\s*$/i.test(before);

    if (isVersionPrefix) {
      results.push({
        type: 'IP_ADDRESS',
        value,
        start,
        end,
        preRejectedReason: 'VERSION_STRING',
        preRejectedDetail: 'Preceded by version prefix',
      });
      continue;
    }

    if (hasLetterBefore || (end < text.length && /[A-Za-z]/.test(text[end]!))) {
      continue;
    }

    results.push({
      type: 'IP_ADDRESS',
      value,
      start,
      end,
    });
  }

  // IPv6 runs: at least two colons among hex/colon/dot characters
  const ipv6Re = /[0-9A-Fa-f:.]{2,}/g;
  while ((match = ipv6Re.exec(text)) !== null) {
    let start = match.index;
    let end = start + match[0].length;

    // Trim trailing dots if outside IPv4-mapped tail
    while (end > start && text[end - 1] === '.') {
      end -= 1;
    }
    while (start < end && text[start] === '.') {
      start += 1;
    }

    const value = text.slice(start, end);
    const colonCount = (value.match(/:/g) ?? []).length;
    if (colonCount < 2) {
      continue;
    }

    // Must not be glued to non-hex ASCII letters
    if (
      (start > 0 && /[G-Zg-z]/.test(text[start - 1]!)) ||
      (end < text.length && /[G-Zg-z]/.test(text[end]!))
    ) {
      continue;
    }

    results.push({
      type: 'IP_ADDRESS',
      value,
      start,
      end,
    });
  }

  return results;
}

/**
 * Extracts whole numeric runs: digits joined by single separators (space, hyphen, dot, parentheses),
 * never crossing line breaks.
 * Prevents matching phone-like slices inside longer credit cards or Aadhaar numbers.
 */
export function extractNumericRuns(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];
  // Linear-time run matcher: disjoint separator-before-digits blocks
  const runRe =
    /(?:\+\d+|\(\d{1,4}\)[ .-]?\d+|\d+)(?:(?:[ .-]\(\d{1,4}\)[ .-]?|\(\d{1,4}\)[ .-]?|[ .-])\d+)*/g;

  let match: RegExpExecArray | null;
  while ((match = runRe.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const value = match[0];

    // Do not match runs directly glued to ASCII letters (e.g. ID123456789012 or 1234567890ABC)
    const charBefore = start > 0 ? text[start - 1]! : '';
    const charAfter = end < text.length ? text[end]! : '';
    if (/[A-Za-z]/.test(charBefore) || /[A-Za-z]/.test(charAfter)) {
      continue;
    }

    // Skip 4+ dot-separated numeric groups without '+' (handled by IPv4 detector)
    if (!value.startsWith('+') && /^\d+(?:\.\d+){3,}$/.test(value)) {
      continue;
    }

    results.push({
      type: 'PHONE', // temporary placeholder; classified by length & structure in detector
      value,
      start,
      end,
    });
  }

  return results;
}

/**
 * Extracts developer secret & credential candidates:
 * API keys (OpenAI/Anthropic/Stripe/GitHub/AWS/Google/Slack), JWTs, and PEM private key blocks.
 */
export function extractSecretCandidates(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];
  const patterns: RegExp[] = [
    // PEM private key header+body+footer (single-line or multi-line)
    /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----[\s\S]{0,4096}?-----END (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/g,
    // JWT tokens (3 base64url segments starting with eyJ)
    /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{8,}\b/g,
    // Well-known secret prefixes (OpenAI, Anthropic, Stripe, GitHub, AWS, Google, Slack)
    /\b(?:sk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{20,}|(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}|gh[pous]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{24,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,})\b/g,
  ];

  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      results.push({
        type: 'SECRET',
        value: match[0],
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }

  return results;
}
