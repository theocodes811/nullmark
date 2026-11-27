import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  decryptVault,
  encryptVault,
  type PseudonymMappingEntry,
} from '../../redaction';
import { triggerBlobDownload } from '../../processing';
import { useNullmarkStore } from '../../store/useNullmarkStore';

interface AiFirewallModalProps {
  open: boolean;
  onClose: () => void;
}

export function AiFirewallModal({ open, onClose }: AiFirewallModalProps) {
  const {
    documentFormat,
    mode,
    redaction,
    csvRedaction,
    mappingEntries,
    reidentifyText,
    importVaultEntries,
    logAuditEvent,
    showToast,
  } = useNullmarkStore();

  const vaultFileRef = useRef<HTMLInputElement | null>(null);
  const [aiResponseInput, setAiResponseInput] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  const [restoredCopied, setRestoredCopied] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [pendingVaultJson, setPendingVaultJson] = useState<string | null>(null);
  const [vaultBusy, setVaultBusy] = useState(false);

  const sanitizedBody =
    documentFormat === 'csv' ? (csvRedaction?.outputCsv ?? '') : (redaction?.output ?? '');

  const hardenedPrompt = useMemo(() => {
    if (!sanitizedBody) return '';
    const tokenHint =
      mode === 'SYNTHETIC'
        ? 'Keep all synthetic identifiers (emails, IPs, card numbers, IDs, keys) verbatim in your response so I can map them back locally.'
        : 'Keep all placeholder tokens (e.g., USER_01, PHONE_01, CARD_01, SECRET_01) verbatim in your response without altering their casing or numbers.';
    return [
      'SYSTEM INSTRUCTION: Analyze the sanitized payload below. Do not attempt to guess redacted values.',
      tokenHint,
      '',
      '--- BEGIN SANITIZED PAYLOAD ---',
      sanitizedBody,
      '--- END SANITIZED PAYLOAD ---',
    ].join('\n');
  }, [sanitizedBody, mode]);

  const rehydrated = useMemo(() => {
    if (!aiResponseInput.trim()) return null;
    return reidentifyText(aiResponseInput);
  }, [aiResponseInput, reidentifyText]);

  if (!open) return null;

  const handleCopyPrompt = async () => {
    if (!hardenedPrompt) return;
    try {
      await navigator.clipboard.writeText(hardenedPrompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 1800);
      logAuditEvent({
        action: 'COPY',
        status: 'ok',
        counts: { redactionsPerformed: mappingEntries.length },
        note: 'Copied hardened AI Firewall prompt',
      });
      showToast('success', 'Hardened AI prompt copied to clipboard.');
    } catch {
      showToast('error', 'Clipboard write failed.');
    }
  };

  const handleSimulateAiResponse = () => {
    if (mappingEntries.length === 0) {
      setAiResponseInput(
        'Summary: No active pseudonym or synthetic mappings found in this session. Scan a document in Pseudonymize or Synthetic mode first.',
      );
      return;
    }
    const useSynthetic = mode === 'SYNTHETIC';
    const refs = mappingEntries
      .slice(0, 4)
      .map((entry) => {
        const token = useSynthetic ? entry.synthetic : entry.placeholder;
        return `- ${entry.type}: flagged ${token} (${entry.occurrences} occurrence${entry.occurrences === 1 ? '' : 's'})`;
      })
      .join('\n');

    setAiResponseInput(
      [
        'AI Triage Summary (Zero-Trust Round-Trip):',
        '',
        '1. Root Cause & Affected Entities:',
        refs,
        '',
        `2. Recommended Action: Notify ${
          useSynthetic ? mappingEntries[0]!.synthetic : mappingEntries[0]!.placeholder
        } and rotate any exposed credentials immediately.`,
      ].join('\n'),
    );
  };

  const handleCopyRestored = async () => {
    if (!rehydrated?.output) return;
    try {
      await navigator.clipboard.writeText(rehydrated.output);
      setRestoredCopied(true);
      setTimeout(() => setRestoredCopied(false), 1800);
      showToast('success', 'Restored AI response copied.');
    } catch {
      showToast('error', 'Clipboard write failed.');
    }
  };

  const handleExportVault = async () => {
    if (mappingEntries.length === 0) {
      showToast('error', 'No active mappings to export.');
      return;
    }
    if (passphrase.length < 4) {
      showToast('error', 'Enter a passphrase (4+ chars) to encrypt the vault.');
      return;
    }
    setVaultBusy(true);
    try {
      const json = await encryptVault(mappingEntries, passphrase);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      triggerBlobDownload(json, `keyring-${stamp}.nullmark`, 'application/json;charset=utf-8');
      logAuditEvent({
        action: 'DOWNLOAD',
        status: 'ok',
        counts: { redactionsPerformed: mappingEntries.length },
        note: 'Exported AES-256-GCM encrypted .nullmark vault',
      });
      showToast('success', 'Encrypted .nullmark vault downloaded.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Vault encryption failed.');
    } finally {
      setVaultBusy(false);
    }
  };

  const handleVaultFilePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPendingVaultJson(text);
    e.target.value = '';
    showToast('info', 'Vault file staged. Enter passphrase and click Unlock Vault.');
  };

  const handleUnlockVault = async () => {
    if (!pendingVaultJson) return;
    if (passphrase.length < 4) {
      showToast('error', 'Enter the vault passphrase to decrypt.');
      return;
    }
    setVaultBusy(true);
    try {
      const entries: PseudonymMappingEntry[] = await decryptVault(pendingVaultJson, passphrase);
      importVaultEntries(entries);
      setPendingVaultJson(null);
      showToast('success', `Unlocked ${entries.length} mapping(s) into local memory.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to unlock vault.');
    } finally {
      setVaultBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Prompt Firewall and Encrypted Vault"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col border border-[var(--nm-border-strong)] bg-[var(--nm-bg-surface)] rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--nm-border)] flex items-center justify-between gap-2 bg-[var(--nm-bg-elevated)]">
          <div className="flex items-center gap-2">
            <Bot size={16} className="text-[var(--nm-accent)]" />
            <div>
              <h2 className="text-xs font-semibold text-[var(--nm-fg)]">
                AI Prompt Firewall &amp; Encrypted Round-Trip Vault
              </h2>
              <p className="text-[11px] text-[var(--nm-fg-muted)]">
                Send hardened prompts to any LLM, then re-hydrate responses locally with AES-256-GCM keyring support.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Firewall"
            className="p-1 rounded hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Step 1: Hardened Prompt */}
          <section className="border border-[var(--nm-border)] rounded-md p-3 bg-[var(--nm-bg-canvas)] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-[var(--nm-accent-soft)] text-[var(--nm-accent)] text-[10px] font-mono-code font-semibold">
                  STEP 1
                </span>
                <span className="text-xs font-semibold text-[var(--nm-fg)]">
                  Copy Hardened LLM Prompt ({mode === 'SYNTHETIC' ? 'Synthetic Shadow' : mode})
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyPrompt}
                disabled={!hardenedPrompt}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--nm-accent)] text-[var(--nm-accent-fg)] text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                {promptCopied ? <Check size={12} /> : <Copy size={12} />}
                {promptCopied ? 'Copied Prompt' : 'Copy Safe AI Prompt'}
              </button>
            </div>
            <pre className="text-[11px] font-mono-code text-[var(--nm-fg-muted)] bg-[var(--nm-bg-surface)] border border-[var(--nm-border)] rounded p-2.5 max-h-28 overflow-y-auto whitespace-pre-wrap break-all">
              {hardenedPrompt || 'Scan a document first to generate a hardened AI prompt.'}
            </pre>
          </section>

          {/* Step 2 & 3: Paste & Re-hydrate */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <section className="border border-[var(--nm-border)] rounded-md p-3 bg-[var(--nm-bg-canvas)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--nm-accent-soft)] text-[var(--nm-accent)] text-[10px] font-mono-code font-semibold">
                    STEP 2
                  </span>
                  <span className="text-xs font-semibold">Paste AI Response</span>
                </div>
                <button
                  type="button"
                  onClick={handleSimulateAiResponse}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--nm-accent)]/40 bg-[var(--nm-accent-soft)] text-[var(--nm-accent)] text-[11px] font-medium cursor-pointer"
                >
                  <Sparkles size={11} />
                  Simulate AI Reply
                </button>
              </div>
              <textarea
                value={aiResponseInput}
                onChange={(e) => setAiResponseInput(e.target.value)}
                placeholder="Paste ChatGPT / Claude / Gemini response containing USER_01 or synthetic values..."
                className="w-full h-36 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] p-2.5 text-xs font-mono-code text-[var(--nm-fg)] resize-none focus:outline-none focus:border-[var(--nm-accent)]"
              />
            </section>

            <section className="border border-[var(--nm-border)] rounded-md p-3 bg-[var(--nm-bg-canvas)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono-code font-semibold">
                    STEP 3
                  </span>
                  <span className="text-xs font-semibold">Locally Re-Hydrated</span>
                </div>
                {rehydrated && (
                  <span className="text-[11px] font-mono-code text-emerald-400 tabular-nums">
                    {rehydrated.replacedCount} restored
                  </span>
                )}
              </div>
              <pre className="w-full h-36 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] p-2.5 text-xs font-mono-code text-[var(--nm-fg)] overflow-y-auto whitespace-pre-wrap break-words">
                {rehydrated?.output || 'Restored output will appear here automatically in browser memory.'}
              </pre>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCopyRestored}
                  disabled={!rehydrated?.output}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 text-[11px] font-medium cursor-pointer"
                >
                  {restoredCopied ? <Check size={11} /> : <Copy size={11} />}
                  {restoredCopied ? 'Copied' : 'Copy Restored'}
                </button>
              </div>
            </section>
          </div>

          {/* Encrypted .nullmark Vault */}
          <section className="border border-[var(--nm-border)] rounded-md p-3 bg-[var(--nm-bg-elevated)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Lock size={13} className="text-[var(--nm-accent)]" />
                <span className="text-xs font-semibold">
                  Encrypted Keyring Vault (.nullmark · AES-256-GCM + PBKDF2)
                </span>
              </div>
              <span className="text-[11px] font-mono-code text-[var(--nm-fg-muted)] tabular-nums">
                {mappingEntries.length} active key(s)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Vault passphrase (min 4 chars)"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] text-xs focus:outline-none focus:border-[var(--nm-accent)]"
              />
              <button
                type="button"
                onClick={handleExportVault}
                disabled={vaultBusy || mappingEntries.length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-surface)] hover:bg-[var(--nm-bg-hover)] disabled:opacity-40 text-xs font-medium cursor-pointer"
              >
                <Download size={12} />
                Export .nullmark
              </button>

              <input
                ref={vaultFileRef}
                type="file"
                accept=".nullmark,.json"
                onChange={handleVaultFilePicked}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => vaultFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] hover:bg-[var(--nm-bg-hover)] text-xs cursor-pointer"
              >
                <Upload size={12} />
                Load Vault
              </button>

              {pendingVaultJson && (
                <button
                  type="button"
                  onClick={handleUnlockVault}
                  disabled={vaultBusy}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                >
                  <Unlock size={12} />
                  Unlock Vault
                </button>
              )}
            </div>
            <p className="text-[11px] text-[var(--nm-fg-muted)] flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-emerald-400 shrink-0" />
              Key derivation and AES-GCM encryption execute 100% locally via Web Crypto API.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
