import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Bot,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ALL_ENTITY_TYPES, type EntityType } from '../../engine/entityTypes';
import {
  buildSafeExportFilename,
  normalizeExportNewlines,
  triggerBlobDownload,
} from '../../processing';
import type { RedactionMode } from '../../redaction';
import { useNullmarkStore } from '../../store/useNullmarkStore';
import { computeAnalyticsSummary, selectActiveScanData } from '../../utils/analyticsSelectors';
import { ENTITY_UI_META } from '../../utils/entityMetadata';
import { EntityIcon } from '../common/EntityBadge';
import { CsvTableView } from './CsvTableView';
import { DiffSplitView } from './DiffSplitView';

const ReidentifyModal = lazy(() =>
  import('./ReidentifyModal').then((m) => ({ default: m.ReidentifyModal })),
);
const AiFirewallModal = lazy(() =>
  import('./AiFirewallModal').then((m) => ({ default: m.AiFirewallModal })),
);

const MODE_OPTIONS: { id: RedactionMode; label: string }[] = [
  { id: 'FULL_MASK', label: 'Full Mask' },
  { id: 'PARTIAL_MASK', label: 'Partial Mask' },
  { id: 'PSEUDONYM', label: 'Pseudonymize' },
  { id: 'SYNTHETIC', label: 'Synthetic' },
];

export function SanitizerView({
  onCopySanitized,
}: {
  onCopySanitized: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dragging, setDragging] = useState(false);
  const [reidentifyOpen, setReidentifyOpen] = useState(false);
  const [aiFirewallOpen, setAiFirewallOpen] = useState(false);

  const {
    documentFormat,
    inputText,
    setInputText,
    editorMode,
    setEditorMode,
    editorExpanded,
    setEditorExpanded,
    mode,
    setMode,
    categoryFilters,
    toggleVisualFilter,
    enabledCategories,
    redactUnvalidated,
    detection,
    csvScan,
    redaction,
    csvRedaction,
    scanStatus,
    scanError,
    selectedEntityId,
    selectedRejectedId,
    selectEntity,
    selectRejected,
    sweepCounter,
    triggerScan,
    loadSampleText,
    loadSampleCsv,
    importFileBuffer,
    clearDocument,
    logAuditEvent,
    showToast,
  } = useNullmarkStore(
    useShallow((s) => ({
      documentFormat: s.documentFormat,
      inputText: s.inputText,
      setInputText: s.setInputText,
      editorMode: s.editorMode,
      setEditorMode: s.setEditorMode,
      editorExpanded: s.editorExpanded,
      setEditorExpanded: s.setEditorExpanded,
      mode: s.mode,
      setMode: s.setMode,
      categoryFilters: s.categoryFilters,
      toggleVisualFilter: s.toggleVisualFilter,
      enabledCategories: s.enabledCategories,
      redactUnvalidated: s.redactUnvalidated,
      detection: s.detection,
      csvScan: s.csvScan,
      redaction: s.redaction,
      csvRedaction: s.csvRedaction,
      scanStatus: s.scanStatus,
      scanError: s.scanError,
      selectedEntityId: s.selectedEntityId,
      selectedRejectedId: s.selectedRejectedId,
      selectEntity: s.selectEntity,
      selectRejected: s.selectRejected,
      sweepCounter: s.sweepCounter,
      triggerScan: s.triggerScan,
      loadSampleText: s.loadSampleText,
      loadSampleCsv: s.loadSampleCsv,
      importFileBuffer: s.importFileBuffer,
      clearDocument: s.clearDocument,
      logAuditEvent: s.logAuditEvent,
      showToast: s.showToast,
    })),
  );

  // Debounced live re-scan only when user edits text in edit mode
  const lastEditedInputRef = useRef<string>(inputText);
  useEffect(() => {
    if (documentFormat !== 'text' || editorMode !== 'edit') {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      lastEditedInputRef.current = inputText;
      return;
    }
    if (inputText === lastEditedInputRef.current) return;
    lastEditedInputRef.current = inputText;
    if (!inputText.trim()) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      triggerScan();
    }, 650);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [inputText, documentFormat, editorMode, triggerScan]);

  const summary = useMemo(() => {
    const { entities, rejected } = selectActiveScanData(documentFormat, detection, csvScan);
    return computeAnalyticsSummary(
      entities,
      rejected,
      enabledCategories,
      redactUnvalidated,
    );
  }, [documentFormat, csvScan, detection, enabledCategories, redactUnvalidated]);

  const countsByType = useMemo(() => {
    const map: Record<EntityType, number> = {
      EMAIL: 0,
      PHONE: 0,
      IP_ADDRESS: 0,
      PAN: 0,
      AADHAAR: 0,
      CREDIT_CARD: 0,
      SECRET: 0,
    };
    for (const row of summary.byType) {
      map[row.type] = row.total;
    }
    return map;
  }, [summary]);

  const hasSanitizedOutput =
    documentFormat === 'csv' ? Boolean(csvRedaction) : Boolean(redaction);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    importFileBuffer(file.name, buffer);
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    importFileBuffer(file.name, buffer);
  };

  const handleDownload = () => {
    if (documentFormat === 'csv' && csvRedaction && csvScan) {
      const filename = buildSafeExportFilename('csv');
      triggerBlobDownload(csvRedaction.outputCsv, filename, 'text/csv;charset=utf-8');
      logAuditEvent({
        action: 'DOWNLOAD',
        status: 'ok',
        fileMeta: {
          extension: '.csv',
          sizeBytes: new Blob([csvRedaction.outputCsv]).size,
          rows: csvScan.parsed.rowCount,
          cols: csvScan.parsed.colCount,
        },
        counts: { redactionsPerformed: csvRedaction.redactionsPerformed },
        note: 'Downloaded sanitized CSV file',
      });
      showToast('success', `Downloaded ${filename}`);
      return;
    }

    if (documentFormat === 'text' && redaction) {
      const nl = inputText.includes('\r\n') ? '\r\n' : '\n';
      const content = normalizeExportNewlines(redaction.output, nl);
      const filename = buildSafeExportFilename('txt');
      triggerBlobDownload(content, filename, 'text/plain;charset=utf-8');
      logAuditEvent({
        action: 'DOWNLOAD',
        status: 'ok',
        fileMeta: {
          extension: '.txt',
          sizeBytes: new Blob([content]).size,
        },
        counts: { redactionsPerformed: redaction.redactionsPerformed },
        note: 'Downloaded sanitized TXT file',
      });
      showToast('success', `Downloaded ${filename}`);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`flex flex-col gap-3 h-full min-h-0 relative ${
        editorExpanded ? 'fixed inset-0 z-40 bg-[var(--nm-bg-canvas)] p-4' : ''
      }`}
    >
      {/* Drag-and-drop overlay */}
      {dragging && (
        <div className="absolute inset-0 z-30 border-2 border-dashed border-[var(--nm-accent)] bg-[var(--nm-bg-canvas)]/90 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center gap-2 pointer-events-none">
          <div className="w-12 h-12 rounded-xl bg-[var(--nm-accent-soft)] border border-[var(--nm-accent)]/30 flex items-center justify-center text-[var(--nm-accent)]">
            <Upload size={22} />
          </div>
          <p className="text-sm font-semibold">Drop .TXT or .CSV file to process locally</p>
          <p className="text-xs text-[var(--nm-fg-muted)]">
            Files are read in memory and never uploaded.
          </p>
        </div>
      )}

      {/* Primary action & mode toolbar */}
      <div className="nm-card p-2.5 flex flex-col gap-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Import local file"
            />

            <button
              type="button"
              onClick={loadSampleText}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--nm-accent)] hover:brightness-110 text-[var(--nm-accent-fg)] text-xs font-semibold shadow-sm shadow-[var(--nm-accent-glow)] cursor-pointer transition-all"
            >
              <Sparkles size={13} aria-hidden="true" />
              LOAD SAMPLE DATA
            </button>

            <button
              type="button"
              onClick={loadSampleCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs font-medium cursor-pointer transition-colors"
            >
              <FileSpreadsheet size={13} aria-hidden="true" />
              LOAD SAMPLE CSV
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs cursor-pointer transition-colors"
            >
              <Upload size={13} aria-hidden="true" />
              Upload
            </button>

            {documentFormat === 'text' && (
              <button
                type="button"
                onClick={() =>
                  setEditorMode(editorMode === 'edit' && detection ? 'review' : 'edit')
                }
                disabled={editorMode === 'edit' && !detection}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 text-xs cursor-pointer transition-colors"
              >
                {editorMode === 'review' ? (
                  <>
                    <Edit3 size={13} /> Edit source
                  </>
                ) : (
                  <>
                    <Eye size={13} /> Review diff
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={triggerScan}
              disabled={
                scanStatus === 'scanning' ||
                (documentFormat === 'text' ? !inputText.trim() : false)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nm-accent)]/40 bg-[var(--nm-accent-soft)] hover:bg-[var(--nm-accent)]/20 text-[var(--nm-accent)] text-xs font-medium disabled:opacity-40 cursor-pointer transition-colors"
            >
              {detection || csvScan ? <RefreshCw size={13} /> : <Play size={13} />}
              {detection || csvScan ? 'Re-scan' : 'Scan'}
            </button>

            <button
              type="button"
              onClick={clearDocument}
              disabled={!inputText && !csvScan}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nm-border)] hover:bg-[var(--nm-danger-soft)] hover:border-[var(--nm-danger)]/40 hover:text-[var(--nm-danger)] text-xs text-[var(--nm-fg-muted)] disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Trash2 size={13} />
              Clear
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEditorExpanded(!editorExpanded)}
            aria-label={editorExpanded ? 'Exit expanded workspace' : 'Expand workspace'}
            title={editorExpanded ? 'Exit expanded workspace' : 'Expand workspace'}
            className="p-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] cursor-pointer transition-colors"
          >
            {editorExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>

        {/* Second tier: Redaction Mode + AI Firewall + Re-identify + Export */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--nm-border)]">
          <div
            role="radiogroup"
            aria-label="Redaction mode"
            className="inline-flex rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] p-0.5 text-xs"
          >
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={mode === opt.id}
                onClick={() => setMode(opt.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-all ${
                  mode === opt.id
                    ? 'bg-[var(--nm-accent)] text-[var(--nm-accent-fg)] shadow-sm'
                    : 'text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAiFirewallOpen(true)}
              title="AI Prompt Firewall, Live Round-Trip Re-Hydrator, and Encrypted .nullmark Vault"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--nm-accent)]/40 bg-[var(--nm-accent-soft)] hover:bg-[var(--nm-accent)]/20 text-[var(--nm-accent)] text-xs font-medium cursor-pointer transition-colors"
            >
              <Bot size={13} />
              AI Firewall
            </button>

            <button
              type="button"
              onClick={() => setReidentifyOpen(true)}
              title="Restore placeholders from in-memory session mapping"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs cursor-pointer transition-colors"
            >
              <KeyRound size={13} />
              Re-identify
            </button>

            <button
              type="button"
              onClick={onCopySanitized}
              disabled={!hasSanitizedOutput}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 text-xs font-medium cursor-pointer transition-colors"
            >
              <Copy size={13} />
              Copy sanitized
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!hasSanitizedOutput}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 text-xs font-medium cursor-pointer transition-colors"
            >
              <Download size={13} />
              Download {documentFormat === 'csv' ? 'CSV' : 'TXT'}
            </button>
          </div>
        </div>
      </div>

      {/* Visual-only category filters & count strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[var(--nm-fg-subtle)] mr-1">
            Highlight filter (visual only):
          </span>
          {ALL_ENTITY_TYPES.map((type) => {
            const meta = ENTITY_UI_META[type];
            const active = categoryFilters[type];
            const count = countsByType[type];
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => toggleVisualFilter(type)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-all ${
                  active ? 'opacity-100 shadow-xs' : 'opacity-45 hover:opacity-75'
                }`}
                style={{
                  backgroundColor: active ? meta.bgTint : 'var(--nm-bg-surface)',
                  borderColor: active ? meta.borderColor : 'var(--nm-border)',
                  color: active ? meta.colorHex : 'var(--nm-fg-muted)',
                }}
              >
                <EntityIcon type={type} size={11} />
                <span>{meta.label}</span>
                <span className="font-mono-code tabular-nums font-semibold">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="px-2.5 py-1 rounded-full bg-[var(--nm-bg-surface)] border border-[var(--nm-border)] text-[11px] font-mono-code tabular-nums text-[var(--nm-fg-muted)]">
          Total: {summary.totalEntities} · Unique: {summary.uniqueEntities} · Rejected:{' '}
          {summary.rejectedCount}
        </div>
      </div>

      {/* Error banner */}
      {scanError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-xl border border-[var(--nm-danger)]/50 bg-[var(--nm-danger-soft)] text-xs text-[var(--nm-danger)]"
        >
          {scanError}
        </div>
      )}

      {/* Main Canvas: CSV Table OR Split Diff OR Monospace Source Editor */}
      {documentFormat === 'csv' && csvScan && csvRedaction ? (
        <CsvTableView
          csvScan={csvScan}
          csvRedaction={csvRedaction}
          visualFilters={categoryFilters}
          onSelectEntity={selectEntity}
        />
      ) : editorMode === 'review' && detection && redaction ? (
        <DiffSplitView
          sourceText={inputText}
          sanitizedText={redaction.output}
          entities={detection.entities}
          rejected={detection.rejected}
          replacements={redaction.replacements}
          visualFilters={categoryFilters}
          selectedEntityId={selectedEntityId}
          selectedRejectedId={selectedRejectedId}
          onSelectEntity={selectEntity}
          onSelectRejected={selectRejected}
          sweepCounter={sweepCounter}
        />
      ) : (
        <div className="flex-1 flex flex-col nm-card overflow-hidden min-h-[300px]">
          <div className="px-3.5 py-2.5 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] flex items-center justify-between text-[11px] text-[var(--nm-fg-muted)]">
            <span className="font-medium">Source Input (Monospace Editor)</span>
            <span className="font-mono-code tabular-nums">
              {inputText.length.toLocaleString()} chars · Drop .txt / .csv anywhere
            </span>
          </div>
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Paste support tickets, server logs, employee records, or click LOAD SAMPLE DATA above..."
            aria-label="Sensitive text input"
            spellCheck={false}
            className="flex-1 w-full resize-none bg-transparent p-4 font-mono-code text-[12px] leading-6 text-[var(--nm-fg)] placeholder:text-[var(--nm-fg-subtle)] focus:outline-none"
          />
        </div>
      )}

      <Suspense fallback={null}>
        {reidentifyOpen && (
          <ReidentifyModal open={reidentifyOpen} onClose={() => setReidentifyOpen(false)} />
        )}
        {aiFirewallOpen && (
          <AiFirewallModal open={aiFirewallOpen} onClose={() => setAiFirewallOpen(false)} />
        )}
      </Suspense>
    </div>
  );
}
