import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { RotateCcw, Trash2 } from 'lucide-react';
import { ALL_ENTITY_TYPES, type EntityType } from '../../engine/entityTypes';
import type { RedactionMode } from '../../redaction';
import { useNullmarkStore } from '../../store/useNullmarkStore';
import { ENTITY_UI_META } from '../../utils/entityMetadata';

export function SettingsView() {
  const {
    theme,
    defaultMode,
    enabledCategories,
    redactUnvalidated,
    maxFileSizeMb,
    customLabels,
    updatePreferences,
    resetSession,
    clearAuditLog,
  } = useNullmarkStore(
    useShallow((s) => ({
      theme: s.theme,
      defaultMode: s.defaultMode,
      enabledCategories: s.enabledCategories,
      redactUnvalidated: s.redactUnvalidated,
      maxFileSizeMb: s.maxFileSizeMb,
      customLabels: s.customLabels,
      updatePreferences: s.updatePreferences,
      resetSession: s.resetSession,
      clearAuditLog: s.clearAuditLog,
    })),
  );

  const [confirmReset, setConfirmReset] = useState(false);

  const toggleCategory = (type: EntityType) => {
    updatePreferences({
      enabledCategories: {
        ...enabledCategories,
        [type]: !enabledCategories[type],
      },
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div>
        <h1 className="text-base font-semibold text-[var(--nm-fg)]">Settings</h1>
        <p className="text-[var(--nm-fg-muted)]">
          Changes apply immediately to sanitized output. Only non-sensitive UI preferences are
          stored in <code className="font-mono-code">localStorage</code>.
        </p>
      </div>

      {/* Category Toggles & Custom Labels */}
      <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-3">
        <div>
          <h2 className="font-semibold text-[var(--nm-fg)]">
            Enabled Redaction Categories &amp; Custom Full-Mask Labels
          </h2>
          <p className="text-[11px] text-[var(--nm-fg-muted)] mt-0.5">
            Controls which detected categories are redacted (unlike toolbar filters, which are
            visual only). Leave custom label empty for <code className="font-mono-code">[REDACTED]</code>.
          </p>
        </div>

        <div className="divide-y divide-[var(--nm-border)] border border-[var(--nm-border)] rounded">
          {ALL_ENTITY_TYPES.map((type) => {
            const meta = ENTITY_UI_META[type];
            const enabled = enabledCategories[type];
            return (
              <div
                key={type}
                className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--nm-bg-elevated)]/40"
              >
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleCategory(type)}
                    className="accent-[var(--nm-accent)] w-4 h-4"
                  />
                  <span className="font-medium text-[var(--nm-fg)]">{meta.label}</span>
                  <span className="font-mono-code text-[10px] text-[var(--nm-fg-subtle)]">
                    {type}
                  </span>
                </label>

                <input
                  type="text"
                  value={customLabels[type] ?? ''}
                  onChange={(e) =>
                    updatePreferences({
                      customLabels: {
                        ...customLabels,
                        [type]: e.target.value,
                      },
                    })
                  }
                  placeholder="[REDACTED]"
                  aria-label={`Custom full mask label for ${meta.label}`}
                  className="sm:w-52 px-2 py-1 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] font-mono-code text-[11px]"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Validation & Runtime Controls */}
      <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-3">
        <h2 className="font-semibold text-[var(--nm-fg)]">Validation, File Limits &amp; Appearance</h2>

        <label className="flex items-start justify-between gap-3 p-2.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)]/40 cursor-pointer">
          <div>
            <div className="font-medium text-[var(--nm-fg)]">
              Redact unvalidated pattern matches (<code className="font-mono-code">redactUnvalidated</code>)
            </div>
            <div className="text-[11px] text-[var(--nm-fg-muted)] mt-0.5">
              When enabled (default), grouped 4-4-4 Aadhaar candidates that fail Verhoeff and
              format-only PANs are still redacted. Luhn-failed credit cards are always rejected.
            </div>
          </div>
          <input
            type="checkbox"
            checked={redactUnvalidated}
            onChange={(e) => updatePreferences({ redactUnvalidated: e.target.checked })}
            className="accent-[var(--nm-accent)] w-4 h-4 mt-0.5 shrink-0"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="default-mode-select" className="block font-medium text-[var(--nm-fg)]">
              Default Redaction Mode
            </label>
            <select
              id="default-mode-select"
              value={defaultMode}
              onChange={(e) =>
                updatePreferences({ defaultMode: e.target.value as RedactionMode })
              }
              className="w-full px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)]"
            >
              <option value="PSEUDONYM">Pseudonymize (PSEUDONYM)</option>
              <option value="SYNTHETIC">Synthetic Shadow (SYNTHETIC)</option>
              <option value="PARTIAL_MASK">Partial Mask (PARTIAL_MASK)</option>
              <option value="FULL_MASK">Full Mask (FULL_MASK)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="max-size-input" className="block font-medium text-[var(--nm-fg)]">
              Max File Size (MB)
            </label>
            <input
              id="max-size-input"
              type="number"
              min={1}
              max={50}
              value={maxFileSizeMb}
              onChange={(e) => {
                const v = Math.max(1, Math.min(50, Number(e.target.value) || 10));
                updatePreferences({ maxFileSizeMb: v });
              }}
              className="w-full px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] font-mono-code tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="theme-select" className="block font-medium text-[var(--nm-fg)]">
              Theme
            </label>
            <select
              id="theme-select"
              value={theme}
              onChange={(e) =>
                updatePreferences({ theme: e.target.value as 'dark' | 'light' })
              }
              className="w-full px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)]"
            >
              <option value="dark">Dark (Default)</option>
              <option value="light">Light</option>
            </select>
          </div>
        </div>
      </section>

      {/* Destructive Session Controls */}
      <section className="border border-[var(--nm-danger)]/40 bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-3">
        <h2 className="font-semibold text-[var(--nm-danger)]">Session &amp; Memory Reset</h2>
        <p className="text-[11px] text-[var(--nm-fg-muted)]">
          Resetting clears active text/CSV data, pseudonym mappings, undo history, revealed
          values, and terminates/recreates the scan Web Worker.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--nm-danger)] text-[var(--nm-danger)] hover:bg-[var(--nm-danger-soft)] font-medium cursor-pointer"
            >
              <RotateCcw size={13} /> Reset Entire Session
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetSession({ clearAudit: true });
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded bg-[var(--nm-danger)] text-white font-medium cursor-pointer"
              >
                Confirm Reset (Clear All)
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded border border-[var(--nm-border)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={clearAuditLog}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--nm-border)] hover:bg-[var(--nm-bg-hover)] cursor-pointer"
          >
            <Trash2 size={13} /> Clear Audit Log Only
          </button>
        </div>
      </section>
    </div>
  );
}
