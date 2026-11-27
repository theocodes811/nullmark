import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  BarChart3,
  Command,
  FileSearch,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import {
  useNullmarkStore,
  type WorkspaceView,
} from '../../store/useNullmarkStore';
import { NullmarkLogo } from './NullmarkLogo';

const CommandPalette = lazy(() =>
  import('./CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'sanitizer', label: 'Sanitizer', icon: FileSearch },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'audit', label: 'Audit Trail', icon: History },
  { id: 'privacy', label: 'Privacy & Security', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface AppShellProps {
  children: ReactNode;
  inspector: ReactNode;
  onCopySanitized: () => void;
}

export function AppShell({ children, inspector, onCopySanitized }: AppShellProps) {
  const {
    activeView,
    setView,
    inspectorOpen,
    setInspectorOpen,
    theme,
    toggleTheme,
    documentFormat,
    inputText,
    rawCsvText,
    csvScan,
    scanStatus,
    scanProgress,
    historyPast,
    historyFuture,
    undo,
    redo,
    triggerScan,
    resetSession,
    selectEntity,
    selectRejected,
    toast,
    dismissToast,
  } = useNullmarkStore(
    useShallow((s) => ({
      activeView: s.activeView,
      setView: s.setView,
      inspectorOpen: s.inspectorOpen,
      setInspectorOpen: s.setInspectorOpen,
      theme: s.theme,
      toggleTheme: s.toggleTheme,
      documentFormat: s.documentFormat,
      inputText: s.inputText,
      rawCsvText: s.rawCsvText,
      csvScan: s.csvScan,
      scanStatus: s.scanStatus,
      scanProgress: s.scanProgress,
      historyPast: s.historyPast,
      historyFuture: s.historyFuture,
      undo: s.undo,
      redo: s.redo,
      triggerScan: s.triggerScan,
      resetSession: s.resetSession,
      selectEntity: s.selectEntity,
      selectRejected: s.selectRejected,
      toast: s.toast,
      dismissToast: s.dismissToast,
    })),
  );

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Global keyboard shortcuts (Ctrl/Cmd+K palette, Ctrl/Cmd+Enter scan, Ctrl/Cmd+Shift+C copy, Esc clear)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        triggerScan();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        onCopySanitized();
        return;
      }
      if (e.key === 'Escape') {
        selectEntity(null);
        selectRejected(null);
        setMobileNavOpen(false);
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerScan, onCopySanitized, selectEntity, selectRejected]);

  const docStatusLabel =
    documentFormat === 'csv'
      ? csvScan
        ? `CSV · ${csvScan.parsed.rowCount}×${csvScan.parsed.colCount}`
        : rawCsvText
          ? 'CSV · staged'
          : 'CSV · empty'
      : inputText.length > 0
        ? `TXT · ${inputText.length.toLocaleString()} chars`
        : 'TXT · empty';

  const activeNavTitle = NAV_ITEMS.find((n) => n.id === activeView)?.label ?? 'Nullmark';

  return (
    <div className="h-screen w-full flex flex-col bg-[var(--nm-bg-canvas)] text-[var(--nm-fg)] overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-lg focus:bg-[var(--nm-accent)] focus:text-[var(--nm-accent-fg)] focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Slim Command Bar */}
      <header className="h-12 shrink-0 border-b border-[var(--nm-border)] bg-[var(--nm-bg-surface)]/90 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-lg hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] cursor-pointer transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <div className="md:hidden">
            <NullmarkLogo compact />
          </div>
          <span className="text-[13px] font-semibold tracking-tight text-[var(--nm-fg)] truncate">
            {activeNavTitle}
          </span>
          <span className="hidden sm:inline-block text-[var(--nm-border-strong)]">/</span>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--nm-bg-elevated)] border border-[var(--nm-border)] text-[11px] font-mono-code text-[var(--nm-fg-muted)] tabular-nums truncate">
            {docStatusLabel}
          </span>
          {scanStatus === 'scanning' && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--nm-accent-soft)] border border-[var(--nm-accent)]/30 text-[var(--nm-accent)] text-[11px] font-mono-code tabular-nums"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--nm-accent)] animate-pulse" />
              Scanning {scanProgress}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title="Open Command Palette (Ctrl/Cmd+K)"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[11px] font-mono-code text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] cursor-pointer transition-colors"
          >
            <Command size={11} aria-hidden="true" />
            <span>K</span>
          </button>

          <button
            type="button"
            onClick={() => setView('privacy')}
            title="Your data never leaves this browser. Detection, validation, and redaction are performed locally."
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--nm-success)]/30 bg-[var(--nm-success-soft)] hover:bg-[var(--nm-success)]/20 text-[11px] font-medium text-[var(--nm-success)] cursor-pointer transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--nm-success)] animate-pulse" aria-hidden="true" />
            <ShieldCheck size={13} aria-hidden="true" />
            <span className="hidden sm:inline tracking-wide">100% LOCAL PROCESSING</span>
            <span className="sm:hidden">LOCAL</span>
          </button>

          <div className="hidden sm:flex items-center border border-[var(--nm-border)] rounded-lg bg-[var(--nm-bg-elevated)] overflow-hidden">
            <button
              type="button"
              onClick={undo}
              disabled={historyPast.length === 0}
              title="Undo input/setting change"
              aria-label="Undo"
              className="p-1.5 text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={historyFuture.length === 0}
              title="Redo input/setting change"
              aria-label="Redo"
              className="p-1.5 text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-35 border-l border-[var(--nm-border)] cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Redo2 size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Theme: ${theme}`}
            className="p-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] cursor-pointer transition-colors"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            type="button"
            onClick={() => resetSession({ clearAudit: true })}
            title="Clear document, mappings, audit log, and recreate worker"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-danger-soft)] hover:border-[var(--nm-danger)]/50 text-[11px] font-medium text-[var(--nm-fg-muted)] hover:text-[var(--nm-danger)] cursor-pointer transition-colors"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span className="hidden sm:inline">Reset session</span>
          </button>

          <button
            type="button"
            onClick={() => setInspectorOpen(!inspectorOpen)}
            aria-label={inspectorOpen ? 'Collapse inspector panel' : 'Expand inspector panel'}
            title={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
            className="hidden lg:inline-flex p-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] cursor-pointer transition-colors"
          >
            {inspectorOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          </button>
        </div>
      </header>

      {/* Main 3-region frame */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Persistent Navigation Rail (desktop) */}
        <aside
          aria-label="Primary navigation"
          className="hidden md:flex w-56 shrink-0 flex-col justify-between border-r border-[var(--nm-border)] bg-[var(--nm-bg-surface)] py-4 px-3"
        >
          <div className="space-y-5">
            <div className="px-1.5">
              <NullmarkLogo />
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-[var(--nm-accent-soft)] text-[var(--nm-accent)] border border-[var(--nm-accent)]/30 shadow-sm'
                        : 'text-[var(--nm-fg-muted)] hover:bg-[var(--nm-bg-hover)] hover:text-[var(--nm-fg)] border border-transparent'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-[var(--nm-accent)]"
                      />
                    )}
                    <Icon size={15} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="rounded-xl border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)]/70 p-3 text-[11px] text-[var(--nm-fg-subtle)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-code font-medium text-[var(--nm-fg-muted)]">Zero network I/O</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--nm-success)]" aria-hidden="true" />
            </div>
            <div className="space-y-1 pt-1 border-t border-[var(--nm-border)]">
              <div className="flex items-center justify-between">
                <span>Scan</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--nm-bg-surface)] border border-[var(--nm-border)] font-mono-code text-[10px]">
                  Ctrl+Enter
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Copy</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--nm-bg-surface)] border border-[var(--nm-border)] font-mono-code text-[10px]">
                  Ctrl+Shift+C
                </kbd>
              </div>
            </div>
          </div>
        </aside>

        {/* Mobile drawer navigation (< 768px) */}
        {mobileNavOpen && (
          <div className="md:hidden fixed inset-0 z-40 flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-50 w-60 bg-[var(--nm-bg-surface)] border-r border-[var(--nm-border)] p-3 flex flex-col justify-between">
              <div className="space-y-4">
                <NullmarkLogo />
                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setView(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-xs font-medium cursor-pointer ${
                          active
                            ? 'bg-[var(--nm-accent-soft)] text-[var(--nm-accent)]'
                            : 'text-[var(--nm-fg-muted)] hover:bg-[var(--nm-bg-hover)]'
                        }`}
                      >
                        <Icon size={15} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <div className="text-[11px] text-[var(--nm-fg-subtle)]">Nullmark v1.0</div>
            </aside>
          </div>
        )}

        {/* Primary Document / Feature Workspace */}
        <main id="main-content" className="flex-1 min-w-0 min-h-0 overflow-auto p-3 sm:p-4 pb-16 md:pb-4">
          {children}
        </main>

        {/* Collapsible Contextual Inspector (desktop lg+) */}
        {inspectorOpen && (
          <aside
            aria-label="Contextual inspector"
            className="hidden lg:flex w-80 shrink-0 flex-col border-l border-[var(--nm-border)] bg-[var(--nm-bg-surface)] min-h-0 overflow-auto"
          >
            {inspector}
          </aside>
        )}
      </div>

      {/* Mobile bottom quick navigation (< 768px) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-12 border-t border-[var(--nm-border)] bg-[var(--nm-bg-surface)] flex items-center justify-around px-1"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center px-2 py-1 rounded text-[10px] cursor-pointer ${
                active ? 'text-[var(--nm-accent)]' : 'text-[var(--nm-fg-muted)]'
              }`}
            >
              <Icon size={15} />
              <span className="truncate max-w-[58px] mt-0.5">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-14 md:bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded border text-xs shadow-lg ${
            toast.kind === 'error'
              ? 'bg-[var(--nm-bg-elevated)] border-[var(--nm-danger)] text-[var(--nm-danger)]'
              : toast.kind === 'success'
                ? 'bg-[var(--nm-bg-elevated)] border-[var(--nm-success)] text-[var(--nm-success)]'
                : 'bg-[var(--nm-bg-elevated)] border-[var(--nm-border-strong)] text-[var(--nm-fg)]'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      )}
      {/* Command Palette (Cmd/Ctrl+K) */}
      <Suspense fallback={null}>
        {commandOpen && (
          <CommandPalette
            onClose={() => setCommandOpen(false)}
            onCopySanitized={onCopySanitized}
          />
        )}
      </Suspense>
    </div>
  );
}
