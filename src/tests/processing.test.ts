import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  FileValidationError,
  parseCsvDocument,
  parseFileBuffer,
  redactCsvDocument,
  scanCsvDocument,
  serializeCsvDocument,
} from '../processing';
import {
  EXPECTED_SAMPLE_RESULTS,
  SAMPLE_CSV,
  SAMPLE_TEXT,
} from '../processing/sampleData';
import { detectPii, type EntityType } from '../engine';
import { DEFAULT_ENABLED_CATEGORIES, PseudonymSession } from '../redaction';

describe('File validation & byte sniffing', () => {
  it('accepts UTF-8 TXT and CSV with BOM and preserves newline style', () => {
    const encoder = new TextEncoder();
    const raw = '\uFEFFhello\r\nworld@example.com\r\n';
    const bytes = encoder.encode(raw);
    const parsed = parseFileBuffer('notes.txt', bytes.buffer);
    expect(parsed.format).toBe('txt');
    expect(parsed.hadBom).toBe(true);
    expect(parsed.newline).toBe('\r\n');
    expect(parsed.content).toBe('hello\r\nworld@example.com\r\n');
  });

  it('rejects unsupported extensions, oversized files, and binary/NUL bytes without echoing content', () => {
    const encoder = new TextEncoder();
    const secretPayload = encoder.encode('secret@example.com\x00binary');

    expect(() => parseFileBuffer('secret.pdf', secretPayload.buffer)).toThrowError(
      FileValidationError,
    );

    try {
      parseFileBuffer('secret.txt', secretPayload.buffer);
      throw new Error('Expected binary rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(FileValidationError);
      expect((err as FileValidationError).code).toBe('BINARY_CONTENT');
      expect((err as Error).message).not.toContain('secret@example.com');
    }

    const small = encoder.encode('hello world');
    expect(() =>
      parseFileBuffer('big.txt', small.buffer, 5),
    ).toThrowError(/exceeds/i);
    expect(DEFAULT_MAX_FILE_SIZE_BYTES).toBe(10 * 1024 * 1024);
  });
});

describe('CSV parsing, cell-by-cell scanning, redaction & round-trip', () => {
  it('preserves quoted cells, commas, embedded newlines, escaped quotes, ; delimiter, and ragged rows', () => {
    const csv = [
      'id;email;notes',
      '1;a@example.com;"line1, with; semi\nline2 ""quoted"" +91-98765-43210"',
      '2;b@example.com', // ragged row
      '3;;empty_email_cell',
    ].join('\r\n');

    const parsed = parseCsvDocument(csv);
    expect(parsed.delimiter).toBe(';');
    expect(parsed.newline).toBe('\r\n');
    expect(parsed.rowCount).toBe(4);
    expect(parsed.colCount).toBe(3);
    expect(parsed.rows[1]?.[2]).toBe('line1, with; semi\nline2 "quoted" +91-98765-43210');

    // No-op round-trip preserves every cell value
    const roundTripped = serializeCsvDocument(
      parsed.rows,
      parsed.delimiter,
      parsed.newline,
      parsed.hadTrailingNewline,
    );
    const reparsed = parseCsvDocument(roundTripped);
    expect(reparsed.rows).toEqual(parsed.rows);

    const scan = scanCsvDocument(parsed);
    const session = new PseudonymSession();
    const redacted = redactCsvDocument(scan, {
      mode: 'PSEUDONYM',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: session,
    });

    expect(redacted.sanitizedRows[0]).toEqual(['id', 'email', 'notes']);
    expect(redacted.sanitizedRows[1]?.[1]).toBe('USER_01');
    expect(redacted.sanitizedRows[1]?.[2]).toBe('line1, with; semi\nline2 "quoted" PHONE_01');
    expect(redacted.sanitizedRows[2]).toEqual(['2', 'USER_02']);
    expect(redacted.sanitizedRows[3]).toEqual(['3', '', 'empty_email_cell']);

    // Re-parse exported CSV to guarantee structural integrity
    const reParsedExport = parseCsvDocument(redacted.outputCsv);
    expect(reParsedExport.rows).toEqual(redacted.sanitizedRows);
  });

  it('handles 5,000-row CSV scan and redaction within performance budget', () => {
    const header = 'id,email,phone,ip';
    const row = '1,user@example.com,+91-98765-43210,192.168.1.1';
    const lines = [header];
    for (let i = 0; i < 5000; i += 1) {
      lines.push(row);
    }
    const bigCsv = lines.join('\n');

    const start = performance.now();
    const parsed = parseCsvDocument(bigCsv);
    const scan = scanCsvDocument(parsed);
    const red = redactCsvDocument(scan, {
      mode: 'PSEUDONYM',
      enabledCategories: DEFAULT_ENABLED_CATEGORIES,
      redactUnvalidated: true,
      pseudonymSession: new PseudonymSession(),
    });
    const elapsed = performance.now() - start;

    expect(parsed.rowCount).toBe(5001);
    expect(red.redactionsPerformed).toBe(15000);
    expect(elapsed).toBeLessThan(3500);
  });
});

describe('Sample data golden expectations', () => {
  it('matches EXPECTED_SAMPLE_RESULTS exactly on SAMPLE_TEXT', () => {
    const res = detectPii(SAMPLE_TEXT);
    const counts: Record<EntityType, number> = {
      EMAIL: 0,
      PHONE: 0,
      IP_ADDRESS: 0,
      PAN: 0,
      AADHAAR: 0,
      CREDIT_CARD: 0,
      SECRET: 0,
    };
    const uniqueKeys = new Set<string>();

    for (const ent of res.entities) {
      counts[ent.type] += 1;
      uniqueKeys.add(`${ent.type}::${ent.canonical}`);
    }

    expect(res.entities).toHaveLength(EXPECTED_SAMPLE_RESULTS.totalEntities);
    expect(uniqueKeys.size).toBe(EXPECTED_SAMPLE_RESULTS.uniqueEntities);
    expect(counts).toEqual(EXPECTED_SAMPLE_RESULTS.byType);
    expect(res.rejected.length).toBeGreaterThanOrEqual(
      EXPECTED_SAMPLE_RESULTS.rejectedMinCount,
    );
    expect(res.rejected.filter((r) => r.reason === 'LUHN_FAILED')).toHaveLength(
      EXPECTED_SAMPLE_RESULTS.luhnRejectedCount,
    );
    expect(
      res.rejected.filter((r) => r.reason === 'OCTET_OUT_OF_RANGE'),
    ).toHaveLength(EXPECTED_SAMPLE_RESULTS.invalidIpRejectedCount);
    expect(
      res.rejected.filter((r) => r.reason === 'VERSION_STRING'),
    ).toHaveLength(EXPECTED_SAMPLE_RESULTS.versionRejectedCount);
  });

  it('parses and scans SAMPLE_CSV cleanly across 16 data rows + header', () => {
    const parsed = parseCsvDocument(SAMPLE_CSV);
    expect(parsed.rowCount).toBe(17);
    expect(parsed.colCount).toBe(7);
    const scan = scanCsvDocument(parsed);
    expect(scan.entities.length).toBeGreaterThan(50);
    expect(scan.rejected.some((r) => r.reason === 'LUHN_FAILED')).toBe(true);
    expect(scan.rejected.some((r) => r.reason === 'OCTET_OUT_OF_RANGE')).toBe(true);
  });
});
