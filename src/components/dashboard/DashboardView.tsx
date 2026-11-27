import { useRef, type ChangeEvent } from 'react';
import {
  ArrowRight,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  Filter,
  Fingerprint,
  Globe,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useNullmarkStore } from '../../store/useNullmarkStore';
import { computeAnalyticsSummary } from '../../utils/analyticsSelectors';

const DETECTOR_CAPABILITIES = [
  { label: 'Email Addresses', badge: 'RFC + Domain', icon: Mail, color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  { label: 'Phone Numbers', badge: 'E.164 / Local', icon: Phone, color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  { label: 'IPv4 & IPv6', badge: 'Octet + Version Filter', icon: Globe, color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
  { label: 'Payment Cards', badge: 'Luhn Checksum', icon: CreditCard, color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
  { label: 'Indian PAN', badge: 'PAN Structure', icon: FileText, color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  { label: 'Aadhaar IDs', badge: 'Verhoeff Checksum', icon: Fingerprint, color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' },
  { label: 'API Keys & Secrets', badge: 'Prefix + Entropy', icon: KeyRound, color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' },
] as const;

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
    <div className="max-w-5xl mx-auto space-y-6 pb-6">
      {/* Operational launchpad header */}
      <section className="nm-hero-surface p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-[var(--nm-success)]/30 bg-[var(--nm-success-soft)] text-[11px] font-mono-code font-medium text-[var(--nm-success)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--nm-success)] animate-pulse" aria-hidden="true" />
              <ShieldCheck size={13} aria-hidden="true" />
              <span>CLIENT-SIDE SANITIZATION WORKSPACE</span>
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[var(--nm-fg)] leading-tight">
              Your sensitive data. Your browser. Your control.
            </h1>
            <p className="text-xs sm:text-[13px] text-[var(--nm-fg-muted)] max-w-2xl leading-relaxed">
              Detect, checksum-validate, and sanitize emails, phone numbers, IPv4/IPv6 addresses,
              PANs, Aadhaar IDs, and payment cards across support tickets, server logs, and CSV
              tables — with zero network transmission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadSampleText}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--nm-accent)] hover:brightness-110 text-[var(--nm-accent-fg)] text-xs font-semibold shadow-md shadow-[var(--nm-accent-glow)] cursor-pointer transition-all"
            >
              <Sparkles size={14} aria-hidden="true" />
              LOAD SAMPLE DATA
            </button>
            <button
              type="button"
              onClick={loadSampleCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileSpreadsheet size={14} aria-hidden="true" />
              LOAD SAMPLE CSV
            </button>
          </div>
        </div>
      </section>

      {/* Live state strip */}
      <section aria-label="Live session metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="nm-card p-4 transition-colors hover:border-[var(--nm-border-strong)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--nm-fg-muted)]">Detected Entities</span>
            <span className="p-1.5 rounded-lg bg-[var(--nm-accent-soft)] text-[var(--nm-accent)]">
              <ShieldCheck size={13} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-code tabular-nums mt-2 text-[var(--nm-fg)]">
            {summary.totalEntities}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-1">
            {summary.uniqueEntities} unique canonical
          </div>
        </div>

        <div className="nm-card p-4 transition-colors hover:border-[var(--nm-border-strong)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--nm-fg-muted)]">Redactions Active</span>
            <span className="p-1.5 rounded-lg bg-[var(--nm-insight-soft)] text-[var(--nm-insight)]">
              <Lock size={13} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-code tabular-nums mt-2 text-[var(--nm-accent)]">
            {summary.redactionsPerformed}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-1">Mode: {mode}</div>
        </div>

        <div className="nm-card p-4 transition-colors hover:border-[var(--nm-border-strong)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--nm-fg-muted)]">Rejected Candidates</span>
            <span className="p-1.5 rounded-lg bg-[var(--nm-warning-soft)] text-[var(--nm-warning)]">
              <Filter size={13} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-code tabular-nums mt-2 text-[var(--nm-fg)]">
            {summary.rejectedCount}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-1">
            Checksum / structure refused
          </div>
        </div>

        <div className="nm-card p-4 transition-colors hover:border-[var(--nm-border-strong)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--nm-fg-muted)]">Audit Events</span>
            <span className="p-1.5 rounded-lg bg-[var(--nm-success-soft)] text-[var(--nm-success)]">
              <Link2 size={13} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-code tabular-nums mt-2 text-[var(--nm-fg)]">
            {auditEntries.length}
          </div>
          <div className="text-[11px] text-[var(--nm-fg-subtle)] mt-1">
            Metadata-only hash chain
          </div>
        </div>
      </section>

      {/* Next safe actions */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="nm-card p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[var(--nm-accent)]/40">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-[var(--nm-accent-soft)] border border-[var(--nm-accent)]/20 text-[var(--nm-accent)] shrink-0">
              <FileText size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--nm-fg)]">
                Paste or Inspect Text
              </h2>
              <p className="text-xs text-[var(--nm-fg-muted)] mt-1 leading-relaxed">
                Open the line-aligned split diff workspace to paste tickets, application logs, or
                recruiter threads with instant mode switching.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setView('sanitizer')}
            className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs font-medium cursor-pointer transition-colors"
          >
            Open Sanitizer Workspace
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="nm-card p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[var(--nm-insight)]/40">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-[var(--nm-insight-soft)] border border-[var(--nm-insight)]/20 text-[var(--nm-insight)] shrink-0">
              <Database size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--nm-fg)]">
                Import Local .TXT or .CSV
              </h2>
              <p className="text-xs text-[var(--nm-fg-muted)] mt-1 leading-relaxed">
                Read files locally via the browser File API with binary/NUL sniffing and cell-level
                CSV preservation. Files never leave your device.
              </p>
            </div>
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs font-medium cursor-pointer transition-colors"
            >
              <Upload size={13} />
              Choose .TXT / .CSV File
            </button>
          </div>
        </div>
      </section>

      {/* Supported detectors capability strip */}
      <section className="nm-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--nm-fg-muted)]">
              Local Detection &amp; Checksum Engine
            </h2>
            <p className="text-[11px] text-[var(--nm-fg-subtle)] mt-0.5">
              Every candidate is validated in a dedicated Web Worker before redaction.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[var(--nm-bg-elevated)] border border-[var(--nm-border)] text-[11px] font-mono-code text-[var(--nm-fg-muted)]">
            7 Entity Classes · 4 Redaction Modes
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {DETECTOR_CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.label}
                className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)]/60"
              >
                <span className={`p-1.5 rounded-lg border shrink-0 ${cap.color}`}>
                  <Icon size={14} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--nm-fg)] truncate">
                    {cap.label}
                  </div>
                  <div className="text-[10px] font-mono-code text-[var(--nm-fg-subtle)] truncate">
                    {cap.badge}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
