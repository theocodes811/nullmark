import { describe, expect, it } from 'vitest';
import {
  computeLuhnCheckDigit,
  detectPii,
  generateVerhoeffCheckDigit,
  type DetectedEntity,
} from '../engine';
import {
  DEFAULT_ENABLED_CATEGORIES,
  PseudonymSession,
  partialMaskEntity,
  redactText,
} from '../redaction';

const validCard = `4532 7562 7962 ${computeLuhnCheckDigit('453275627962453')}532`;
const validCard16 = (() => {
  const prefix = '453275627962453';
  const full = `${prefix}${computeLuhnCheckDigit(prefix)}`;
  return `${full.slice(0, 4)} ${full.slice(4, 8)} ${full.slice(8, 12)} ${full.slice(12, 16)}`;
})();

const validAadhaar12 = (() => {
  const prefix = '23456789012';
  const full = `${prefix}${generateVerhoeffCheckDigit(prefix)}`;
  return `${full.slice(0, 4)} ${full.slice(4, 8)} ${full.slice(8, 12)}`;
})();

describe('Redaction modes across all 6 entity types', () => {
  const sample = [
    'Email: john.doe@gmail.com and ab@x.co',
    'Phone: +91 9876543210, +91-98765-43210, (415) 555-2671',
    'PAN: AAACP1234K',
    `Aadhaar: ${validAadhaar12}`,
    `Card: ${validCard16}`,
    'IPv4: 192.168.1.42 IPv6: 2001:db8::1',
  ].join('\n');

  it('applies FULL_MASK and custom labels accurately', () => {
    const { entities } = detectPii(sample);
    const full = redactText(sample, entities, {
      mode: 'FULL_MASK',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
    });
    expect(full.output).not.toContain('john.doe@gmail.com');
    expect(full.output).not.toContain('9876543210');
    expect(full.output).not.toContain('AAACP1234K');
    expect(full.output).not.toContain(validAadhaar12);
    expect(full.output).not.toContain(validCard16);
    expect(full.output).not.toContain('192.168.1.42');
    expect(full.output).not.toContain('2001:db8::1');
    expect(full.output).toContain('[REDACTED]');

    const custom = redactText(sample, entities, {
      mode: 'FULL_MASK',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      customLabels: { EMAIL: '[EMAIL_REMOVED]' },
    });
    expect(custom.output).toContain('[EMAIL_REMOVED]');
  });

  it('applies PARTIAL_MASK per type and retains verification context', () => {
    const { entities } = detectPii(sample);
    const partial = redactText(sample, entities, {
      mode: 'PARTIAL_MASK',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
    });
    expect(partial.output).toContain('j******@gmail.com');
    expect(partial.output).toContain('******@x.co'); // <=2 char local masked entirely
    expect(partial.output).toContain('+91 ******3210');
    expect(partial.output).toContain('(***) ***-2671');
    expect(partial.output).toContain('XXXXX1234X');
    expect(partial.output).toContain(`XXXX XXXX ${validAadhaar12.slice(-4)}`);
    expect(partial.output).toContain(`XXXX XXXX XXXX ${validCard16.slice(-4)}`);
    expect(partial.output).toContain('192.168.1.XXX');
    expect(partial.output).toContain('2001:0db8:XXXX:XXXX:XXXX:XXXX:XXXX:XXXX');
  });

  it('fails closed when partialMaskEntity encounters unexpected formats', () => {
    const malformedEmail: DetectedEntity = {
      id: 'bad-1',
      type: 'EMAIL',
      value: 'notanemail',
      canonical: 'notanemail',
      start: 0,
      end: 10,
      status: 'STRUCTURE_VALID',
      confidence: 'Medium',
      metadata: {},
    };
    const malformedPan: DetectedEntity = {
      ...malformedEmail,
      type: 'PAN',
      value: 'SHORT',
      canonical: 'SHORT',
    };
    const malformedCard: DetectedEntity = {
      ...malformedEmail,
      type: 'CREDIT_CARD',
      value: '1234',
      canonical: '1234',
    };
    expect(partialMaskEntity(malformedEmail)).toBe('[REDACTED]');
    expect(partialMaskEntity(malformedPan)).toBe('[REDACTED]');
    expect(partialMaskEntity(malformedCard)).toBe('[REDACTED]');
  });
});

describe('Consistent pseudonymization & re-identification', () => {
  it('assigns independent per-type counters, unifies formatted variants, and remains stable across mode switches', () => {
    const text =
      'Mail a@example.com, call +91 98765 43210, mail again A@EXAMPLE.COM, call 9876543210, other +91-91234-56789, IP 10.0.0.1.';
    const { entities } = detectPii(text);
    const session = new PseudonymSession();

    const full = redactText(text, entities, {
      mode: 'FULL_MASK',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: session,
    });
    expect(full.output).toContain('[REDACTED]');

    const pseudo = redactText(text, entities, {
      mode: 'PSEUDONYM',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: session,
    });

    expect(pseudo.output).toBe(
      'Mail USER_01, call PHONE_01, mail again USER_01, call PHONE_01, other PHONE_02, IP IP_01.',
    );

    const entries = session.getEntries();
    expect(entries.find((e) => e.placeholder === 'USER_01')?.occurrences).toBe(2);
    expect(entries.find((e) => e.placeholder === 'PHONE_01')?.occurrences).toBe(2);
    expect(entries.find((e) => e.placeholder === 'PHONE_02')?.occurrences).toBe(1);

    // New value on re-scan gets next number without shifting existing mappings
    const text2 = `${text} Extra new.person@example.com`;
    const det2 = detectPii(text2);
    const pseudo2 = redactText(text2, det2.entities, {
      mode: 'PSEUDONYM',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: session,
    });
    expect(pseudo2.output).toContain('USER_02');
    expect(pseudo2.output).toContain('USER_01');

    // Re-identify restores originals from placeholders
    const restored = session.reidentify('Share USER_01 and PHONE_02 with IP_01');
    expect(restored.replacedCount).toBe(3);
    expect(restored.output).toBe('Share a@example.com and +91-91234-56789 with 10.0.0.1');
  });
});

describe('Offset reconstruction, Unicode, CRLF, RTL & property invariants', () => {
  it('computes exact outStart/outEnd offsets and preserves CRLF, tabs, emoji, and RTL text', () => {
    const text = '🔐\tשלום\r\nEmail: test@example.com — IP: 10.0.0.5\r\nEnd 🚀';
    const { entities } = detectPii(text);
    const res = redactText(text, entities, {
      mode: 'PSEUDONYM',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
    });

    expect(res.output).toBe('🔐\tשלום\r\nEmail: USER_01 — IP: IP_01\r\nEnd 🚀');
    expect(res.replacements).toHaveLength(2);
    for (const r of res.replacements) {
      expect(res.output.slice(r.outStart, r.outEnd)).toBe(r.text);
    }
  });

  it('property test: every non-entity gap slice in output matches source identically', () => {
    const text = `Prefix 🔒 +91-98765-43210 middle\t${validCard} suffix a@b.com!`;
    const { entities } = detectPii(text);
    const res = redactText(text, entities, {
      mode: 'PARTIAL_MASK',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
    });

    let srcPos = 0;
    let outPos = 0;
    for (const r of res.replacements) {
      expect(res.output.slice(outPos, r.outStart)).toBe(text.slice(srcPos, r.srcStart));
      expect(res.output.slice(r.outStart, r.outEnd)).toBe(r.text);
      srcPos = r.srcEnd;
      outPos = r.outEnd;
    }
    expect(res.output.slice(outPos)).toBe(text.slice(srcPos));
  });

  it('respects redactUnvalidated=false for PATTERN_MATCH entities', () => {
    const text = 'Format PAN ABCZD1234E and Valid PAN AAACP1234K';
    const { entities } = detectPii(text);
    const res = redactText(text, entities, {
      mode: 'FULL_MASK',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: false,
    });
    expect(res.output).toBe('Format PAN ABCZD1234E and Valid PAN [REDACTED]');
  });
});
