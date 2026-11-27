import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Copy,
  FileSearch,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Moon,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  UserCheck,
} from 'lucide-react';
import type { RedactionMode } from '../../redaction';
import { useNullmarkStore } from '../../store/useNullmarkStore';

interface CommandItem {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette({
  onClose,
  onCopySanitized,
}: {
  onClose: () => void;
  onCopySanitized: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const {
    theme,
    toggleTheme,
    setView,
    setMode,
    loadSampleText,
    loadSampleCsv,
    loadPresetText,
    triggerScan,
    resetSession,
  } = useNullmarkStore();

  useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(id);
  }, []);

  const items = useMemo<CommandItem[]>(() => {
    const switchMode = (m: RedactionMode, label: string): CommandItem => ({
      id: `mode-${m}`,
      label: `Mode: ${label}`,
      group: 'Redaction Mode',
      icon: ShieldCheck,
      run: () => {
        setMode(m);
        onClose();
      },
    });

    return [
      {
        id: 'load-sample-text',
        label: 'Load Support Ticket & Server Log Sample',
        group: 'Presets',
        icon: Sparkles,
        run: () => {
          loadSampleText();
          onClose();
        },
      },
      {
        id: 'load-clinical',
        label: 'Load Clinical Intake Note Preset',
        group: 'Presets',
        icon: Stethoscope,
        run: () => {
          loadPresetText('clinical');
          onClose();
        },
      },
      {
        id: 'load-resume',
        label: 'Load Candidate Resume / CV Preset',
        group: 'Presets',
        icon: UserCheck,
        run: () => {
          loadPresetText('resume');
          onClose();
        },
      },
      {
        id: 'load-sample-csv',
        label: 'Load Employee Records CSV Sample',
        group: 'Presets',
        icon: FileSpreadsheet,
        run: () => {
          loadSampleCsv();
          onClose();
        },
      },
      switchMode('PSEUDONYM', 'Consistent Pseudonymization (USER_01)'),
      switchMode('PARTIAL_MASK', 'Partial Context Masking'),
      switchMode('FULL_MASK', 'Full Block Redaction ([REDACTED])'),
      switchMode('SYNTHETIC', 'Synthetic Data Replacement'),
      {
        id: 'nav-dashboard',
        label: 'Go to Dashboard',
        group: 'Navigation',
        icon: LayoutDashboard,
        run: () => {
          setView('dashboard');
          onClose();
        },
      },
      {
        id: 'nav-sanitizer',
        label: 'Go to Sanitizer Split Diff',
        group: 'Navigation',
        icon: FileSearch,
        run: () => {
          setView('sanitizer');
          onClose();
        },
      },
      {
        id: 'nav-analytics',
        label: 'Go to Scan Analytics',
        group: 'Navigation',
        icon: BarChart3,
        run: () => {
          setView('analytics');
          onClose();
        },
      },
      {
        id: 'nav-audit',
        label: 'Go to SHA-256 Audit Trail',
        group: 'Navigation',
        icon: History,
        run: () => {
          setView('audit');
          onClose();
        },
      },
      {
        id: 'nav-privacy',
        label: 'Go to Privacy & Security Telemetry',
        group: 'Navigation',
        icon: ShieldCheck,
        run: () => {
          setView('privacy');
          onClose();
        },
      },
      {
        id: 'nav-settings',
        label: 'Go to Settings',
        group: 'Navigation',
        icon: Settings,
        run: () => {
          setView('settings');
          onClose();
        },
      },
      {
        id: 'act-scan',
        label: 'Run Local Web Worker Scan',
        group: 'Actions',
        shortcut: 'Ctrl+Enter',
        icon: Sparkles,
        run: () => {
          triggerScan();
          onClose();
        },
      },
      {
        id: 'act-copy',
        label: 'Copy Sanitized Output to Clipboard',
        group: 'Actions',
        shortcut: 'Ctrl+Shift+C',
        icon: Copy,
        run: () => {
          onCopySanitized();
          onClose();
        },
      },
      {
        id: 'act-theme',
        label: `Switch to ${theme === 'dark' ? 'Light Alabaster' : 'Dark Obsidian'} Theme`,
        group: 'Actions',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'act-reset',
        label: 'Reset Session & Clear Memory',
        group: 'Actions',
        icon: RotateCcw,
        run: () => {
          resetSession({ clearAudit: true });
          onClose();
        },
      },
    ];
  }, [
    theme,
    toggleTheme,
    setView,
    setMode,
    loadSampleText,
    loadSampleCsv,
    loadPresetText,
    triggerScan,
    resetSession,
    onCopySanitized,
    onClose,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-lg nm-card overflow-hidden nm-view-enter"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter' && filtered[activeIndex]) {
            e.preventDefault();
            filtered[activeIndex]!.run();
          }
        }}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)]">
          <Search size={15} className="text-[var(--nm-accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Type a command, preset, or view..."
            aria-label="Search commands"
            className="flex-1 bg-transparent text-xs text-[var(--nm-fg)] placeholder:text-[var(--nm-fg-subtle)] focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--nm-bg-surface)] border border-[var(--nm-border)] font-mono-code text-[10px] text-[var(--nm-fg-subtle)]">
            ESC
          </kbd>
        </div>

        <div
          role="listbox"
          aria-label="Available commands"
          className="max-h-80 overflow-y-auto p-1.5 space-y-0.5"
        >
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--nm-fg-muted)]">
              No matching commands.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.run}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[var(--nm-accent-soft)] text-[var(--nm-accent)]'
                      : 'text-[var(--nm-fg-muted)] hover:bg-[var(--nm-bg-hover)] hover:text-[var(--nm-fg)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon size={14} className="shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded bg-[var(--nm-bg-canvas)] border border-[var(--nm-border)] font-mono-code text-[10px]">
                        {item.shortcut}
                      </kbd>
                    )}
                    <span className="text-[10px] font-mono-code uppercase tracking-wider opacity-60">
                      {item.group}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
