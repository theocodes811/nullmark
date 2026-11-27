import { describe, expect, it } from 'vitest';
import { detectPii, isValidLuhn, isValidVerhoeff } from '../engine';
import {
  DEFAULT_ENABLED_CATEGORIES,
  decryptVault,
  encryptVault,
  PseudonymSession,
  redactText,
} from '../redaction';
import { evaluateComplianceRisk } from '../utils/complianceRisk';

describe('SECRET detection & entropy validation', () => {
  it('detects high-entropy API keys, GitHub tokens, AWS keys, and JWTs while rejecting low-entropy foils', () => {
    const sample = [
      'openai=sk-proj-9aB3cD4eF5gH6iJ7kL8mN9oP0qR1sT2u',
      'github=ghp_1a2B3c4D5e6F7g8H9i0J1k2L3m4N5o6P7q8R',
      'aws=AKIAIOSFODNN7EXAMPLE',
      'jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEyMyJ9.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
      'foil=sk-00000000000000000000000000000000',
    ].join('\n');

    const res = detectPii(sample);
    const secrets = res.entities.filter((e) => e.type === 'SECRET');
    expect(secrets.length).toBe(4);
    expect(secrets.map((s) => s.metadata.secretKind)).toEqual([
      'OpenAI / API Key',
      'GitHub Token',
      'AWS Access Key',
      'JWT Bearer Token',
    ]);
    expect(res.rejected.some((r) => r.type === 'SECRET' && r.reason === 'LOW_ENTROPY')).toBe(true);
  });
});

describe('SYNTHETIC shadow data mode & round-trip reversibility', () => {
  it('generates checksum-valid synthetic PII and restores originals cleanly', () => {
    const input =
      'Email alice@acme.com, card 4111 1111 1111 1111, aadhaar 2345 6789 0126, ip 10.20.30.40';
    const detected = detectPii(input);
    const session = new PseudonymSession();

    const redacted = redactText(input, detected.entities, {
      mode: 'SYNTHETIC',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: session,
    });

    expect(redacted.output).not.toContain('alice@acme.com');
    expect(redacted.output).not.toContain('4111 1111 1111 1111');
    expect(redacted.output).toContain('@example.invalid');
    expect(redacted.output).toContain('192.0.2.');

    // Synthetic card and Aadhaar should still pass Luhn and Verhoeff checksums
    const syntheticDetection = detectPii(redacted.output);
    const synCard = syntheticDetection.entities.find((e) => e.type === 'CREDIT_CARD');
    const synAadhaar = syntheticDetection.entities.find((e) => e.type === 'AADHAAR');
    expect(synCard && isValidLuhn(synCard.canonical)).toBe(true);
    expect(synAadhaar && isValidVerhoeff(synAadhaar.canonical)).toBe(true);

    // Bijective round-trip restoration
    const restored = session.reidentify(redacted.output);
    expect(restored.output).toBe(input);
    expect(restored.replacedCount).toBe(4);
  });
});

describe('AES-256-GCM .nullmark encrypted vault', () => {
  it('encrypts and decrypts mapping entries with the right passphrase and rejects wrong passphrases', async () => {
    const session = new PseudonymSession();
    const detected = detectPii('Contact bob@company.io or +91 9876543210');
    redactText('Contact bob@company.io or +91 9876543210', detected.entities, {
      mode: 'PSEUDONYM',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: session,
    });

    const entries = session.getEntries();
    const vaultJson = await encryptVault(entries, 'hunter2-vault');
    const decrypted = await decryptVault(vaultJson, 'hunter2-vault');
    expect(decrypted).toHaveLength(2);
    expect(decrypted[0]?.sampleOriginal).toBe(entries[0]?.sampleOriginal);

    await expect(decryptVault(vaultJson, 'wrong-pass')).rejects.toThrow(/Decryption failed/);
  });
});

describe('Compliance & Quasi-Identifier Linkage Risk Engine', () => {
  it('flags regulatory frameworks and multi-PII linkage hotspots', () => {
    const text = 'User alice@acme.com paid with 4111 1111 1111 1111 using key sk-proj-9aB3cD4eF5gH6iJ7kL8mN9oP0qR1sT2u';
    const res = detectPii(text);
    const risk = evaluateComplianceRisk(res.entities, text);

    expect(risk.severity).toBe('CRITICAL');
    expect(risk.blastRadiusScore).toBeGreaterThanOrEqual(70);
    expect(risk.frameworks.find((f) => f.id === 'GDPR')?.triggered).toBe(true);
    expect(risk.frameworks.find((f) => f.id === 'PCI_DSS')?.triggered).toBe(true);
    expect(risk.frameworks.find((f) => f.id === 'SOC2_SECRETS')?.triggered).toBe(true);
    expect(risk.linkageHotspots.length).toBe(1);
    expect(risk.linkageHotspots[0]?.distinctTypes.length).toBe(3);
  });
});
