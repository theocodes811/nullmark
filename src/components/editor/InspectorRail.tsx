import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';
import { getAuditActionLabel, useNullmarkStore } from '../../store/useNullmarkStore';
import { selectActiveScanData } from '../../utils/analyticsSelectors';
import {
  ENTITY_UI_META,
  REJECTION_REASON_LABEL,
  VALIDATION_STATUS_LABEL,
} from '../../utils/entityMetadata';
import { EntityBadge } from '../common/EntityBadge';

function computeLuhnBreakdown(rawSlice: string): {
  digits: Array<{ digit: number; doubled: boolean; value: number }>;
  sum: number;
  valid: boolean;
} | null {
  const digitsOnly = rawSlice.replace(/\D/g, '');
  if (digitsOnly.length < 12 || digitsOnly.length > 19) return null;
  const arr = [...digitsOnly].map(Number);
  const digits: Array<{ digit: number; doubled: boolean; value: number }> = [];
  let sum = 0;
  for (let i = 0; i < arr.length; i += 1) {
    const posFromRight = arr.length - 1 - i;
    const doubled = posFromRight % 2 === 1;
    const raw = arr[i]!;
    const v = doubled ? (raw * 2 > 9 ? raw * 2 - 9 : raw * 2) : raw;
    sum += v;
    digits.push({ digit: raw, doubled, value: v });
  }
  return { digits, sum, valid: sum % 10 === 0 };
}

export function InspectorRail() {
  const {
    documentFormat,
    inputText,
    detection,
    csvScan,
    scanStatus,
    scanProgress,
    selectedEntityId,
    selectedRejectedId,
    selectRejected,
    mappingEntries,
    revealedPlaceholders,
    revealPlaceholder,
    hidePlaceholder,
    auditEntries,
    setView,
  } = useNullmarkStore(
    useShallow((s) => ({
      documentFormat: s.documentFormat,
      inputText: s.inputText,
      detection: s.detection,
      csvScan: s.csvScan,
      scanStatus: s.scanStatus,
      scanProgress: s.scanProgress,
      selectedEntityId: s.selectedEntityId,
      selectedRejectedId: s.selectedRejectedId,
      selectRejected: s.selectRejected,
      mappingEntries: s.mappingEntries,
      revealedPlaceholders: s.revealedPlaceholders,
      revealPlaceholder: s.revealPlaceholder,
      hidePlaceholder: s.hidePlaceholder,
      auditEntries: s.auditEntries,
      setView: s.setView,
    })),
  );

  const [tab, setTab] = useState<'inspect' | 'mappings' | 'activity'>('inspect');

  const { entities, rejected } = useMemo(
    () => selectActiveScanData(documentFormat, detection, csvScan),
    [documentFormat, detection, csvScan],
  );

  const selectedEntity = selectedEntityId
    ? entities.find((e) => e.id === selectedEntityId) ?? null
    : null;
  const selectedRejected = selectedRejectedId
    ? rejected.find((r) => r.id === selectedRejectedId) ?? null
    : null;

  const durationMs =
    documentFormat === 'csv' ? csvScan?.durationMs : detection?.stats.durationMs;

  return (
    <div className="flex flex-col h-full text-xs">
      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label="Inspector sections"
        className="flex border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] px-2 pt-2 gap-1 shrink-0"
      >
        {(
          [
            { id: 'inspect', label: 'Validation' },
            { id: 'mappings', label: `Mappings (${mappingEntries.length})` },
            { id: 'activity', label: `Audit (${auditEntries.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded-t border-b-2 cursor-pointer ${
              tab === t.id
                ? 'border-[var(--nm-accent)] text-[var(--nm-fg)] bg-[var(--nm-bg-surface)]'
                : 'border-transparent text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-3">
        {/* Scan status bar */}
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--nm-fg-muted)]">Worker status</span>
            <span className="font-mono-code tabular-nums text-[var(--nm-fg)]">
              {scanStatus === 'scanning'
                ? `Scanning (${scanProgress}%)`
                : scanStatus === 'done'
                  ? `Done (${durationMs !== undefined ? `${durationMs.toFixed(1)} ms` : '—'})`
                  : scanStatus === 'error'
                    ? 'Error'
                    : 'Idle'}
            </span>
          </div>
          {scanStatus === 'scanning' && (
            <div className="h-1 w-full bg-[var(--nm-border)] rounded overflow-hidden">
              <div
                className="h-full bg-[var(--nm-accent)] transition-all"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
          )}
        </div>

        {tab === 'inspect' && (
          <div className="space-y-3">
            {selectedEntity ? (
              <div className="border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] rounded p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <EntityBadge type={selectedEntity.type} />
                  <span className="text-[11px] font-mono-code text-[var(--nm-fg-muted)]">
                    {selectedEntity.confidence} confidence
                  </span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--nm-fg-muted)]">Validation</span>
                    <span className="font-medium text-[var(--nm-fg)]">
                      {VALIDATION_STATUS_LABEL[selectedEntity.status]}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--nm-fg-muted)]">Offsets (UTF-16)</span>
                    <span className="font-mono-code tabular-nums">
                      [{selectedEntity.start}, {selectedEntity.end})
                    </span>
                  </div>
                  {selectedEntity.metadata.network && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--nm-fg-muted)]">Card network</span>
                      <span className="font-medium">{selectedEntity.metadata.network}</span>
                    </div>
                  )}
                  {selectedEntity.metadata.ipVersion && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--nm-fg-muted)]">IP scope</span>
                      <span className="font-mono-code">
                        {selectedEntity.metadata.ipVersion} · {selectedEntity.metadata.ipScope}
                      </span>
                    </div>
                  )}
                  {selectedEntity.metadata.holderType && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--nm-fg-muted)]">PAN holder</span>
                      <span>{selectedEntity.metadata.holderType}</span>
                    </div>
                  )}
                  {selectedEntity.metadata.cell && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--nm-fg-muted)]">CSV cell</span>
                      <span className="font-mono-code tabular-nums">
                        R{selectedEntity.metadata.cell.row + 1}:C{selectedEntity.metadata.cell.col + 1}
                      </span>
                    </div>
                  )}
                </div>
                {selectedEntity.type === 'CREDIT_CARD' &&
                  documentFormat === 'text' &&
                  (() => {
                    const luhn = computeLuhnBreakdown(
                      inputText.slice(selectedEntity.start, selectedEntity.end),
                    );
                    if (!luhn) return null;
                    return (
                      <div className="pt-2 border-t border-[var(--nm-border)] space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono-code">
                          <span className="text-[var(--nm-fg-muted)]">LUHN MOD-10 PROOF</span>
                          <span className="text-[var(--nm-success)]">
                            Σ = {luhn.sum} (mod 10 = {luhn.sum % 10})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-0.5 font-mono-code text-[10px]">
                          {luhn.digits.map((d, i) => (
                            <span
                              key={i}
                              title={d.doubled ? `×2 → ${d.value}` : `×1 → ${d.value}`}
                              className={`px-1 py-0.5 rounded border ${
                                d.doubled
                                  ? 'border-[var(--nm-accent)]/40 bg-[var(--nm-accent-soft)] text-[var(--nm-accent)]'
                                  : 'border-[var(--nm-border)] bg-[var(--nm-bg-surface)] text-[var(--nm-fg-muted)]'
                              }`}
                            >
                              {d.value}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                <p className="text-[10px] text-[var(--nm-fg-subtle)] pt-1 border-t border-[var(--nm-border)]">
                  Checksum/structure validation confirms mathematical syntax only, not whether an
                  identifier was officially issued.
                </p>
              </div>
            ) : selectedRejected ? (
              <div className="border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] rounded p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--nm-fg-muted)]">
                    <ShieldAlert size={13} />
                    Rejected {ENTITY_UI_META[selectedRejected.type].label}
                  </span>
                  <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[var(--nm-rejected-bg)] text-[var(--nm-fg-muted)]">
                    NOT REDACTED
                  </span>
                </div>
                <div className="text-[11px] space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--nm-fg-muted)]">Reason code</span>
                    <span className="font-mono-code text-[var(--nm-warning)]">
                      {selectedRejected.reason}
                    </span>
                  </div>
                  <div className="text-[var(--nm-fg-muted)]">
                    {REJECTION_REASON_LABEL[selectedRejected.reason]}
                  </div>
                </div>
                {selectedRejected.reason === 'LUHN_FAILED' &&
                  documentFormat === 'text' &&
                  (() => {
                    const luhn = computeLuhnBreakdown(
                      inputText.slice(selectedRejected.start, selectedRejected.end),
                    );
                    if (!luhn) return null;
                    return (
                      <div className="pt-2 border-t border-[var(--nm-border)] space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono-code">
                          <span className="text-[var(--nm-fg-muted)]">LUHN MOD-10 PROOF</span>
                          <span className="text-[var(--nm-warning)]">
                            Σ = {luhn.sum} (mod 10 = {luhn.sum % 10} ≠ 0)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-0.5 font-mono-code text-[10px]">
                          {luhn.digits.map((d, i) => (
                            <span
                              key={i}
                              title={d.doubled ? `×2 → ${d.value}` : `×1 → ${d.value}`}
                              className={`px-1 py-0.5 rounded border ${
                                d.doubled
                                  ? 'border-[var(--nm-warning)]/40 bg-[var(--nm-warning-soft)] text-[var(--nm-warning)]'
                                  : 'border-[var(--nm-border)] bg-[var(--nm-bg-surface)] text-[var(--nm-fg-muted)]'
                              }`}
                            >
                              {d.value}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
              </div>
            ) : (
              <div className="border border-dashed border-[var(--nm-border)] rounded p-3 text-[11px] text-[var(--nm-fg-muted)]">
                Select or focus any highlighted span in the Original view to inspect its
                validation status, checksum tier, or rejection reason.
              </div>
            )}

            {/* Rejected candidates list */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-[var(--nm-fg-muted)]">
                <span>Refused / Rejected ({rejected.length})</span>
                <AlertCircle size={12} aria-hidden="true" />
              </div>
              {rejected.length === 0 ? (
                <div className="text-[11px] text-[var(--nm-fg-subtle)]">
                  No candidates rejected in current document.
                </div>
              ) : (
                <ul className="space-y-1 max-h-60 overflow-auto">
                  {rejected.slice(0, 40).map((rej) => (
                    <li key={rej.id}>
                      <button
                        type="button"
                        onClick={() => selectRejected(rej.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded border text-[11px] cursor-pointer transition-colors ${
                          selectedRejectedId === rej.id
                            ? 'border-[var(--nm-warning)] bg-[var(--nm-warning-soft)]'
                            : 'border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)]'
                        }`}
                      >
                        <span className="truncate font-mono-code text-[var(--nm-fg-muted)]">
                          {ENTITY_UI_META[rej.type].shortTag} · {rej.reason}
                        </span>
                        <span className="text-[10px] text-[var(--nm-fg-subtle)] shrink-0">
                          [{rej.start}..{rej.end}]
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {tab === 'mappings' && (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2 p-2 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] text-[11px] text-[var(--nm-fg-muted)]">
              <KeyRound size={13} className="shrink-0 mt-0.5 text-[var(--nm-accent)]" />
              <span>
                In-memory pseudonym table only. Original values stay hidden until explicitly
                revealed (auto-hides in 10s).
              </span>
            </div>

            {mappingEntries.length === 0 ? (
              <div className="text-[11px] text-[var(--nm-fg-subtle)] py-4 text-center">
                Scan a document to populate consistent pseudonym mappings.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {mappingEntries.map((entry) => {
                  const isRevealed = Boolean(revealedPlaceholders[entry.placeholder]);
                  return (
                    <li
                      key={entry.placeholder}
                      className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-code font-medium text-[var(--nm-accent)]">
                          {entry.placeholder}
                        </span>
                        <span className="text-[11px] text-[var(--nm-fg-muted)] tabular-nums">
                          {entry.occurrences} {entry.occurrences === 1 ? 'occurrence' : 'occurrences'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="font-mono-code text-[11px] text-[var(--nm-fg)] truncate">
                          {isRevealed ? entry.sampleOriginal : '••••••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            isRevealed
                              ? hidePlaceholder(entry.placeholder)
                              : revealPlaceholder(entry.placeholder)
                          }
                          aria-label={
                            isRevealed
                              ? `Hide original value for ${entry.placeholder}`
                              : `Reveal original value for ${entry.placeholder}`
                          }
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--nm-border-strong)] hover:bg-[var(--nm-bg-hover)] text-[10px] text-[var(--nm-fg-muted)] cursor-pointer shrink-0"
                        >
                          {isRevealed ? <EyeOff size={11} /> : <Eye size={11} />}
                          {isRevealed ? 'Hide' : 'Reveal 10s'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {tab === 'activity' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--nm-fg-muted)]">
              <span className="inline-flex items-center gap-1">
                <History size={12} /> Recent local events
              </span>
              <button
                type="button"
                onClick={() => setView('audit')}
                className="text-[var(--nm-accent)] hover:underline cursor-pointer"
              >
                Full log
              </button>
            </div>
            {auditEntries.length === 0 ? (
              <div className="text-[11px] text-[var(--nm-fg-subtle)] py-4 text-center">
                No audit events yet.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {[...auditEntries]
                  .reverse()
                  .slice(0, 12)
                  .map((a) => (
                    <li
                      key={a.id}
                      className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--nm-fg)] flex items-center gap-1">
                          <CheckCircle2 size={11} className="text-[var(--nm-success)]" />
                          {getAuditActionLabel(a.action)}
                        </span>
                        <span className="font-mono-code text-[10px] text-[var(--nm-fg-subtle)] tabular-nums">
                          {a.timestamp.slice(11, 19)}
                        </span>
                      </div>
                      {a.note && (
                        <div className="text-[10px] text-[var(--nm-fg-muted)] truncate">
                          {a.note}
                        </div>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
