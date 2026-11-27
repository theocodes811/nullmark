import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  exportAuditJson,
  exportAuditMarkdown,
  verifyAuditChain,
} from '../audit';
import { computeLuhnCheckDigit, generateVerhoeffCheckDigit } from '../engine';
import { useNullmarkStore } from '../store/useNullmarkStore';

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'tests') continue;
      out.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('Privacy & Security architecture invariants', () => {
  it('contains zero network APIs, console calls, or dangerouslySetInnerHTML in application source', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const files = collectTsFiles(srcDir);
    expect(files.length).toBeGreaterThan(20);

    const forbidden = [
      /\bfetch\s*\(/,
      /\bXMLHttpRequest\b/,
      /\bWebSocket\b/,
      /\bsendBeacon\b/,
      /\bdangerouslySetInnerHTML\b/,
      /\bconsole\.(?:log|info|warn|error|debug)\b/,
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbidden) {
        expect(content, `Forbidden pattern ${pattern} found in ${file}`).not.toMatch(pattern);
      }
    }
  });

  it('never leaks raw PII, canonical values, last-4 digits, or file names into audit logs or exports', async () => {
    const store = useNullmarkStore.getState();
    store.resetSession({ clearAudit: true });

    const cardPrefix = '453275627962453';
    const card = `${cardPrefix}${computeLuhnCheckDigit(cardPrefix)}`;
    const aadhaarPrefix = '23456789012';
    const aadhaar = `${aadhaarPrefix}${generateVerhoeffCheckDigit(aadhaarPrefix)}`;

    const sensitivePayload = [
      'Employee: sensitive.person.99@secretcorp.example.com',
      'Mobile: +91-98765-43219',
      'PAN: AAACP9876K',
      `Aadhaar: ${aadhaar}`,
      `Card: ${card}`,
      'Server: 10.99.88.77',
    ].join('\n');

    const secretFilename = 'priya-verma-confidential-payroll.txt';
    const bytes = new TextEncoder().encode(sensitivePayload);
    store.importFileBuffer(secretFilename, bytes.buffer);
    store.setMode('FULL_MASK');
    store.setMode('PSEUDONYM');

    // Wait for async SHA-256 audit queue to settle
    await new Promise((r) => setTimeout(r, 80));

    const state = useNullmarkStore.getState();
    expect(state.auditEntries.length).toBeGreaterThanOrEqual(3);

    const jsonReport = exportAuditJson(state.auditEntries);
    const mdReport = exportAuditMarkdown(state.auditEntries);
    const combined = `${jsonReport}\n${mdReport}`;

    const forbiddenFragments = [
      'sensitive.person.99@secretcorp.example.com',
      'secretcorp',
      '98765',
      '43219',
      'AAACP9876K',
      aadhaar,
      aadhaar.slice(-4),
      card,
      card.slice(-4),
      '10.99.88.77',
      secretFilename,
      'priya-verma',
    ];

    for (const frag of forbiddenFragments) {
      expect(combined).not.toContain(frag);
    }

    // Verify hash chain integrity and tamper detection
    const verified = await verifyAuditChain(state.auditEntries);
    expect(verified.valid).toBe(true);
    expect(verified.checkedCount).toBe(state.auditEntries.length);

    const tampered = [...state.auditEntries];
    tampered[0] = { ...tampered[0]!, note: 'tampered' };
    const tamperedCheck = await verifyAuditChain(tampered);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.brokenIndex).toBe(0);
  });

  it('resetSession wipes document text, mappings, revealed placeholders, undo history, audit log, and stores zero PII in localStorage', async () => {
    const store = useNullmarkStore.getState();
    store.loadSampleText();
    await new Promise((r) => setTimeout(r, 80));

    const beforeReset = useNullmarkStore.getState();
    expect(beforeReset.mappingEntries.length).toBeGreaterThan(0);
    beforeReset.revealPlaceholder(beforeReset.mappingEntries[0]!.placeholder);
    expect(Object.keys(useNullmarkStore.getState().revealedPlaceholders)).toHaveLength(1);

    useNullmarkStore.getState().resetSession({ clearAudit: true });
    const afterReset = useNullmarkStore.getState();

    expect(afterReset.inputText).toBe('');
    expect(afterReset.rawCsvText).toBe('');
    expect(afterReset.detection).toBeNull();
    expect(afterReset.csvScan).toBeNull();
    expect(afterReset.redaction).toBeNull();
    expect(afterReset.mappingEntries).toEqual([]);
    expect(afterReset.revealedPlaceholders).toEqual({});
    expect(afterReset.historyPast).toEqual([]);
    expect(afterReset.historyFuture).toEqual([]);
    expect(afterReset.auditEntries).toEqual([]);

    // localStorage must hold only non-sensitive UI preferences
    expect(window.localStorage.length).toBeLessThanOrEqual(1);
    const serializedStorage = JSON.stringify(window.localStorage);
    expect(serializedStorage).not.toContain('priya.sharma@example.com');
    expect(serializedStorage).not.toContain('ABCPD1234F');
  });
});
