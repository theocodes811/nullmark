import type { DetectedEntity } from '../engine/entityTypes';
import { generateVerhoeffCheckDigit } from '../engine/verhoeff';

const SYNTHETIC_NAMES = [
  'alex.mercer',
  'priya.nair',
  'jordan.lee',
  'maya.sharma',
  'liam.chen',
  'sara.patel',
  'noah.kim',
  'aria.singh',
  'ethan.brooks',
  'zara.khan',
  'owen.clark',
  'nina.verma',
] as const;

function computeLuhnCheckDigit(partialDigits: string): number {
  let sum = 0;
  let shouldDouble = true;
  for (let i = partialDigits.length - 1; i >= 0; i -= 1) {
    let d = partialDigits.charCodeAt(i) - 48;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Generates a deterministic, format-preserving, checksum-valid synthetic replacement
 * using reserved/documentation ranges so it is safe for LLM prompts and test environments.
 */
export function generateSyntheticValue(entity: DetectedEntity, index: number): string {
  const n = Math.max(1, index);
  const pad2 = String(n).padStart(2, '0');
  const pad4 = String(1000 + ((n * 137) % 8999)).padStart(4, '0');

  switch (entity.type) {
    case 'EMAIL': {
      const base = SYNTHETIC_NAMES[(n - 1) % SYNTHETIC_NAMES.length]!;
      const suffix = n > SYNTHETIC_NAMES.length ? `.${n}` : '';
      return `${base}${suffix}@example.invalid`;
    }

    case 'PHONE': {
      const raw = entity.value.trim();
      const tail = String(100 + ((n * 17) % 899)).padStart(3, '0');
      if (raw.startsWith('+91') || /^91[ .-]/.test(raw)) {
        return `+91-90000-00${tail}`;
      }
      if (raw.startsWith('+1') || raw.includes('(')) {
        return `+1-555-01${pad2}`;
      }
      return `+1-555-01${pad2}`;
    }

    case 'IP_ADDRESS': {
      if (entity.metadata.ipVersion === 'IPv6' || entity.value.includes(':')) {
        return `2001:db8::${n.toString(16)}`;
      }
      const host = 10 + ((n * 19) % 230);
      const block = n % 3;
      if (block === 1) return `192.0.2.${host}`;
      if (block === 2) return `198.51.100.${host}`;
      return `203.0.113.${host}`;
    }

    case 'PAN': {
      const holderChar = entity.value.length >= 4 ? entity.value[3]!.toUpperCase() : 'P';
      const safeHolder = /[CPHFATBLJG]/.test(holderChar) ? holderChar : 'P';
      return `SYN${safeHolder}A${pad4}Z`;
    }

    case 'AADHAAR': {
      const body = `9999${pad4}${String(100 + (n % 899)).padStart(3, '0')}`;
      const check = generateVerhoeffCheckDigit(body);
      const full = `${body}${check}`;
      return `${full.slice(0, 4)}-${full.slice(4, 8)}-${full.slice(8, 12)}`;
    }

    case 'CREDIT_CARD': {
      const network = entity.metadata.network;
      const prefix = network === 'Mastercard' ? '550000' : network === 'Amex' ? '370000' : '411111';
      const middle = String(100000000 + n * 7919).slice(0, network === 'Amex' ? 8 : 9);
      const partial = `${prefix}${middle}`;
      const check = computeLuhnCheckDigit(partial);
      const full = `${partial}${check}`;
      if (full.length === 15) {
        return `${full.slice(0, 4)}-${full.slice(4, 10)}-${full.slice(10, 15)}`;
      }
      return `${full.slice(0, 4)}-${full.slice(4, 8)}-${full.slice(8, 12)}-${full.slice(12, 16)}`;
    }

    case 'SECRET': {
      const kind = entity.metadata.secretKind ?? '';
      if (kind.includes('PEM')) {
        return `-----BEGIN SHADOW PRIVATE KEY-----\nNULLMARK_SYNTHETIC_KEY_${pad2}\n-----END SHADOW PRIVATE KEY-----`;
      }
      if (kind.includes('JWT')) {
        return `eyJshadowHeader${pad2}.eyJshadowPayload${pad2}.nullmarkSig${pad4}`;
      }
      if (kind.includes('AWS')) {
        return `AKIA00SHADOW000000${pad2}`;
      }
      if (kind.includes('GitHub')) {
        return `ghp_nullmarkShadowToken000000000000${pad2}`;
      }
      return `sk-shadow-nullmark-${pad4}-${pad2}000000000000`;
    }
  }
}
