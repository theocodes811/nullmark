import { useRef, type ChangeEvent } from 'react';
import {
  ArrowRight,
  Database,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useNullmarkStore } from '../../store/useNullmarkStore';
import { computeAnalyticsSummary } from '../../utils/analyticsSelectors';

export function DashboardView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    setView,
    loadSampleText,
    loadSampleCsv,
    importFileBuffer,
    documentFormat,
    detection,
    csvScan,
    enabledCategories,
    redactUnvalidated,
    auditEntries,
    mode,
  } = useNullmarkStore();

  const entities = documentFormat === 'csv' ? (csvScan?.entities ?? []) : (detection?.entities ?? []);
  const rejected = documentFormat === 'csv' ? (csvScan?.rejected ?? []) : (detection?.rejected ?? []);
  const summary = computeAnalyticsSummary(
    entities,
    rejected,
    enabledCategories,
    redactUnvalidated,
  );

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    importFileBuffer(file.name, buffer);
    e.target.value = '';
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Operational launchpad header */}
      <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-code text-[var(--nm-success)]">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>CLIENT-SIDE SANITIZATION WORKSPACE</span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--nm-fg)]">
              Your sensitive data. Your browser. Your control.
            </h1>
            <p className="text-xs text-[var(--nm-fg-muted)] max-w-2xl leading-relaxed">
              Detect, checksum-validate, and sanitize emails, phone numbers, IPv4/IPv6 addresses,
              PANs, Aadhaar IDs, and payment cards across support tickets, server logs, and CSV
              tables — with zero network transmission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadSampleText}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--nm-accent)] hover:opacity-95 text-[var(--nm-accent-fg)] text-xs font-medium cursor-pointer"
            >
              <Sparkles size={14} aria-hidden="true" />
              LOAD SAMPLE DATA
            </button>
            <button
              type="button"
              onClick={loadSampleCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg)] text-xs font-medium cursor-pointer"
            >
              <FileSpreadsheet size={14} aria-hidden="true" />
              LOAD SAMPLE CSV
            </button>
          </div>
        </div>
      </section>

      {/* Live state strip */}
      <section aria-label="Live session metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Detected Entities</div>
          <div className="text-xl font-semibold font-mono-code tabular-nums mt-1">
            {summary.totalEntities}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-0.5">
            {summary.uniqueEntities} unique canonical
          </div>
        </div>
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Redactions Active</div>
          <div className="text-xl font-semibold font-mono-code tabular-nums mt-1 text-[var(--nm-accent)]">
            {summary.redactionsPerformed}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-0.5">Mode: {mode}</div>
        </div>
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Rejected Candidates</div>
          <div className="text-xl font-semibold font-mono-code tabular-nums mt-1">
            {summary.rejectedCount}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-0.5">
            Checksum / structure refused
          </div>
        </div>
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Audit Events</div>
          <div className="text-xl font-semibold font-mono-code tabular-nums mt-1">
            {auditEntries.length}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-0.5">
            Metadata-only hash chain
          </div>
        </div>
      </section>

      {/* Next safe actions */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--nm-fg)]">
              <FileText size={15} className="text-[var(--nm-accent)]" />
              Paste or Inspect Text
            </div>
            <p className="text-xs text-[var(--nm-fg-muted)] mt-1">
              Open the line-aligned split diff workspace to paste tickets, application logs, or
              recruiter threads with instant mode switching.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('sanitizer')}
            className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs font-medium cursor-pointer"
          >
            Open Sanitizer Workspace
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--nm-fg)]">
              <Database size={15} className="text-[var(--nm-insight)]" />
              Import Local .TXT or .CSV
            </div>
            <p className="text-xs text-[var(--nm-fg-muted)] mt-1">
              Read files locally via the browser File API with binary/NUL sniffing and cell-level
              CSV preservation. Files never leave your device.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload TXT or CSV file"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs font-medium cursor-pointer"
            >
              <Upload size={13} />
              Choose .TXT / .CSV File
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
