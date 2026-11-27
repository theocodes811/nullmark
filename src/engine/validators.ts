import {
  AcceptedValidationStatus,
  EntityMetadata,
  IpScope,
  RejectionReason,
} from './entityTypes';
import { detectCardNetwork, isValidLuhn } from './luhn';
import { isValidVerhoeff } from './verhoeff';

export type ValidationOutcome =
  | {
      ok: true;
      canonical: string;
      status: AcceptedValidationStatus;
      metadata: EntityMetadata;
    }
  | {
      ok: false;
      reason: RejectionReason;
      detail?: string;
    };

const PAN_HOLDER_TYPES: Record<string, string> = {
  A: 'Association of Persons',
  B: 'Body of Individuals',
  C: 'Company',
  F: 'Firm / Partnership',
  G: 'Government',
  H: 'Hindu Undivided Family',
  J: 'Artificial Juridical Person',
  L: 'Local Authority',
  P: 'Individual',
  T: 'Trust',
};

export function validateEmail(raw: string): ValidationOutcome {
  const atIdx = raw.indexOf('@');
  if (atIdx <= 0 || atIdx !== raw.lastIndexOf('@')) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Missing or multiple @' };
  }

  const local = raw.slice(0, atIdx);
  const domain = raw.slice(atIdx + 1);

  if (local.length === 0 || local.length > 64 || domain.length === 0 || domain.length > 253) {
    return { ok: false, reason: 'LENGTH_INVALID', detail: 'Email part length out of bounds' };
  }

  if (
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !/^[A-Za-z0-9._%+-]+$/.test(local)
  ) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid email local part' };
  }

  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid email domain dots' };
  }

  const labels = domain.split('.');
  if (labels.length < 2) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Domain lacks TLD' };
  }

  for (const label of labels) {
    if (
      label.length === 0 ||
      label.length > 63 ||
      label.startsWith('-') ||
      label.endsWith('-') ||
      !/^[A-Za-z0-9-]+$/.test(label)
    ) {
      return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid domain label' };
    }
  }

  const tld = labels[labels.length - 1]!;
  if (!/^[A-Za-z]{2,}$/.test(tld)) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid TLD' };
  }

  return {
    ok: true,
    canonical: raw.toLowerCase(),
    status: 'STRUCTURE_VALID',
    metadata: {},
  };
}

export function validatePAN(raw: string): ValidationOutcome {
  const upper = raw.toUpperCase();
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(upper)) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'PAN format mismatch' };
  }

  const holderChar = upper[3]!;
  const holderType = PAN_HOLDER_TYPES[holderChar];
  if (holderType) {
    return {
      ok: true,
      canonical: upper,
      status: 'STRUCTURE_VALID',
      metadata: { holderType: `${holderType} (${holderChar})` },
    };
  }

  return {
    ok: true,
    canonical: upper,
    status: 'PATTERN_MATCH',
    metadata: { holderType: `Unrecognized holder code (${holderChar})` },
  };
}

function classifyIPv4Scope(octets: readonly [number, number, number, number]): IpScope {
  const [a, b, c] = octets;
  if (a === 127) return 'loopback';
  if (a === 10) return 'private';
  if (a === 172 && b >= 16 && b <= 31) return 'private';
  if (a === 192 && b === 168) return 'private';
  if (a === 169 && b === 254) return 'link-local';
  if (a === 192 && b === 0 && c === 2) return 'documentation';
  if (a === 198 && b === 51 && c === 100) return 'documentation';
  if (a === 203 && b === 0 && c === 113) return 'documentation';
  return 'public';
}

export function validateIPv4(raw: string): ValidationOutcome {
  const parts = raw.split('.');
  if (parts.length !== 4) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'IPv4 must have exactly 4 octets' };
  }

  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid IPv4 octet syntax' };
    }
    const val = Number(part);
    if (val < 0 || val > 255) {
      return {
        ok: false,
        reason: 'OCTET_OUT_OF_RANGE',
        detail: `Octet ${part} exceeds 0-255`,
      };
    }
    octets.push(val);
  }

  const canonical = octets.join('.');
  const scope = classifyIPv4Scope([octets[0]!, octets[1]!, octets[2]!, octets[3]!]);

  return {
    ok: true,
    canonical,
    status: 'STRUCTURE_VALID',
    metadata: {
      ipVersion: 'IPv4',
      ipScope: scope,
    },
  };
}

function classifyIPv6Scope(groups: readonly string[]): IpScope {
  const joined = groups.join(':');
  if (joined === '0000:0000:0000:0000:0000:0000:0000:0001') {
    return 'loopback';
  }
  const firstVal = parseInt(groups[0]!, 16);
  // fe80::/10
  if ((firstVal & 0xffc0) === 0xfe80) {
    return 'link-local';
  }
  // fc00::/7 (unique local)
  if ((firstVal & 0xfe00) === 0xfc00) {
    return 'private';
  }
  // 2001:0db8::/32 (documentation)
  if (groups[0] === '2001' && groups[1] === '0db8') {
    return 'documentation';
  }
  return 'public';
}

export function validateIPv6(raw: string): ValidationOutcome {
  if (!raw.includes(':')) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'No colon in IPv6 candidate' };
  }

  // Reject MAC address lookalikes: 6 pairs of 2 hex chars without ::
  if (/^[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5}$/.test(raw)) {
    return { ok: false, reason: 'TIMESTAMP_OR_MAC', detail: 'MAC address lookalike' };
  }

  // Reject timestamps like 12:30:45 or 12:30:45.123
  if (/^\d{1,2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)) {
    return { ok: false, reason: 'TIMESTAMP_OR_MAC', detail: 'Timestamp lookalike' };
  }

  // Check for multiple '::'
  const firstDoubleColon = raw.indexOf('::');
  if (firstDoubleColon !== -1 && raw.indexOf('::', firstDoubleColon + 2) !== -1) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Multiple :: compressions' };
  }

  // Reject leading/trailing single colon like ':1' or '1:'
  if (
    (raw.startsWith(':') && !raw.startsWith('::')) ||
    (raw.endsWith(':') && !raw.endsWith('::'))
  ) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Dangling single colon' };
  }

  const expandSegmentList = (part: string, allowIpv4Tail: boolean): string[] | null => {
    if (part === '') return [];
    const tokens = part.split(':');
    const out: string[] = [];

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i]!;
      if (tok.includes('.')) {
        if (!allowIpv4Tail || i !== tokens.length - 1) {
          return null;
        }
        const ipv4Res = validateIPv4(tok);
        if (!ipv4Res.ok) {
          return null;
        }
        const octets = ipv4Res.canonical.split('.').map(Number);
        const hi = ((octets[0]! << 8) | octets[1]!).toString(16).padStart(4, '0');
        const lo = ((octets[2]! << 8) | octets[3]!).toString(16).padStart(4, '0');
        out.push(hi, lo);
      } else {
        if (!/^[0-9A-Fa-f]{1,4}$/.test(tok)) {
          return null;
        }
        out.push(tok.toLowerCase().padStart(4, '0'));
      }
    }
    return out;
  };

  let expanded: string[];
  if (firstDoubleColon !== -1) {
    const leftRaw = raw.slice(0, firstDoubleColon);
    const rightRaw = raw.slice(firstDoubleColon + 2);
    // IPv4 tail is allowed at the end of rightRaw (or leftRaw only if rightRaw is empty, though standard IPv4-mapped puts it on right)
    const left = expandSegmentList(leftRaw, false);
    const right = expandSegmentList(rightRaw, true);
    if (!left || !right) {
      return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid IPv6 hex group' };
    }
    const missing = 8 - (left.length + right.length);
    if (missing < 1) {
      return { ok: false, reason: 'FORMAT_INVALID', detail: 'Too many IPv6 groups for ::' };
    }
    expanded = [...left, ...Array<string>(missing).fill('0000'), ...right];
  } else {
    const groups = expandSegmentList(raw, true);
    if (!groups || groups.length !== 8) {
      return { ok: false, reason: 'FORMAT_INVALID', detail: 'IPv6 requires 8 groups' };
    }
    expanded = groups;
  }

  return {
    ok: true,
    canonical: expanded.join(':'),
    status: 'STRUCTURE_VALID',
    metadata: {
      ipVersion: 'IPv6',
      ipScope: classifyIPv6Scope(expanded),
    },
  };
}

export function validateCreditCard(raw: string): ValidationOutcome {
  // Allowed characters: digits, single spaces or hyphens (no dots, parens, plus)
  if (!/^\d+(?:[ -]\d+)*$/.test(raw)) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Invalid card separators' };
  }

  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) {
    return { ok: false, reason: 'LENGTH_INVALID', detail: 'Card length outside 13-19' };
  }

  const networkInfo = detectCardNetwork(digits);
  if (networkInfo && !networkInfo.validLengths.includes(digits.length)) {
    return {
      ok: false,
      reason: 'LENGTH_INVALID',
      detail: `${networkInfo.network} expects length ${networkInfo.validLengths.join('/')}`,
    };
  }

  if (!isValidLuhn(digits)) {
    return {
      ok: false,
      reason: 'LUHN_FAILED',
      detail: 'Luhn mod-10 checksum failed',
    };
  }

  return {
    ok: true,
    canonical: digits,
    status: 'CHECKSUM_VALID',
    metadata: networkInfo ? { network: networkInfo.network } : {},
  };
}

export function validateAadhaar(raw: string): ValidationOutcome {
  const isContiguous = /^\d{12}$/.test(raw);
  const isGrouped = /^\d{4}([ -])\d{4}\1\d{4}$/.test(raw);

  if (!isContiguous && !isGrouped) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Aadhaar must be 12 digits or 4-4-4' };
  }

  const digits = raw.replace(/\D/g, '');
  const firstDigit = digits.charCodeAt(0) - 48;
  if (firstDigit < 2 || firstDigit > 9) {
    return {
      ok: false,
      reason: 'FIRST_DIGIT_INVALID',
      detail: 'Aadhaar cannot begin with 0 or 1',
    };
  }

  if (isValidVerhoeff(digits)) {
    return {
      ok: true,
      canonical: digits,
      status: 'CHECKSUM_VALID',
      metadata: {},
    };
  }

  if (isGrouped) {
    return {
      ok: true,
      canonical: digits,
      status: 'PATTERN_MATCH',
      metadata: {},
    };
  }

  return {
    ok: false,
    reason: 'VERHOEFF_FAILED',
    detail: 'Contiguous 12-digit number failed Verhoeff checksum',
  };
}

export function validatePhone(raw: string): ValidationOutcome {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');

  // Reject obvious ISO / standard dates like 2026-11-27 or 27-11-2026
  if (/^\d{4}[-.]\d{2}[-.]\d{2}$/.test(trimmed) || /^\d{2}[-.]\d{2}[-.]\d{4}$/.test(trimmed)) {
    return { ok: false, reason: 'FORMAT_INVALID', detail: 'Date string' };
  }

  // 1. Indian mobile with +91 prefix
  if (/^\+91(?:[ .-]|$)/.test(trimmed) || /^\+91[6-9]\d{9}$/.test(trimmed)) {
    if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
      return {
        ok: true,
        canonical: `+${digits}`,
        status: 'STRUCTURE_VALID',
        metadata: {},
      };
    }
    return { ok: false, reason: 'SHORT_NUMBER', detail: 'Invalid +91 mobile length' };
  }

  // 2. Indian mobile with bare 91 followed by a separator (e.g. 91-9876543210, 91 98765 43210)
  if (/^91[ .-]\(?[6-9]/.test(trimmed) && digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
    return {
      ok: true,
      canonical: `+${digits}`,
      status: 'STRUCTURE_VALID',
      metadata: {},
    };
  }

  // 3. Indian mobile with 0 prefix (e.g. 09876543210, 0-98765-43210)
  if (/^0(?:[ .-]?)[6-9]/.test(trimmed) && digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    return {
      ok: true,
      canonical: `+91${digits.slice(1)}`,
      status: 'STRUCTURE_VALID',
      metadata: {},
    };
  }

  // 4. NANP with separators: (415) 555-2671, (415)555-2671, +1 (415) 555-2671, 1-415-555-2671
  // Check before bare 10-digit Indian mobile so US area codes starting 6-9 (e.g. (650) 555-2671) stay NANP.
  if (
    /^(?:\+?1[ .-]?)?\([2-9]\d{2}\)[ .-]?\d{3}[ .-]?\d{4}$/.test(trimmed) ||
    /^(?:\+?1[ .-])[2-9]\d{2}[ .-]\d{3}[ .-]\d{4}$/.test(trimmed)
  ) {
    const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
    if (ten.length === 10) {
      return {
        ok: true,
        canonical: `+1${ten}`,
        status: 'STRUCTURE_VALID',
        metadata: {},
      };
    }
  }

  // 5. Bare 10-digit Indian mobile starting 6-9 (contiguous or separated, without parentheses)
  if (
    !trimmed.startsWith('+') &&
    !trimmed.startsWith('00') &&
    !trimmed.includes('(') &&
    digits.length === 10 &&
    /^[6-9]\d{9}$/.test(digits) &&
    /^\d+(?:[ .-]\d+)*$/.test(trimmed)
  ) {
    return {
      ok: true,
      canonical: `+91${digits}`,
      status: 'STRUCTURE_VALID',
      metadata: {},
    };
  }

  // 6. International: requires + or 00, 8-15 digits after prefix (country code starts 1-9)
  if (trimmed.startsWith('+')) {
    if (digits.length >= 8 && digits.length <= 15 && /^[1-9]/.test(digits)) {
      return {
        ok: true,
        canonical: `+${digits}`,
        status: 'STRUCTURE_VALID',
        metadata: {},
      };
    }
    return { ok: false, reason: 'SHORT_NUMBER', detail: 'International number outside 8-15 digits' };
  }

  if (trimmed.startsWith('00')) {
    const intlDigits = digits.slice(2);
    if (intlDigits.length >= 8 && intlDigits.length <= 15 && /^[1-9]/.test(intlDigits)) {
      return {
        ok: true,
        canonical: `+${intlDigits}`,
        status: 'STRUCTURE_VALID',
        metadata: {},
      };
    }
    return { ok: false, reason: 'SHORT_NUMBER', detail: '00-prefixed number outside 8-15 digits' };
  }

  return { ok: false, reason: 'SHORT_NUMBER', detail: 'Not a recognized phone format' };
}

/**
 * Computes Shannon entropy (bits per character) for secret validation.
 */
export function shannonEntropy(value: string): number {
  if (value.length === 0) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]!;
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  const len = value.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return Math.round(entropy * 100) / 100;
}

function classifySecretKind(raw: string): string {
  if (raw.startsWith('-----BEGIN')) return 'PEM Private Key';
  if (raw.startsWith('eyJ') && raw.includes('.')) return 'JWT Bearer Token';
  if (raw.startsWith('AKIA')) return 'AWS Access Key';
  if (raw.startsWith('ghp_') || raw.startsWith('gho_') || raw.startsWith('ghu_') || raw.startsWith('ghs_') || raw.startsWith('github_pat_')) {
    return 'GitHub Token';
  }
  if (raw.startsWith('AIza')) return 'Google API Key';
  if (raw.startsWith('xox')) return 'Slack Token';
  if (raw.startsWith('sk_live_') || raw.startsWith('rk_live_') || raw.startsWith('pk_live_')) return 'Stripe Key';
  if (raw.startsWith('sk-ant-')) return 'Anthropic API Key';
  if (raw.startsWith('sk-')) return 'OpenAI / API Key';
  return 'API Secret';
}

export function validateSecret(raw: string): ValidationOutcome {
  const secretKind = classifySecretKind(raw);
  const entropy = shannonEntropy(raw);

  if (raw.startsWith('-----BEGIN')) {
    return {
      ok: true,
      canonical: raw.trim(),
      status: 'STRUCTURE_VALID',
      metadata: { secretKind, entropy },
    };
  }

  // Reject low-entropy placeholder strings like sk-00000000000000000000
  const minEntropy = raw.startsWith('AKIA') ? 2.6 : 3.0;
  if (entropy < minEntropy) {
    return {
      ok: false,
      reason: 'LOW_ENTROPY',
      detail: `Shannon entropy ${entropy.toFixed(2)} below threshold ${minEntropy.toFixed(1)}`,
    };
  }

  return {
    ok: true,
    canonical: raw,
    status: 'STRUCTURE_VALID',
    metadata: { secretKind, entropy },
  };
}
