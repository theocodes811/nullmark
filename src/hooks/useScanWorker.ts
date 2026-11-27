import { detectPii } from '../engine';
import {
  parseCsvDocument,
  scanCsvDocument,
  type CsvScanResult,
} from '../processing/csvProcessor';
import type {
  ScanWorkerRequest,
  ScanWorkerResponse,
} from '../workers/scanWorker';

export interface WorkerCallbacks {
  onProgress: (requestId: number, progressPct: number) => void;
  onTextResult: (requestId: number, detection: ReturnType<typeof detectPii>) => void;
  onCsvResult: (requestId: number, csvScan: CsvScanResult) => void;
  onError: (requestId: number, message: string) => void;
}

/**
 * Manages the lifecycle of the single local Web Worker, supporting cancellation by requestId
 * and full termination + recreation on Reset Session.
 */
export class ScanWorkerClient {
  private worker: Worker | null = null;
  private callbacks: WorkerCallbacks | null = null;

  public attach(callbacks: WorkerCallbacks): void {
    this.callbacks = callbacks;
  }

  private ensureWorker(): Worker | null {
    if (typeof Worker === 'undefined') {
      return null;
    }
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/scanWorker.ts', import.meta.url),
        { type: 'module' },
      );
      this.worker.onmessage = (event: MessageEvent<ScanWorkerResponse>) => {
        const msg = event.data;
        if (!this.callbacks) return;

        if (msg.type === 'progress') {
          this.callbacks.onProgress(msg.requestId, msg.progressPct);
        } else if (msg.type === 'text_result') {
          this.callbacks.onTextResult(msg.requestId, msg.detection);
        } else if (msg.type === 'csv_result') {
          this.callbacks.onCsvResult(msg.requestId, {
            parsed: msg.csvScan.parsed,
            cellScans: new Map(msg.csvScan.cellScanEntries),
            entities: msg.csvScan.entities,
            rejected: msg.csvScan.rejected,
            columnStats: msg.csvScan.columnStats,
            candidatesExamined: msg.csvScan.candidatesExamined,
            durationMs: msg.csvScan.durationMs,
          });
        } else if (msg.type === 'error') {
          this.callbacks.onError(msg.requestId, msg.message);
        }
      };
      this.worker.onerror = () => {
        this.callbacks?.onError(-1, 'Worker execution error occurred locally.');
      };
    }
    return this.worker;
  }

  public post(req: ScanWorkerRequest): void {
    const worker = this.ensureWorker();
    if (worker) {
      worker.postMessage(req);
      return;
    }

    // Fallback for test environments without Web Workers (e.g. jsdom)
    try {
      this.callbacks?.onProgress(req.requestId, 20);
      if (req.kind === 'text') {
        const detection = detectPii(req.text);
        this.callbacks?.onProgress(req.requestId, 100);
        this.callbacks?.onTextResult(req.requestId, detection);
      } else {
        const parsed = parseCsvDocument(req.rawCsv);
        const csvScan = scanCsvDocument(parsed);
        this.callbacks?.onProgress(req.requestId, 100);
        this.callbacks?.onCsvResult(req.requestId, csvScan);
      }
    } catch {
      this.callbacks?.onError(req.requestId, 'Local scan failed.');
    }
  }

  public recreate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const scanWorkerClient = new ScanWorkerClient();
