import { create } from 'zustand';
import {
  createAuditEntry,
  GENESIS_HASH,
  type AuditAction,
  type AuditEntry,
  type AuditEntryInput,
  type AuditFileMetadata,
} from '../audit';
import {
  ALL_ENTITY_TYPES,
  type DetectedEntity,
  type DetectionResult,
  type EntityType,
  type RejectedCandidate,
  type RejectionReason,
} from '../engine';
import { scanWorkerClient } from '../hooks/useScanWorker';
import {
  parseFileBuffer,
  redactCsvDocument,
  SAMPLE_CLINICAL_NOTE,
  SAMPLE_CSV,
  SAMPLE_RESUME,
  SAMPLE_TEXT,
  type CsvRedactionResult,
  type CsvScanResult,
} from '../processing';
import {
  DEFAULT_ENABLED_CATEGORIES,
  PseudonymSession,
  redactText,
  type CustomLabels,
  type EnabledCategories,
  type PseudonymMappingEntry,
  type RedactionMode,
  type RedactionResult,
} from '../redaction';
import {
  applyThemeClass,
  loadPreferences,
  savePreferences,
  type NullmarkPreferences,
  type ThemeMode,
} from '../utils/preferences';

export type WorkspaceView =
  | 'dashboard'
  | 'sanitizer'
  | 'analytics'
  | 'audit'
  | 'privacy'
  | 'settings';

export type DocumentFormat = 'text' | 'csv';
export type EditorMode = 'edit' | 'review';

interface HistorySnapshot {
  documentFormat: DocumentFormat;
  inputText: string;
  rawCsvText: string;
  mode: RedactionMode;
  enabledCategories: EnabledCategories;
  redactUnvalidated: boolean;
}

export interface ToastMessage {
  id: number;
  kind: 'info' | 'success' | 'error';
  message: string;
}

interface NullmarkState {
  // Navigation & layout
  showLanding: boolean;
  activeView: WorkspaceView;
  inspectorOpen: boolean;
  editorExpanded: boolean;
  editorMode: EditorMode;

  // Preferences (persisted non-sensitive only)
  theme: ThemeMode;
  defaultMode: RedactionMode;
  enabledCategories: EnabledCategories;
  redactUnvalidated: boolean;
  maxFileSizeMb: number;
  customLabels: CustomLabels;

  // Document & scan state (memory-only)
  documentFormat: DocumentFormat;
  inputText: string;
  rawCsvText: string;
  fileMeta: AuditFileMetadata | null;
  mode: RedactionMode;
  categoryFilters: EnabledCategories;
  scanStatus: 'idle' | 'scanning' | 'done' | 'error';
  scanProgress: number;
  scanError: string | null;
  activeRequestId: number;

  detection: DetectionResult | null;
  csvScan: CsvScanResult | null;
  redaction: RedactionResult | null;
  csvRedaction: CsvRedactionResult | null;
  mappingEntries: PseudonymMappingEntry[];
  revealedPlaceholders: Record<string, number>;
  selectedEntityId: string | null;
  selectedRejectedId: string | null;
  sweepCounter: number;

  // Audit & undo history (memory-only)
  auditEntries: AuditEntry[];
  historyPast: HistorySnapshot[];
  historyFuture: HistorySnapshot[];

  // Security & trust telemetry (memory-only)
  cspViolationCount: number;
  toast: ToastMessage | null;

  // Actions
  setView: (view: WorkspaceView) => void;
  enterWorkspace: (view?: WorkspaceView) => void;
  openLanding: () => void;
  setInspectorOpen: (open: boolean) => void;
  setEditorExpanded: (expanded: boolean) => void;
  setEditorMode: (mode: EditorMode) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;

  setInputText: (text: string, recordUndo?: boolean) => void;
  setMode: (mode: RedactionMode) => void;
  toggleVisualFilter: (type: EntityType) => void;
  resetVisualFilters: () => void;

  updatePreferences: (patch: Partial<NullmarkPreferences>) => void;
  selectEntity: (id: string | null) => void;
  selectRejected: (id: string | null) => void;

  triggerScan: () => void;
  loadSampleText: () => void;
  loadPresetText: (preset: 'clinical' | 'resume') => void;
  loadSampleCsv: () => void;
  importFileBuffer: (fileName: string, buffer: ArrayBuffer) => void;

  revealPlaceholder: (placeholder: string) => void;
  hidePlaceholder: (placeholder: string) => void;
  reidentifyText: (text: string) => { output: string; replacedCount: number };
  importVaultEntries: (entries: readonly PseudonymMappingEntry[]) => void;

  undo: () => void;
  redo: () => void;

  logAuditEvent: (input: Omit<AuditEntryInput, 'mode' | 'settingsSnapshot'>) => void;
  clearAuditLog: () => void;
  clearDocument: () => void;
  resetSession: (options?: { clearAudit?: boolean; fileInputEl?: HTMLInputElement | null }) => void;

  incrementCspViolation: () => void;
  showToast: (kind: ToastMessage['kind'], message: string) => void;
  dismissToast: () => void;
}

const initialPrefs = loadPreferences();
applyThemeClass(initialPrefs.theme);

let pseudonymSession = new PseudonymSession();
let auditSeq = 0;
let requestSeq = 0;
let toastSeq = 0;
let auditChainTailPromise: Promise<void> = Promise.resolve();
const revealTimers = new Map<string, ReturnType<typeof setTimeout>>();

function snapshotPreferences(state: NullmarkState): NullmarkPreferences {
  return {
    theme: state.theme,
    defaultMode: state.defaultMode,
    enabledCategories: { ...state.enabledCategories },
    redactUnvalidated: state.redactUnvalidated,
    maxFileSizeMb: state.maxFileSizeMb,
    customLabels: { ...state.customLabels },
  };
}

function makeHistorySnapshot(state: NullmarkState): HistorySnapshot {
  return {
    documentFormat: state.documentFormat,
    inputText: state.inputText,
    rawCsvText: state.rawCsvText,
    mode: state.mode,
    enabledCategories: { ...state.enabledCategories },
    redactUnvalidated: state.redactUnvalidated,
  };
}

function summarizeEntities(
  entities: readonly DetectedEntity[],
  rejected: readonly RejectedCandidate[],
) {
  const byType: Partial<Record<EntityType, number>> = {};
  for (const e of entities) {
    byType[e.type] = (byType[e.type] ?? 0) + 1;
  }
  const rejectedByReason: Partial<Record<RejectionReason, number>> = {};
  for (const r of rejected) {
    rejectedByReason[r.reason] = (rejectedByReason[r.reason] ?? 0) + 1;
  }
  return { byType, rejectedByReason };
}

function enqueueAudit(
  getState: () => NullmarkState,
  setState: (fn: (s: NullmarkState) => Partial<NullmarkState>) => void,
  partial: Omit<AuditEntryInput, 'mode' | 'settingsSnapshot'>,
): void {
  const state = getState();
  const enabledList = ALL_ENTITY_TYPES.filter((t) => state.enabledCategories[t]);
  const fullInput: AuditEntryInput = {
    ...partial,
    mode: state.mode,
    settingsSnapshot: {
      enabledCategories: enabledList,
      redactUnvalidated: state.redactUnvalidated,
    },
  };

  auditChainTailPromise = auditChainTailPromise
    .then(async () => {
      const curr = getState().auditEntries;
      const prevHash = curr.length > 0 ? curr[curr.length - 1]!.entryHash : GENESIS_HASH;
      auditSeq += 1;
      const entry = await createAuditEntry(fullInput, prevHash, auditSeq);
      setState((s) => ({
        auditEntries: [...s.auditEntries, entry],
      }));
    })
    .catch(() => {
      // Ignore crypto errors in constrained environments
    });
}

function recomputeRedactionOutput(state: NullmarkState): {
  redaction: RedactionResult | null;
  csvRedaction: CsvRedactionResult | null;
  mappingEntries: PseudonymMappingEntry[];
} {
  if (state.documentFormat === 'csv' && state.csvScan) {
    const csvRedaction = redactCsvDocument(state.csvScan, {
      mode: state.mode,
      enabledCategories: state.enabledCategories,
      redactUnvalidated: state.redactUnvalidated,
      customLabels: state.customLabels,
      pseudonymSession,
      resetOccurrences: true,
    });
    return {
      redaction: null,
      csvRedaction,
      mappingEntries: pseudonymSession.getEntries(),
    };
  }

  if (state.documentFormat === 'text' && state.detection) {
    const redaction = redactText(state.inputText, state.detection.entities, {
      mode: state.mode,
      enabledCategories: state.enabledCategories,
      redactUnvalidated: state.redactUnvalidated,
      customLabels: state.customLabels,
      pseudonymSession,
      resetOccurrences: true,
    });
    return {
      redaction,
      csvRedaction: null,
      mappingEntries: pseudonymSession.getEntries(),
    };
  }

  return {
    redaction: null,
    csvRedaction: null,
    mappingEntries: pseudonymSession.getEntries(),
  };
}

export const useNullmarkStore = create<NullmarkState>((set, get) => {
  // Wire Web Worker callbacks
  scanWorkerClient.attach({
    onProgress: (requestId, progressPct) => {
      if (requestId !== get().activeRequestId) return;
      set({ scanProgress: progressPct });
    },
    onTextResult: (requestId, detection) => {
      const s = get();
      if (requestId !== s.activeRequestId) return;

      const redaction = redactText(s.inputText, detection.entities, {
        mode: s.mode,
        enabledCategories: s.enabledCategories,
        redactUnvalidated: s.redactUnvalidated,
        customLabels: s.customLabels,
        pseudonymSession,
        resetOccurrences: true,
      });

      set((curr) => ({
        scanStatus: 'done',
        scanProgress: 100,
        scanError: null,
        detection,
        csvScan: null,
        redaction,
        csvRedaction: null,
        mappingEntries: pseudonymSession.getEntries(),
        editorMode: 'review',
        sweepCounter: curr.sweepCounter + 1,
      }));

      const summary = summarizeEntities(detection.entities, detection.rejected);
      enqueueAudit(get, set, {
        action: 'SCAN',
        status: 'ok',
        durationMs: detection.stats.durationMs,
        fileMeta: s.fileMeta ?? undefined,
        counts: {
          totalEntities: detection.entities.length,
          redactionsPerformed: redaction.redactionsPerformed,
          rejectedCount: detection.rejected.length,
          byType: summary.byType,
          rejectedByReason: summary.rejectedByReason,
        },
        note: `Text scan complete (${detection.stats.candidatesExamined} candidates examined)`,
      });

      enqueueAudit(get, set, {
        action: 'REDACTION',
        status: 'ok',
        counts: {
          totalEntities: detection.entities.length,
          redactionsPerformed: redaction.redactionsPerformed,
        },
        note: `Sanitized text prepared using ${s.mode}`,
      });
    },
    onCsvResult: (requestId, csvScan) => {
      const s = get();
      if (requestId !== s.activeRequestId) return;

      const csvRedaction = redactCsvDocument(csvScan, {
        mode: s.mode,
        enabledCategories: s.enabledCategories,
        redactUnvalidated: s.redactUnvalidated,
        customLabels: s.customLabels,
        pseudonymSession,
        resetOccurrences: true,
      });

      const updatedMeta: AuditFileMetadata = {
        extension: s.fileMeta?.extension ?? '.csv',
        sizeBytes: s.fileMeta?.sizeBytes ?? new Blob([s.rawCsvText]).size,
        rows: csvScan.parsed.rowCount,
        cols: csvScan.parsed.colCount,
      };

      set((curr) => ({
        scanStatus: 'done',
        scanProgress: 100,
        scanError: null,
        fileMeta: updatedMeta,
        detection: null,
        csvScan,
        redaction: null,
        csvRedaction,
        mappingEntries: pseudonymSession.getEntries(),
        editorMode: 'review',
        sweepCounter: curr.sweepCounter + 1,
      }));

      const summary = summarizeEntities(csvScan.entities, csvScan.rejected);
      enqueueAudit(get, set, {
        action: 'SCAN',
        status: 'ok',
        durationMs: csvScan.durationMs,
        fileMeta: updatedMeta,
        counts: {
          totalEntities: csvScan.entities.length,
          redactionsPerformed: csvRedaction.redactionsPerformed,
          rejectedCount: csvScan.rejected.length,
          byType: summary.byType,
          rejectedByReason: summary.rejectedByReason,
        },
        note: `CSV scan complete (${csvScan.parsed.rowCount} rows x ${csvScan.parsed.colCount} cols)`,
      });

      enqueueAudit(get, set, {
        action: 'REDACTION',
        status: 'ok',
        fileMeta: updatedMeta,
        counts: {
          totalEntities: csvScan.entities.length,
          redactionsPerformed: csvRedaction.redactionsPerformed,
        },
        note: `Sanitized CSV cells using ${s.mode}`,
      });
    },
    onError: (requestId, message) => {
      const s = get();
      if (requestId !== -1 && requestId !== s.activeRequestId) return;
      set({
        scanStatus: 'error',
        scanProgress: 0,
        scanError: message,
      });
      enqueueAudit(get, set, {
        action: 'SCAN',
        status: 'error',
        note: 'Scan encountered a local parsing error',
      });
    },
  });

  return {
    showLanding: true,
    activeView: 'dashboard',
    inspectorOpen: true,
    editorExpanded: false,
    editorMode: 'edit',

    theme: initialPrefs.theme,
    defaultMode: initialPrefs.defaultMode,
    enabledCategories: { ...initialPrefs.enabledCategories },
    redactUnvalidated: initialPrefs.redactUnvalidated,
    maxFileSizeMb: initialPrefs.maxFileSizeMb,
    customLabels: { ...initialPrefs.customLabels },

    documentFormat: 'text',
    inputText: '',
    rawCsvText: '',
    fileMeta: null,
    mode: initialPrefs.defaultMode,
    categoryFilters: { ...DEFAULT_ENABLED_CATEGORIES },
    scanStatus: 'idle',
    scanProgress: 0,
    scanError: null,
    activeRequestId: 0,

    detection: null,
    csvScan: null,
    redaction: null,
    csvRedaction: null,
    mappingEntries: [],
    revealedPlaceholders: {},
    selectedEntityId: null,
    selectedRejectedId: null,
    sweepCounter: 0,

    auditEntries: [],
    historyPast: [],
    historyFuture: [],
    cspViolationCount: 0,
    toast: null,

    setView: (view) => set({ activeView: view, showLanding: false }),
    enterWorkspace: (view = 'dashboard') => set({ activeView: view, showLanding: false }),
    openLanding: () => set({ showLanding: true }),
    setInspectorOpen: (open) => set({ inspectorOpen: open }),
    setEditorExpanded: (expanded) => set({ editorExpanded: expanded }),
    setEditorMode: (editorMode) => set({ editorMode }),

    setTheme: (theme) => {
      applyThemeClass(theme);
      set((s) => {
        const next = { ...s, theme };
        savePreferences(snapshotPreferences(next));
        return { theme };
      });
    },

    toggleTheme: () => {
      const nextTheme: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
      get().setTheme(nextTheme);
    },

    setInputText: (text, recordUndo = true) => {
      const s = get();
      if (text === s.inputText && s.documentFormat === 'text') return;
      const past = recordUndo
        ? [...s.historyPast.slice(-29), makeHistorySnapshot(s)]
        : s.historyPast;
      set({
        documentFormat: 'text',
        inputText: text,
        rawCsvText: '',
        fileMeta: null,
        historyPast: past,
        historyFuture: [],
        scanError: null,
      });
    },

    setMode: (mode) => {
      const s = get();
      if (s.mode === mode) return;
      const past = [...s.historyPast.slice(-29), makeHistorySnapshot(s)];
      const nextState = { ...s, mode };
      const computed = recomputeRedactionOutput(nextState);
      set({
        mode,
        historyPast: past,
        historyFuture: [],
        ...computed,
        sweepCounter: s.sweepCounter + 1,
      });
      enqueueAudit(get, set, {
        action: 'MODE_CHANGE',
        status: 'ok',
        counts: {
          redactionsPerformed:
            computed.redaction?.redactionsPerformed ??
            computed.csvRedaction?.redactionsPerformed ??
            0,
        },
        note: `Switched redaction mode to ${mode}`,
      });
    },

    toggleVisualFilter: (type) => {
      set((s) => ({
        categoryFilters: {
          ...s.categoryFilters,
          [type]: !s.categoryFilters[type],
        },
      }));
    },

    resetVisualFilters: () => {
      set({ categoryFilters: { ...DEFAULT_ENABLED_CATEGORIES } });
    },

    updatePreferences: (patch) => {
      const s = get();
      const past = [...s.historyPast.slice(-29), makeHistorySnapshot(s)];
      const updated: NullmarkState = {
        ...s,
        ...patch,
        enabledCategories: patch.enabledCategories
          ? { ...patch.enabledCategories }
          : s.enabledCategories,
        customLabels: patch.customLabels ? { ...patch.customLabels } : s.customLabels,
      };
      if (patch.theme) {
        applyThemeClass(patch.theme);
      }
      savePreferences(snapshotPreferences(updated));

      const computed = recomputeRedactionOutput(updated);
      set({
        ...patch,
        historyPast: past,
        historyFuture: [],
        ...computed,
        sweepCounter: s.sweepCounter + 1,
      });

      enqueueAudit(get, set, {
        action: 'SETTINGS_CHANGE',
        status: 'ok',
        counts: {
          redactionsPerformed:
            computed.redaction?.redactionsPerformed ??
            computed.csvRedaction?.redactionsPerformed ??
            0,
        },
        note: 'Updated sanitization settings',
      });
    },

    selectEntity: (id) => set({ selectedEntityId: id, selectedRejectedId: null }),
    selectRejected: (id) => set({ selectedRejectedId: id, selectedEntityId: null }),

    triggerScan: () => {
      const s = get();
      if (s.documentFormat === 'csv') {
        if (!s.rawCsvText.trim()) {
          set({
            scanStatus: 'idle',
            scanProgress: 0,
            detection: null,
            csvScan: null,
            redaction: null,
            csvRedaction: null,
          });
          return;
        }
        requestSeq += 1;
        const requestId = requestSeq;
        set({
          activeRequestId: requestId,
          scanStatus: 'scanning',
          scanProgress: 5,
          scanError: null,
          selectedEntityId: null,
          selectedRejectedId: null,
        });
        scanWorkerClient.post({
          requestId,
          kind: 'csv',
          rawCsv: s.rawCsvText,
        });
        return;
      }

      if (!s.inputText.trim()) {
        set({
          scanStatus: 'idle',
          scanProgress: 0,
          detection: null,
          csvScan: null,
          redaction: null,
          csvRedaction: null,
        });
        return;
      }

      requestSeq += 1;
      const requestId = requestSeq;
      set({
        activeRequestId: requestId,
        scanStatus: 'scanning',
        scanProgress: 5,
        scanError: null,
        selectedEntityId: null,
        selectedRejectedId: null,
      });
      scanWorkerClient.post({
        requestId,
        kind: 'text',
        text: s.inputText,
      });
    },

    loadSampleText: () => {
      const s = get();
      pseudonymSession.clear();
      const past = s.inputText || s.rawCsvText
        ? [...s.historyPast.slice(-29), makeHistorySnapshot(s)]
        : s.historyPast;
      set({
        showLanding: false,
        activeView: 'sanitizer',
        documentFormat: 'text',
        inputText: SAMPLE_TEXT,
        rawCsvText: '',
        fileMeta: null,
        historyPast: past,
        historyFuture: [],
        revealedPlaceholders: {},
      });
      enqueueAudit(get, set, {
        action: 'IMPORT',
        status: 'ok',
        fileMeta: { extension: '.txt', sizeBytes: new Blob([SAMPLE_TEXT]).size },
        note: 'Loaded synthetic sample text fixture',
      });
      get().triggerScan();
    },

    loadPresetText: (preset) => {
      const text = preset === 'clinical' ? SAMPLE_CLINICAL_NOTE : SAMPLE_RESUME;
      const note =
        preset === 'clinical'
          ? 'Loaded clinical intake note preset'
          : 'Loaded candidate resume preset';
      const s = get();
      pseudonymSession.clear();
      const past = s.inputText || s.rawCsvText
        ? [...s.historyPast.slice(-29), makeHistorySnapshot(s)]
        : s.historyPast;
      set({
        showLanding: false,
        activeView: 'sanitizer',
        documentFormat: 'text',
        inputText: text,
        rawCsvText: '',
        fileMeta: null,
        historyPast: past,
        historyFuture: [],
        revealedPlaceholders: {},
      });
      enqueueAudit(get, set, {
        action: 'IMPORT',
        status: 'ok',
        fileMeta: { extension: '.txt', sizeBytes: new Blob([text]).size },
        note,
      });
      get().triggerScan();
    },

    loadSampleCsv: () => {
      const s = get();
      pseudonymSession.clear();
      const past = s.inputText || s.rawCsvText
        ? [...s.historyPast.slice(-29), makeHistorySnapshot(s)]
        : s.historyPast;
      const sizeBytes = new Blob([SAMPLE_CSV]).size;
      set({
        showLanding: false,
        activeView: 'sanitizer',
        documentFormat: 'csv',
        rawCsvText: SAMPLE_CSV,
        inputText: '',
        fileMeta: { extension: '.csv', sizeBytes },
        historyPast: past,
        historyFuture: [],
        revealedPlaceholders: {},
      });
      enqueueAudit(get, set, {
        action: 'IMPORT',
        status: 'ok',
        fileMeta: { extension: '.csv', sizeBytes },
        note: 'Loaded synthetic sample CSV fixture',
      });
      get().triggerScan();
    },

    importFileBuffer: (fileName, buffer) => {
      const s = get();
      try {
        const maxBytes = s.maxFileSizeMb * 1024 * 1024;
        const parsed = parseFileBuffer(fileName, buffer, maxBytes);
        pseudonymSession.clear();
        const past = s.inputText || s.rawCsvText
          ? [...s.historyPast.slice(-29), makeHistorySnapshot(s)]
          : s.historyPast;

        const fileMeta: AuditFileMetadata = {
          extension: parsed.extension,
          sizeBytes: parsed.sizeBytes,
        };

        if (parsed.format === 'csv') {
          set({
            activeView: 'sanitizer',
            documentFormat: 'csv',
            rawCsvText: parsed.content,
            inputText: '',
            fileMeta,
            historyPast: past,
            historyFuture: [],
            revealedPlaceholders: {},
            scanError: null,
          });
        } else {
          set({
            activeView: 'sanitizer',
            documentFormat: 'text',
            inputText: parsed.content,
            rawCsvText: '',
            fileMeta,
            historyPast: past,
            historyFuture: [],
            revealedPlaceholders: {},
            scanError: null,
          });
        }

        enqueueAudit(get, set, {
          action: 'IMPORT',
          status: 'ok',
          fileMeta,
          note: `Imported local ${parsed.extension} file`,
        });
        get().triggerScan();
      } catch (err) {
        const safeMsg =
          err instanceof Error ? err.message : 'Unable to read the selected local file.';
        set({
          scanStatus: 'error',
          scanError: safeMsg,
        });
        get().showToast('error', safeMsg);
        enqueueAudit(get, set, {
          action: 'IMPORT',
          status: 'error',
          note: 'Local file validation rejected input',
        });
      }
    },

    revealPlaceholder: (placeholder) => {
      const existingTimer = revealTimers.get(placeholder);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      const expiresAt = Date.now() + 10000;
      set((s) => ({
        revealedPlaceholders: {
          ...s.revealedPlaceholders,
          [placeholder]: expiresAt,
        },
      }));
      const timer = setTimeout(() => {
        revealTimers.delete(placeholder);
        get().hidePlaceholder(placeholder);
      }, 10000);
      revealTimers.set(placeholder, timer);
    },

    hidePlaceholder: (placeholder) => {
      const existingTimer = revealTimers.get(placeholder);
      if (existingTimer) {
        clearTimeout(existingTimer);
        revealTimers.delete(placeholder);
      }
      set((s) => {
        const next = { ...s.revealedPlaceholders };
        delete next[placeholder];
        return { revealedPlaceholders: next };
      });
    },

    reidentifyText: (text) => {
      const res = pseudonymSession.reidentify(text);
      enqueueAudit(get, set, {
        action: 'REIDENTIFY',
        status: 'ok',
        counts: { redactionsPerformed: res.replacedCount },
        note: `Locally restored ${res.replacedCount} pseudonym placeholder(s)`,
      });
      return res;
    },

    importVaultEntries: (entries) => {
      pseudonymSession.importEntries(entries);
      set({ mappingEntries: pseudonymSession.getEntries() });
      enqueueAudit(get, set, {
        action: 'REIDENTIFY',
        status: 'ok',
        counts: { redactionsPerformed: entries.length },
        note: `Imported ${entries.length} mapping(s) from encrypted .nullmark vault`,
      });
    },

    undo: () => {
      const s = get();
      if (s.historyPast.length === 0) return;
      const prev = s.historyPast[s.historyPast.length - 1]!;
      const restPast = s.historyPast.slice(0, -1);
      const future = [makeHistorySnapshot(s), ...s.historyFuture.slice(0, 29)];
      set({
        documentFormat: prev.documentFormat,
        inputText: prev.inputText,
        rawCsvText: prev.rawCsvText,
        mode: prev.mode,
        enabledCategories: { ...prev.enabledCategories },
        redactUnvalidated: prev.redactUnvalidated,
        historyPast: restPast,
        historyFuture: future,
      });
      get().triggerScan();
    },

    redo: () => {
      const s = get();
      if (s.historyFuture.length === 0) return;
      const next = s.historyFuture[0]!;
      const restFuture = s.historyFuture.slice(1);
      const past = [...s.historyPast.slice(-29), makeHistorySnapshot(s)];
      set({
        documentFormat: next.documentFormat,
        inputText: next.inputText,
        rawCsvText: next.rawCsvText,
        mode: next.mode,
        enabledCategories: { ...next.enabledCategories },
        redactUnvalidated: next.redactUnvalidated,
        historyPast: past,
        historyFuture: restFuture,
      });
      get().triggerScan();
    },

    logAuditEvent: (input) => {
      enqueueAudit(get, set, input as Omit<AuditEntryInput, 'mode' | 'settingsSnapshot'>);
    },

    clearAuditLog: () => {
      auditSeq = 0;
      set({ auditEntries: [] });
      get().showToast('info', 'Local audit trail cleared.');
    },

    clearDocument: () => {
      for (const timer of revealTimers.values()) {
        clearTimeout(timer);
      }
      revealTimers.clear();
      pseudonymSession.clear();
      requestSeq += 1;

      set({
        activeRequestId: requestSeq,
        documentFormat: 'text',
        inputText: '',
        rawCsvText: '',
        fileMeta: null,
        editorMode: 'edit',
        scanStatus: 'idle',
        scanProgress: 0,
        scanError: null,
        detection: null,
        csvScan: null,
        redaction: null,
        csvRedaction: null,
        mappingEntries: [],
        revealedPlaceholders: {},
        selectedEntityId: null,
        selectedRejectedId: null,
      });
      enqueueAudit(get, set, {
        action: 'CLEAR',
        status: 'ok',
        note: 'Cleared active document and pseudonym mappings',
      });
    },

    resetSession: (options) => {
      const clearAudit = options?.clearAudit ?? true;
      for (const timer of revealTimers.values()) {
        clearTimeout(timer);
      }
      revealTimers.clear();
      pseudonymSession.clear();
      pseudonymSession = new PseudonymSession();
      scanWorkerClient.recreate();
      requestSeq += 1;

      if (options?.fileInputEl) {
        options.fileInputEl.value = '';
      }

      if (clearAudit) {
        auditSeq = 0;
      }

      set((s) => ({
        activeRequestId: requestSeq,
        documentFormat: 'text',
        inputText: '',
        rawCsvText: '',
        fileMeta: null,
        editorMode: 'edit',
        scanStatus: 'idle',
        scanProgress: 0,
        scanError: null,
        detection: null,
        csvScan: null,
        redaction: null,
        csvRedaction: null,
        mappingEntries: [],
        revealedPlaceholders: {},
        selectedEntityId: null,
        selectedRejectedId: null,
        historyPast: [],
        historyFuture: [],
        auditEntries: clearAudit ? [] : s.auditEntries,
      }));

      if (!clearAudit) {
        enqueueAudit(get, set, {
          action: 'RESET',
          status: 'ok',
          note: 'Session reset; mappings, history, and worker state cleared',
        });
      }
      get().showToast('success', 'Session reset. Memory state and worker recreated.');
    },

    incrementCspViolation: () => {
      set((s) => ({ cspViolationCount: s.cspViolationCount + 1 }));
    },

    showToast: (kind, message) => {
      toastSeq += 1;
      const id = toastSeq;
      set({ toast: { id, kind, message } });
      setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null });
        }
      }, 3600);
    },

    dismissToast: () => set({ toast: null }),
  };
});

export function getAuditActionLabel(action: AuditAction): string {
  switch (action) {
    case 'IMPORT':
      return 'Import';
    case 'SCAN':
      return 'Scan';
    case 'MODE_CHANGE':
      return 'Mode';
    case 'REDACTION':
      return 'Redaction';
    case 'COPY':
      return 'Copy';
    case 'DOWNLOAD':
      return 'Download';
    case 'CLEAR':
      return 'Clear';
    case 'RESET':
      return 'Reset';
    case 'SETTINGS_CHANGE':
      return 'Settings';
    case 'REIDENTIFY':
      return 'Re-identify';
  }
}
