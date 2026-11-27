import type { DetectedEntity, EntityType } from '../engine/entityTypes';

export const DEFAULT_FULL_MASK = '[REDACTED]';

export type CustomLabels = Partial<Record<EntityType, string>>;

function maskDigitsKeepLast4(
  raw: string,
  maskChar: string,
  preservePrefixLen = 0,
): string | null {
  const digitIndices: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      digitIndices.push(i);
    }
  }

  if (digitIndices.length < 8) {
    return null;
  }

  const keepStartIdx = digitIndices.length - 4;
  if (preservePrefixLen >= keepStartIdx) {
    return null;
  }

  const chars = raw.split('');
  for (let k = preservePrefixLen; k < keepStartIdx; k += 1) {
    chars[digitIndices[k]!] = maskChar;
  }

  return chars.join('');
}

function getPhonePrefixDigitCount(raw: string, totalDigits: number): number {
  const trimmed = raw.trim();
  if (/^\+91(?:[ .-]|$)/.test(trimmed) || /^91[ .-]/.test(trimmed)) {
    return totalDigits === 12 ? 2 : 0;
  }
  if (/^\+1(?:[ .-]|$)/.test(trimmed)) {
    return totalDigits === 11 ? 1 : 0;
  }
  if (/^\+\d{1,3}[ .-]/.test(trimmed)) {
    const match = /^\+(\d{1,3})[ .-]/.exec(trimmed);
    return match ? match[1]!.length : 0;
  }
  if (/^0[ .-]?\d/.test(trimmed) && totalDigits === 11) {
    return 1;
  }
  return 0;
}

export function fullMaskEntity(
  entity: DetectedEntity,
  customLabels?: CustomLabels,
): string {
  const custom = customLabels?.[entity.type]?.trim();
  return custom && custom.length > 0 ? custom : DEFAULT_FULL_MASK;
}

/**
 * Computes a deterministic, fail-closed partial mask per entity type.
 * If the value does not conform to expected shape, falls back to full mask.
 */
export function partialMaskEntity(
  entity: DetectedEntity,
  customLabels?: CustomLabels,
): string {
  const fallback = fullMaskEntity(entity, customLabels);
  const raw = entity.value;

  switch (entity.type) {
    case 'EMAIL': {
      const atIdx = raw.indexOf('@');
      if (atIdx <= 0 || atIdx !== raw.lastIndexOf('@')) {
        return fallback;
      }
      const local = raw.slice(0, atIdx);
      const domain = raw.slice(atIdx + 1);
      if (domain.length === 0) {
        return fallback;
      }
      if (local.length <= 2) {
        return `******@${domain}`;
      }
      return `${local[0]}******@${domain}`;
    }

    case 'PHONE': {
      const digitsOnly = raw.replace(/\D/g, '');
      if (digitsOnly.length < 8 || digitsOnly.length > 15) {
        return fallback;
      }
      const prefixDigits = getPhonePrefixDigitCount(raw, digitsOnly.length);
      const masked = maskDigitsKeepLast4(raw, '*', prefixDigits);
      return masked ?? fallback;
    }

    case 'PAN': {
      if (!/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(raw)) {
        return fallback;
      }
      return `XXXXX${raw.slice(5, 9)}X`;
    }

    case 'AADHAAR': {
      const digitsOnly = raw.replace(/\D/g, '');
      if (digitsOnly.length !== 12) {
        return fallback;
      }
      const masked = maskDigitsKeepLast4(raw, 'X', 0);
      return masked ?? fallback;
    }

    case 'CREDIT_CARD': {
      const digitsOnly = raw.replace(/\D/g, '');
      if (digitsOnly.length < 13 || digitsOnly.length > 19) {
        return fallback;
      }
      const masked = maskDigitsKeepLast4(raw, 'X', 0);
      return masked ?? fallback;
    }

    case 'IP_ADDRESS': {
      if (entity.metadata.ipVersion === 'IPv6' || raw.includes(':')) {
        const groups = entity.canonical.split(':');
        if (groups.length !== 8) {
          return fallback;
        }
        return `${groups[0]}:${groups[1]}:XXXX:XXXX:XXXX:XXXX:XXXX:XXXX`;
      }
      const octets = raw.split('.');
      if (octets.length !== 4 || octets.some((o) => !/^\d{1,3}$/.test(o))) {
        return fallback;
      }
      return `${octets[0]}.${octets[1]}.${octets[2]}.XXX`;
    }

    case 'SECRET': {
      if (raw.startsWith('-----BEGIN')) {
        return '-----BEGIN [REDACTED PRIVATE KEY]-----';
      }
      if (raw.length <= 12) {
        return fallback;
      }
      return `${raw.slice(0, 6)}...${raw.slice(-4)}`;
    }

    default:
      return fallback;
  }
}
