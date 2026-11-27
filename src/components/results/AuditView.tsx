import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { CheckCircle2, Download, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import {
  exportAuditJson,
  exportAuditMarkdown,
  filterAuditEntries,
  verifyAuditChain,
  type AuditAction,
  type AuditVerificationResult,
} from '../../audit';
import { triggerBlobDownload } from '../../processing';
import { getAuditActionLabel, useNullmarkStore } from '../../store/useNullmarkStore';

const ACTION_OPTIONS: readonly (AuditAction | 'ALL')[] = [
  'ALL',
  'IMPORT',
  'SCAN',
  'MODE_CHANGE',
  'REDACTION',
  'COPY',
  'DOWNLOAD',
  'SETTINGS_CHANGE',
  'REIDENTIFY',
  'CLEAR',
  'RESET',
];

export function AuditView() {
  const { auditEntries, clearAuditLog, showToast } = useNullmarkStore(
    useShallow((s) => ({
      auditEntries: s.auditEntries,
      clearAuditLog: s.clearAuditLog,
      showToast: s.showToast,
    })),
  );
  const [actionFilter, setActionFilter] = useState<AuditAction | 'ALL'>('ALL');
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);

  const filtered = useMemo(
    () => filterAuditEntries(auditEntries, actionFilter),
    [auditEntries, actionFilter],
  );

  const handleVerify = async () => {
    const res = await verifyAuditChain(auditEntries);
    setVerification(res);
    showToast(
      res.valid ? 'success' : 'error',
      res.valid
        ? `Hash chain verified (${res.checkedCount} entries intact).`
        : `Hash chain mismatch at entry #${(res.brokenIndex ?? 0) + 1}.`,
    );
  };

  const handleExportJson = () => {
    const json = exportAuditJson(filtered);
    triggerBlobDownload(json, 'nullmark-audit-report.json', 'application/json;charset=utf-8');
    showToast('success', 'Exported metadata-only JSON audit report.');
  };

  const handleExportMarkdown = () => {
    const md = exportAuditMarkdown(filtered);
    triggerBlobDownload(md, 'nullmark-audit-report.md', 'text/markdown;charset=utf-8');
    showToast('success', 'Exported metadata-only Markdown audit report.');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-[var(--nm-fg)]">Local Audit Trail</h1>
          <p className="text-xs text-[var(--nm-fg-muted)]">
            Metadata, timestamps, settings snapshots, and aggregate counts only. Zero raw PII,
            mapping values, or file names are recorded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            aria-label="Filter audit entries by action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as AuditAction | 'ALL')}
            className="px-2 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] text-xs"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'ALL' ? 'All actions' : getAuditActionLabel(opt)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleVerify}
            disabled={auditEntries.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 cursor-pointer"
          >
            <ShieldCheck size={13} />
            Verify Chain
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 cursor-pointer"
          >
            <Download size={13} /> JSON
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 cursor-pointer"
          >
            <Download size={13} /> Markdown
          </button>

          <button
            type="button"
            onClick={clearAuditLog}
            disabled={auditEntries.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[var(--nm-border)] hover:bg-[var(--nm-danger-soft)] hover:text-[var(--nm-danger)] disabled:opacity-40 cursor-pointer"
          >
            <Trash2 size={13} /> Clear
          </button>
        </div>
      </div>

      {verification && (
        <div
          className={`flex items-center gap-2 px-3 py-2 rounded border text-xs ${
            verification.valid
              ? 'border-[var(--nm-success)] bg-[var(--nm-success-soft)] text-[var(--nm-success)]'
              : 'border-[var(--nm-danger)] bg-[var(--nm-danger-soft)] text-[var(--nm-danger)]'
          }`}
        >
          {verification.valid ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
          <span>
            {verification.valid
              ? `SHA-256 hash chain verified across ${verification.checkedCount} metadata entries.`
              : `Hash chain integrity check failed at index ${verification.brokenIndex}.`}
          </span>
        </div>
      )}

      <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md overflow-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--nm-fg-muted)]">
            No audit events recorded for the current filter.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[var(--nm-bg-elevated)] border-b border-[var(--nm-border)] text-[11px] text-[var(--nm-fg-muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">Timestamp</th>
                <th className="px-3 py-2 font-medium">Action</th>
                <th className="px-3 py-2 font-medium">Mode</th>
                <th className="px-3 py-2 font-medium text-right">Entities</th>
                <th className="px-3 py-2 font-medium text-right">Redacted</th>
                <th className="px-3 py-2 font-medium text-right">Rejected</th>
                <th className="px-3 py-2 font-medium">File Meta</th>
                <th className="px-3 py-2 font-medium">SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {[...filtered].reverse().map((entry) => (
                <tr
                  key={entry.id}
                  className="border-b border-[var(--nm-border)]/60 hover:bg-[var(--nm-bg-hover)]/40"
                >
                  <td className="px-3 py-2 font-mono-code text-[11px] text-[var(--nm-fg-muted)] tabular-nums whitespace-nowrap">
                    {entry.timestamp.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="px-3 py-2 font-medium whitespace-nowrap">
                    {getAuditActionLabel(entry.action)}
                  </td>
                  <td className="px-3 py-2 font-mono-code text-[11px] text-[var(--nm-fg-muted)]">
                    {entry.mode}
                  </td>
                  <td className="px-3 py-2 font-mono-code text-right tabular-nums">
                    {entry.counts?.totalEntities ?? '—'}
                  </td>
                  <td className="px-3 py-2 font-mono-code text-right tabular-nums text-[var(--nm-accent)]">
                    {entry.counts?.redactionsPerformed ?? '—'}
                  </td>
                  <td className="px-3 py-2 font-mono-code text-right tabular-nums">
                    {entry.counts?.rejectedCount ?? '—'}
                  </td>
                  <td className="px-3 py-2 font-mono-code text-[11px] text-[var(--nm-fg-muted)] whitespace-nowrap">
                    {entry.fileMeta
                      ? `${entry.fileMeta.extension} · ${(entry.fileMeta.sizeBytes / 1024).toFixed(1)} KB${
                          entry.fileMeta.rows ? ` (${entry.fileMeta.rows}×${entry.fileMeta.cols})` : ''
                        }`
                      : 'text'}
                  </td>
                  <td className="px-3 py-2 font-mono-code text-[11px] text-[var(--nm-fg-subtle)]">
                    {entry.entryHash.slice(0, 12)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
