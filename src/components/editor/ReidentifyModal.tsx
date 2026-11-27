import { useState } from 'react';
import { Copy, KeyRound, X } from 'lucide-react';
import { useNullmarkStore } from '../../store/useNullmarkStore';

interface ReidentifyModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReidentifyModal({ open, onClose }: ReidentifyModalProps) {
  const { reidentifyText, mappingEntries, showToast } = useNullmarkStore();
  const [input, setInput] = useState('');
  const [restored, setRestored] = useState<{ output: string; replacedCount: number } | null>(
    null,
  );

  if (!open) return null;

  const handleRestore = () => {
    const res = reidentifyText(input);
    setRestored(res);
  };

  const handleCopy = async () => {
    if (!restored) return;
    await navigator.clipboard.writeText(restored.output);
    showToast('success', 'Restored text copied to clipboard.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reidentify-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-2xl border border-[var(--nm-border-strong)] bg-[var(--nm-bg-surface)] rounded-md shadow-xl flex flex-col max-h-[90vh]">
        <div className="px-4 py-3 border-b border-[var(--nm-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound size={15} className="text-[var(--nm-accent)]" />
            <h2 id="reidentify-title" className="text-sm font-semibold text-[var(--nm-fg)]">
              Local Re-identify Tool
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close re-identify dialog"
            className="p-1 rounded hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-auto text-xs">
          <p className="text-[var(--nm-fg-muted)]">
            Paste a response containing Nullmark placeholders (such as{' '}
            <code className="font-mono-code">USER_01</code> or{' '}
            <code className="font-mono-code">CARD_01</code>) to restore original values locally
            using the current in-memory session mapping ({mappingEntries.length} active entries).
          </p>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={5}
            placeholder="Paste text containing USER_01, PHONE_01, IP_01..."
            className="w-full rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] p-2.5 font-mono-code text-xs text-[var(--nm-fg)]"
          />

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleRestore}
              disabled={!input.trim() || mappingEntries.length === 0}
              className="px-3 py-1.5 rounded bg-[var(--nm-accent)] text-[var(--nm-accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
            >
              Restore Placeholders Locally
            </button>
            {restored && (
              <span className="font-mono-code text-[11px] text-[var(--nm-success)]">
                Restored {restored.replacedCount} placeholder(s)
              </span>
            )}
          </div>

          {restored && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--nm-border)]">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--nm-fg)]">Restored Output</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--nm-border)] hover:bg-[var(--nm-bg-hover)] text-[11px] cursor-pointer"
                >
                  <Copy size={12} /> Copy
                </button>
              </div>
              <pre className="p-2.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] font-mono-code text-xs whitespace-pre-wrap break-words">
                {restored.output}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
