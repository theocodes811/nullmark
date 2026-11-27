import Papa from 'papaparse';
import {
  ALL_ENTITY_TYPES,
  detectPii,
  type DetectedEntity,
  type EntityType,
  type RejectedCandidate,
} from '../engine';
import {
  redactText,
  type RedactionOptions,
  type RedactionReplacement,
} from '../redaction';
import { detectNewlineStyle } from './fileParser';

export interface ParsedCsvDocument {
  rows: string[][];
  delimiter: string;
  newline: '\r\n' | '\n';
  hadTrailingNewline: boolean;
  rowCount: number;
  colCount: number;
  headerHints: (EntityType | null)[];
}

export interface CsvCellScan {
  row: number;
  col: number;
  original: string;
  entities: DetectedEntity[];
  rejected: RejectedCandidate[];
}

export interface CsvColumnStat {
  col: number;
  headerName: string;
  hint: EntityType | null;
  entityCount: number;
  byType: Record<EntityType, number>;
}

export interface CsvScanResult {
  parsed: ParsedCsvDocument;
  cellScans: Map<string, CsvCellScan>;
  entities: DetectedEntity[];
  rejected: RejectedCandidate[];
  columnStats: CsvColumnStat[];
  candidatesExamined: number;
  durationMs: number;
}

export interface CsvRedactionResult {
  sanitizedRows: string[][];
  cellReplacements: Map<string, RedactionReplacement[]>;
  outputCsv: string;
  redactionsPerformed: number;
}

export function csvCellKey(row: number, col: number): string {
  return `${row}:${col}`;
}

export function inferColumnHeaderHint(headerText: string): EntityType | null {
  const normalized = headerText.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  if (!normalized) return null;

  if (/(?:^|_)(?:email|e_mail|mail)(?:$|_)/.test(normalized)) return 'EMAIL';
  if (/(?:^|_)(?:phone|mobile|tel|telephone|contact_no|cell)(?:$|_)/.test(normalized)) return 'PHONE';
  if (/(?:^|_)(?:ip|ip_address|ipv4|ipv6|client_ip|remote_addr)(?:$|_)/.test(normalized)) return 'IP_ADDRESS';
  if (/(?:^|_)(?:pan|pan_no|pan_number|tax_id)(?:$|_)/.test(normalized)) return 'PAN';
  if (/(?:^|_)(?:aadhaar|aadhar|uid|uidai)(?:$|_)/.test(normalized)) return 'AADHAAR';
  if (/(?:^|_)(?:card|credit_card|cc|card_number|pan_card)(?:$|_)/.test(normalized)) {
    return normalized === 'pan_card' ? 'PAN' : 'CREDIT_CARD';
  }

  return null;
}

/**
 * Parses CSV into a 2-D string array using PapaParse inside the current execution context
 * (never spawning PapaParse's blob worker, which CSP blocks).
 */
export function parseCsvDocument(rawCsv: string): ParsedCsvDocument {
  const newline = detectNewlineStyle(rawCsv);
  const hadBom = rawCsv.startsWith('\uFEFF');
  const clean = hadBom ? rawCsv.slice(1) : rawCsv;

  let hadTrailingNewline = false;
  let body = clean;
  if (body.endsWith('\r\n')) {
    hadTrailingNewline = true;
    body = body.slice(0, -2);
  } else if (body.endsWith('\n')) {
    hadTrailingNewline = true;
    body = body.slice(0, -1);
  }

  if (body.length === 0) {
    return {
      rows: [],
      delimiter: ',',
      newline,
      hadTrailingNewline,
      rowCount: 0,
      colCount: 0,
      headerHints: [],
    };
  }

  const result = Papa.parse<string[]>(body, {
    header: false,
    delimiter: '',
    delimitersToGuess: [',', ';', '\t', '|'],
    skipEmptyLines: false,
    dynamicTyping: false,
  });

  const rows = result.data.map((row) =>
    Array.isArray(row) ? row.map((cell) => (cell == null ? '' : String(cell))) : [String(row)],
  );

  const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const headerRow = rows[0] ?? [];
  const headerHints: (EntityType | null)[] = [];
  for (let c = 0; c < colCount; c += 1) {
    headerHints.push(inferColumnHeaderHint(headerRow[c] ?? ''));
  }

  return {
    rows,
    delimiter: result.meta.delimiter || ',',
    newline,
    hadTrailingNewline,
    rowCount: rows.length,
    colCount,
    headerHints,
  };
}

/**
 * Serializes a 2-D array back to CSV preserving original delimiter and newline style.
 */
export function serializeCsvDocument(
  rows: readonly (readonly string[])[],
  delimiter: string,
  newline: '\r\n' | '\n',
  hadTrailingNewline = false,
): string {
  if (rows.length === 0) return '';
  const serialized = Papa.unparse(rows as string[][], {
    delimiter,
    newline,
    quotes: false,
    escapeChar: '"',
    quoteChar: '"',
  });
  return hadTrailingNewline ? `${serialized}${newline}` : serialized;
}

function emptyByType(): Record<EntityType, number> {
  return {
    EMAIL: 0,
    PHONE: 0,
    IP_ADDRESS: 0,
    PAN: 0,
    AADHAAR: 0,
    CREDIT_CARD: 0,
    SECRET: 0,
  };
}

/**
 * Scans every cell of a parsed 2-D CSV array independently so entities never cross cell boundaries.
 */
export function scanCsvDocument(
  parsed: ParsedCsvDocument,
  onProgress?: (progressPct: number) => void,
): CsvScanResult {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cellScans = new Map<string, CsvCellScan>();
  const entities: DetectedEntity[] = [];
  const rejected: RejectedCandidate[] = [];

  const columnStats: CsvColumnStat[] = Array.from({ length: parsed.colCount }, (_, col) => ({
    col,
    headerName: parsed.rows[0]?.[col] ?? `Column ${col + 1}`,
    hint: parsed.headerHints[col] ?? null,
    entityCount: 0,
    byType: emptyByType(),
  }));

  let candidatesExamined = 0;
  const totalRows = parsed.rows.length;

  for (let r = 0; r < totalRows; r += 1) {
    const row = parsed.rows[r]!;
    for (let c = 0; c < row.length; c += 1) {
      const cellValue = row[c]!;
      const headerHintType = r > 0 ? (parsed.headerHints[c] ?? null) : null;
      const cellRes = detectPii(cellValue, { headerHintType });
      candidatesExamined += cellRes.stats.candidatesExamined;

      if (cellRes.entities.length > 0 || cellRes.rejected.length > 0) {
        const taggedEntities = cellRes.entities.map((ent, idx) => ({
          ...ent,
          id: `c_${r}_${c}_${idx}_${ent.id}`,
          metadata: {
            ...ent.metadata,
            cell: { row: r, col: c },
          },
        }));
        const taggedRejected = cellRes.rejected.map((rej, idx) => ({
          ...rej,
          id: `crej_${r}_${c}_${idx}_${rej.id}`,
        }));

        cellScans.set(csvCellKey(r, c), {
          row: r,
          col: c,
          original: cellValue,
          entities: taggedEntities,
          rejected: taggedRejected,
        });

        for (const ent of taggedEntities) {
          entities.push(ent);
          const colStat = columnStats[c];
          if (colStat) {
            colStat.entityCount += 1;
            colStat.byType[ent.type] += 1;
          }
        }
        for (const rej of taggedRejected) {
          rejected.push(rej);
        }
      }
    }

    if (onProgress && totalRows > 0 && (r % 200 === 0 || r === totalRows - 1)) {
      onProgress(Math.round(((r + 1) / totalRows) * 100));
    }
  }

  // Ensure all entity types keys exist in columnStats
  for (const stat of columnStats) {
    for (const t of ALL_ENTITY_TYPES) {
      stat.byType[t] = stat.byType[t] ?? 0;
    }
  }

  const durationMs = Math.max(
    0,
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
  );

  return {
    parsed,
    cellScans,
    entities,
    rejected,
    columnStats,
    candidatesExamined,
    durationMs,
  };
}

/**
 * Redacts every scanned CSV cell in row-major order using a single shared PseudonymSession,
 * preserving table structure, quoting, delimiters, and untouched cells.
 */
export function redactCsvDocument(
  scan: CsvScanResult,
  options: RedactionOptions,
): CsvRedactionResult {
  const session = options.pseudonymSession;
  if (session && options.resetOccurrences !== false) {
    session.resetOccurrenceCounts();
  }

  const cellReplacements = new Map<string, RedactionReplacement[]>();
  let redactionsPerformed = 0;

  const sanitizedRows = scan.parsed.rows.map((row, r) =>
    row.map((cellValue, c) => {
      const key = csvCellKey(r, c);
      const cellScan = scan.cellScans.get(key);
      if (!cellScan || cellScan.entities.length === 0) {
        return cellValue;
      }

      const red = redactText(cellValue, cellScan.entities, {
        ...options,
        resetOccurrences: false,
      });

      if (red.replacements.length > 0) {
        cellReplacements.set(key, red.replacements);
        redactionsPerformed += red.redactionsPerformed;
      }

      return red.output;
    }),
  );

  const outputCsv = serializeCsvDocument(
    sanitizedRows,
    scan.parsed.delimiter,
    scan.parsed.newline,
    scan.parsed.hadTrailingNewline,
  );

  return {
    sanitizedRows,
    cellReplacements,
    outputCsv,
    redactionsPerformed,
  };
}
