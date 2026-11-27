import { detectPii, type DetectionResult } from '../engine';
import {
  parseCsvDocument,
  scanCsvDocument,
  type CsvCellScan,
  type CsvColumnStat,
  type ParsedCsvDocument,
} from '../processing/csvProcessor';

export type ScanWorkerRequest =
  | {
      requestId: number;
      kind: 'text';
      text: string;
    }
  | {
      requestId: number;
      kind: 'csv';
      rawCsv: string;
    };

export interface SerializedCsvScanResult {
  parsed: ParsedCsvDocument;
  cellScanEntries: [string, CsvCellScan][];
  entities: DetectionResult['entities'];
  rejected: DetectionResult['rejected'];
  columnStats: CsvColumnStat[];
  candidatesExamined: number;
  durationMs: number;
}

export type ScanWorkerResponse =
  | {
      requestId: number;
      type: 'progress';
      progressPct: number;
    }
  | {
      requestId: number;
      type: 'text_result';
      detection: DetectionResult;
    }
  | {
      requestId: number;
      type: 'csv_result';
      csvScan: SerializedCsvScanResult;
    }
  | {
      requestId: number;
      type: 'error';
      message: string;
    };

self.onmessage = (event: MessageEvent<ScanWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.kind === 'text') {
      self.postMessage({
        requestId: req.requestId,
        type: 'progress',
        progressPct: 15,
      } satisfies ScanWorkerResponse);

      const detection = detectPii(req.text);

      self.postMessage({
        requestId: req.requestId,
        type: 'progress',
        progressPct: 100,
      } satisfies ScanWorkerResponse);

      self.postMessage({
        requestId: req.requestId,
        type: 'text_result',
        detection,
      } satisfies ScanWorkerResponse);
      return;
    }

    if (req.kind === 'csv') {
      self.postMessage({
        requestId: req.requestId,
        type: 'progress',
        progressPct: 10,
      } satisfies ScanWorkerResponse);

      const parsed = parseCsvDocument(req.rawCsv);
      const csvScan = scanCsvDocument(parsed, (pct) => {
        const scaled = Math.min(99, 10 + Math.round(pct * 0.9));
        self.postMessage({
          requestId: req.requestId,
          type: 'progress',
          progressPct: scaled,
        } satisfies ScanWorkerResponse);
      });

      self.postMessage({
        requestId: req.requestId,
        type: 'csv_result',
        csvScan: {
          parsed: csvScan.parsed,
          cellScanEntries: Array.from(csvScan.cellScans.entries()),
          entities: csvScan.entities,
          rejected: csvScan.rejected,
          columnStats: csvScan.columnStats,
          candidatesExamined: csvScan.candidatesExamined,
          durationMs: csvScan.durationMs,
        },
      } satisfies ScanWorkerResponse);
    }
  } catch {
    self.postMessage({
      requestId: req.requestId,
      type: 'error',
      message: 'Local scan failed due to an unexpected parsing error.',
    } satisfies ScanWorkerResponse);
  }
};
