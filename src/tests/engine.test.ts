import { describe, expect, it } from 'vitest';
import {
  computeLuhnCheckDigit,
  detectPii,
  generateVerhoeffCheckDigit,
  isValidLuhn,
  isValidVerhoeff,
} from '../engine';

function makeAadhaar(prefix11: string): string {
  return `${prefix11}${generateVerhoeffCheckDigit(prefix11)}`;
}

function makeCard(prefix: string): string {
  return `${prefix}${computeLuhnCheckDigit(prefix)}`;
}

describe('Checksums: Luhn & Verhoeff', () => {
  it('validates published Verhoeff vectors (2363 valid, 2364 invalid)', () => {
    expect(isValidVerhoeff('2363')).toBe(true);
    expect(isValidVerhoeff('2364')).toBe(false);
    expect(isValidVerhoeff('')).toBe(false);
    expect(isValidVerhoeff('23a3')).toBe(false);
  });

  it('generates and validates 12-digit Verhoeff numbers', () => {
    const valid = makeAadhaar('23456789012');
    expect(valid).toHaveLength(12);
    expect(isValidVerhoeff(valid)).toBe(true);
    const corrupted = `${valid.slice(0, 11)}${(Number(valid[11]) + 1) % 10}`;
    expect(isValidVerhoeff(corrupted)).toBe(false);
  });

  it('validates Luhn check digits', () => {
    const visa = makeCard('453275627962453');
    expect(isValidLuhn(visa)).toBe(true);
    expect(isValidLuhn(`${visa.slice(0, -1)}${(Number(visa.at(-1)) + 1) % 10}`)).toBe(false);
    expect(isValidLuhn('')).toBe(false);
  });
});

describe('EMAIL detection & validation', () => {
  it('detects standard, plus-addressed, subdomain, and repeated emails without swallowing punctuation', () => {
    const text =
      'Reach <arjun.mehta+tickets@eu-west.example.org>, "priya.nair@acme.example.com". Repeat: ARJUN.MEHTA+tickets@eu-west.example.org!';
    const res = detectPii(text);
    const emails = res.entities.filter((e) => e.type === 'EMAIL');
    expect(emails).toHaveLength(3);
    expect(emails.map((e) => e.value)).toEqual([
      'arjun.mehta+tickets@eu-west.example.org',
      'priya.nair@acme.example.com',
      'ARJUN.MEHTA+tickets@eu-west.example.org',
    ]);
    expect(emails[0]?.canonical).toBe(emails[2]?.canonical);
    expect(emails[0]?.status).toBe('STRUCTURE_VALID');
    expect(emails[0]?.confidence).toBe('Medium');
    expect(text.slice(emails[1]!.start, emails[1]!.end)).toBe('priya.nair@acme.example.com');
  });

  it('rejects malformed emails (a@b, @x.com, a..b@x.com, label starting/ending with hyphen)', () => {
    const res = detectPii('Bad: a@b, @x.com, a..b@x.com, user@-bad.com, user@bad-.com, .lead@x.com');
    expect(res.entities.filter((e) => e.type === 'EMAIL')).toHaveLength(0);
    expect(res.rejected.some((r) => r.type === 'EMAIL')).toBe(true);
  });
});

describe('PHONE detection & validation', () => {
  it('detects Indian mobile variants, NANP, and international phones with canonical E.164', () => {
    const text =
      'India: 9876543210, +91-98765-43210, 09876543210, 91 98765 43210. US: (415) 555-2671, (650) 555-2671. UK: +44 20 7946 0958, 0044 20 7946 0958.';
    const res = detectPii(text);
    const phones = res.entities.filter((e) => e.type === 'PHONE');
    expect(phones.map((p) => p.canonical)).toEqual([
      '+919876543210',
      '+919876543210',
      '+919876543210',
      '+919876543210',
      '+14155552671',
      '+16505552671',
      '+442079460958',
      '+442079460958',
    ]);
  });

  it('rejects short numbers, dates, timestamps, and never matches slices inside Aadhaar/cards/IPs', () => {
    const card = makeCard('453275627962453');
    const aadhaar = makeAadhaar('23456789012');
    const text = `Date 2026-11-27 at 12:30:45, short +91 12345, IP 192.168.100.200, Card ${card}, Aadhaar ${aadhaar}`;
    const res = detectPii(text);
    expect(res.entities.filter((e) => e.type === 'PHONE')).toHaveLength(0);
    expect(res.entities.some((e) => e.type === 'CREDIT_CARD')).toBe(true);
    expect(res.entities.some((e) => e.type === 'AADHAAR')).toBe(true);
    expect(res.entities.some((e) => e.type === 'IP_ADDRESS')).toBe(true);
  });
});

describe('IP_ADDRESS detection & validation', () => {
  it('validates IPv4 octets, annotates scope, and rejects out-of-range/version/5-group strings', () => {
    const text =
      'Good: 192.168.1.42, 127.0.0.1, 169.254.1.5, 203.0.113.9, 8.8.8.8. Bad: 999.999.999.999, 300.1.1.1, 1.2.3.4.5, v2.4.1.7, version 1.2.3.4.';
    const res = detectPii(text);
    const ips = res.entities.filter((e) => e.type === 'IP_ADDRESS');
    expect(ips.map((i) => [i.value, i.metadata.ipScope])).toEqual([
      ['192.168.1.42', 'private'],
      ['127.0.0.1', 'loopback'],
      ['169.254.1.5', 'link-local'],
      ['203.0.113.9', 'documentation'],
      ['8.8.8.8', 'public'],
    ]);
    expect(res.rejected.map((r) => [r.value, r.reason])).toEqual(
      expect.arrayContaining([
        ['999.999.999.999', 'OCTET_OUT_OF_RANGE'],
        ['300.1.1.1', 'OCTET_OUT_OF_RANGE'],
        ['1.2.3.4.5', 'FORMAT_INVALID'],
        ['2.4.1.7', 'VERSION_STRING'],
        ['1.2.3.4', 'VERSION_STRING'],
      ]),
    );
  });

  it('validates IPv6 full, compressed, IPv4-mapped, and rejects invalid IPv6, times, MACs', () => {
    const text =
      'Valid: ::1, fe80::1, 2001:db8::8a2e:370:7334, ::ffff:192.0.2.128, 2001:0db8:0000:0000:0000:0000:0000:0001. Invalid: 2001::db8::1, 12345::1, 12:30:45, 00:1A:2B:3C:4D:5E.';
    const res = detectPii(text);
    const ips = res.entities.filter((e) => e.type === 'IP_ADDRESS');
    expect(ips.map((i) => [i.value, i.canonical, i.metadata.ipScope])).toEqual([
      ['::1', '0000:0000:0000:0000:0000:0000:0000:0001', 'loopback'],
      ['fe80::1', 'fe80:0000:0000:0000:0000:0000:0000:0001', 'link-local'],
      ['2001:db8::8a2e:370:7334', '2001:0db8:0000:0000:0000:8a2e:0370:7334', 'documentation'],
      ['::ffff:192.0.2.128', '0000:0000:0000:0000:0000:ffff:c000:0280', 'public'],
      ['2001:0db8:0000:0000:0000:0000:0000:0001', '2001:0db8:0000:0000:0000:0000:0000:0001', 'documentation'],
    ]);
    expect(res.rejected.some((r) => r.reason === 'TIMESTAMP_OR_MAC')).toBe(true);
  });
});

describe('PAN detection & validation', () => {
  it('classifies valid holder types as STRUCTURE_VALID and unknown 4th letters as PATTERN_MATCH', () => {
    const res = detectPii('Valid: abcde1234f, AAACP9999K. Format-only: ABCZD1234E. Embedded: XABCDE1234F, ABCDE1234F1.');
    const pans = res.entities.filter((e) => e.type === 'PAN');
    expect(pans.map((p) => [p.value, p.canonical, p.status])).toEqual([
      ['abcde1234f', 'ABCDE1234F', 'PATTERN_MATCH'], // 'D' is not in holder list
      ['AAACP9999K', 'AAACP9999K', 'STRUCTURE_VALID'],
      ['ABCZD1234E', 'ABCZD1234E', 'PATTERN_MATCH'],
    ]);
  });

  it('distinguishes valid holder letters A,B,C,F,G,H,J,L,P,T', () => {
    const res = detectPii('ABCPD1234F ABCCD1234F ABCZD1234F');
    const pans = res.entities.filter((e) => e.type === 'PAN');
    expect(pans.map((p) => p.status)).toEqual([
      'STRUCTURE_VALID',
      'STRUCTURE_VALID',
      'PATTERN_MATCH',
    ]);
  });
});

describe('AADHAAR detection & validation', () => {
  it('validates Verhoeff checksum, rejects 0/1 start, handles grouped fallback vs contiguous rejection', () => {
    const validRaw = makeAadhaar('23456789012');
    const validGrouped = `${validRaw.slice(0, 4)} ${validRaw.slice(4, 8)} ${validRaw.slice(8, 12)}`;
    const badDigit = String((Number(validRaw[11]) + 1) % 10);
    const invalidContiguous = `${validRaw.slice(0, 11)}${badDigit}`;
    const invalidGrouped = `${validRaw.slice(0, 4)}-${validRaw.slice(4, 8)}-${validRaw.slice(8, 11)}${badDigit}`;
    const zeroStart = makeAadhaar('01234567890');
    const oneStart = `1234 5678 9012`;

    const res = detectPii(
      `Valid: ${validGrouped}. BadContig: ${invalidContiguous}. BadGrouped: ${invalidGrouped}. Zero: ${zeroStart}. One: ${oneStart}. Embedded: 999${validRaw}888.`,
    );
    const aadhaars = res.entities.filter((e) => e.type === 'AADHAAR');
    expect(aadhaars.map((a) => [a.value, a.status, a.confidence])).toEqual([
      [validGrouped, 'CHECKSUM_VALID', 'High'],
      [invalidGrouped, 'PATTERN_MATCH', 'Low'],
    ]);
    expect(res.rejected.map((r) => [r.value, r.reason])).toEqual(
      expect.arrayContaining([
        [invalidContiguous, 'VERHOEFF_FAILED'],
        [zeroStart, 'FIRST_DIGIT_INVALID'],
        [oneStart, 'FIRST_DIGIT_INVALID'],
      ]),
    );
  });
});

describe('CREDIT_CARD detection & validation', () => {
  it('validates Visa, Mastercard, Amex, Discover via Luhn and rejects invalid 16-digit runs', () => {
    const visa = makeCard('453275627962453');
    const visaGrouped = `${visa.slice(0, 4)} ${visa.slice(4, 8)} ${visa.slice(8, 12)} ${visa.slice(12, 16)}`;
    const mc = makeCard('542523343010990');
    const mcGrouped = `${mc.slice(0, 4)}-${mc.slice(4, 8)}-${mc.slice(8, 12)}-${mc.slice(12, 16)}`;
    const amex = makeCard('37828224631000');
    const amexGrouped = `${amex.slice(0, 4)}-${amex.slice(4, 10)}-${amex.slice(10, 15)}`;
    const disc = makeCard('601100099013942');
    const badCard = `${visa.slice(0, 15)}${(Number(visa[15]) + 1) % 10}`;
    const badLenAmex = makeCard('378282246310000'); // 16 digits for Amex -> invalid length

    const res = detectPii(
      `Visa: ${visaGrouped}. MC: ${mcGrouped}. Amex: ${amexGrouped}. Disc: ${disc}. Bad: ${badCard}. BadLen: ${badLenAmex}. Embedded: 999999${visa}`,
    );
    const cards = res.entities.filter((e) => e.type === 'CREDIT_CARD');
    expect(cards.map((c) => [c.metadata.network, c.status, c.confidence])).toEqual([
      ['Visa', 'CHECKSUM_VALID', 'High'],
      ['Mastercard', 'CHECKSUM_VALID', 'High'],
      ['Amex', 'CHECKSUM_VALID', 'High'],
      ['Discover', 'CHECKSUM_VALID', 'High'],
    ]);
    expect(res.rejected.map((r) => r.reason)).toEqual(
      expect.arrayContaining(['LUHN_FAILED', 'LENGTH_INVALID', 'EMBEDDED_IN_LONGER_RUN']),
    );
  });
});

describe('Overlap resolution, determinism, UTF-16 & performance', () => {
  it('prefers EMAIL over phone-like digits inside an email and preserves exact UTF-16 offsets around emoji', () => {
    const email = 'alert+919876543210@status.example.com';
    const text = `🔒 Alert: ${email} | Call +91-98765-43210`;
    const res1 = detectPii(text);
    const res2 = detectPii(text);
    expect(res1.entities).toEqual(res2.entities);
    expect(res1.entities.map((e) => e.type)).toEqual(['EMAIL', 'PHONE']);
    for (const ent of res1.entities) {
      expect(text.slice(ent.start, ent.end)).toBe(ent.value);
    }
  });

  it('handles 1 MB mixed text and adversarial inputs quickly without backtracking', () => {
    const validCard = makeCard('453275627962453');
    const chunk = `User test@example.com IP 192.168.1.1 Phone +91 98765 43210 Card ${validCard} PAN AAACP1234F.\n`;
    const oneMb = chunk.repeat(Math.ceil((1024 * 1024) / chunk.length));
    const start1 = performance.now();
    const res1 = detectPii(oneMb);
    const elapsed1 = performance.now() - start1;
    expect(res1.entities.length).toBeGreaterThan(10000);
    expect(elapsed1).toBeLessThan(2000);

    // Adversarial pathological inputs (long repeated separators, repeated @/dots, deeply repeated digits)
    const adversarial =
      'a'.repeat(50000) +
      '@' +
      'b'.repeat(50000) +
      ' ' +
      '1-'.repeat(25000) +
      '1 ' +
      '('.repeat(10000) +
      '9876543210' +
      ')'.repeat(10000);
    const startAdv = performance.now();
    const resAdv = detectPii(adversarial);
    const elapsedAdv = performance.now() - startAdv;
    expect(elapsedAdv).toBeLessThan(500);
    expect(resAdv.entities.length).toBeGreaterThanOrEqual(0);
  });
});
