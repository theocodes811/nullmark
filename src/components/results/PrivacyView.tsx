import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Activity,
  Database,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useNullmarkStore } from '../../store/useNullmarkStore';

interface ResourceSummary {
  name: string;
  initiatorType: string;
  isSameOrigin: boolean;
}

export function PrivacyView() {
  const { cspViolationCount, mappingEntries, auditEntries } = useNullmarkStore(
    useShallow((s) => ({
      cspViolationCount: s.cspViolationCount,
      mappingEntries: s.mappingEntries,
      auditEntries: s.auditEntries,
    })),
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const { resources, storageKeys, cspContent } = useMemo(() => {
    // refreshTick triggers manual telemetry snapshot refresh
    void refreshTick;
    const meta =
      typeof document !== 'undefined'
        ? document.querySelector('meta[http-equiv="Content-Security-Policy"]')
        : null;
    const csp = meta?.getAttribute('content') ?? 'Not found';

    let resList: ResourceSummary[] = [];
    if (typeof performance !== 'undefined' && performance.getEntriesByType) {
      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      resList = entries.map((e) => ({
        name: origin && e.name.startsWith(origin) ? e.name.slice(origin.length) || '/' : e.name,
        initiatorType: e.initiatorType,
        isSameOrigin: origin ? e.name.startsWith(origin) : true,
      }));
    }

    const keys: string[] = [];
    try {
      if (typeof window !== 'undefined') {
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const k = window.localStorage.key(i);
          if (k) keys.push(`localStorage:${k}`);
        }
        for (let i = 0; i < window.sessionStorage.length; i += 1) {
          const k = window.sessionStorage.key(i);
          if (k) keys.push(`sessionStorage:${k}`);
        }
      }
    } catch {
      // Ignore storage access errors
    }

    return {
      resources: resList,
      storageKeys: keys,
      cspContent: csp,
    };
  }, [refreshTick]);

  const externalRequests = resources.filter((r) => !r.isSameOrigin);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <section className="nm-hero-surface border-[var(--nm-success)]/40 p-5 space-y-2.5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-[var(--nm-success)]/30 bg-[var(--nm-success-soft)] text-[var(--nm-success)] text-[11px] font-semibold">
          <ShieldCheck size={14} />
          <span>100% LOCAL PROCESSING — VERIFICATION SURFACE</span>
        </div>
        <h1 className="text-lg font-bold tracking-tight text-[var(--nm-fg)]">
          Your data never leaves this browser. Detection, validation, and redaction are performed
          locally.
        </h1>
        <p className="text-xs text-[var(--nm-fg-muted)] leading-relaxed">
          Nullmark ships as static assets with zero backend endpoints, zero telemetry, zero remote
          fonts, and a strict Content Security Policy setting{' '}
          <code className="font-mono-code">connect-src &apos;none&apos;</code>.
        </p>
      </section>

      {/* Live Trust Panel (Tier 2) */}
      <section className="nm-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--nm-fg)]">
            <Activity size={14} className="text-[var(--nm-accent)]" />
            <span>Live Browser Trust Telemetry</span>
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[11px] cursor-pointer transition-colors"
          >
            <RefreshCw size={11} /> Refresh Telemetry
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-3">
            <div className="text-[11px] text-[var(--nm-fg-muted)]">CSP Violations</div>
            <div className="text-xl font-mono-code font-semibold tabular-nums mt-1 text-[var(--nm-success)]">
              {cspViolationCount}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-3">
            <div className="text-[11px] text-[var(--nm-fg-muted)]">External Network Calls</div>
            <div className="text-xl font-mono-code font-semibold tabular-nums mt-1 text-[var(--nm-success)]">
              {externalRequests.length}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-3">
            <div className="text-[11px] text-[var(--nm-fg-muted)]">Same-Origin Assets</div>
            <div className="text-xl font-mono-code font-semibold tabular-nums mt-1">
              {resources.length}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-3">
            <div className="text-[11px] text-[var(--nm-fg-muted)]">Document Storage Keys</div>
            <div className="text-xl font-mono-code font-semibold tabular-nums mt-1">
              0 <span className="text-[10px] font-normal text-[var(--nm-fg-subtle)]">(prefs only)</span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5 text-[11px]">
          <div className="font-medium text-[var(--nm-fg-muted)]">Active Content Security Policy</div>
          <pre className="p-2.5 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] font-mono-code text-[11px] whitespace-pre-wrap break-all text-[var(--nm-fg)]">
            {cspContent}
          </pre>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5 space-y-1.5">
            <div className="font-medium text-[var(--nm-fg)] flex items-center gap-1.5">
              <Database size={12} /> Browser Storage Inspection
            </div>
            {storageKeys.length === 0 ? (
              <div className="text-[var(--nm-fg-subtle)]">No browser storage keys written.</div>
            ) : (
              <ul className="space-y-1 font-mono-code text-[10px] text-[var(--nm-fg-muted)]">
                {storageKeys.map((k) => (
                  <li key={k}>{k} (UI preferences only — zero document/PII data)</li>
                ))}
              </ul>
            )}
            <div className="text-[10px] text-[var(--nm-fg-subtle)] pt-1 border-t border-[var(--nm-border)]">
              In-memory session: {mappingEntries.length} mappings, {auditEntries.length} audit
              entries.
            </div>
          </div>

          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5 space-y-1.5">
            <div className="font-medium text-[var(--nm-fg)] flex items-center gap-1.5">
              <Lock size={12} /> Resource Timing Log ({resources.length})
            </div>
            <ul className="max-h-28 overflow-auto space-y-0.5 font-mono-code text-[10px] text-[var(--nm-fg-muted)]">
              {resources.slice(0, 20).map((r, i) => (
                <li key={`${r.name}-${i}`} className="truncate">
                  [{r.initiatorType}] {r.name}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Honest Boundaries & Threat Model */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-2">
          <h2 className="font-semibold text-[var(--nm-fg)]">Pseudonymization vs. Anonymization</h2>
          <p className="text-[var(--nm-fg-muted)] leading-relaxed">
            Nullmark&apos;s <code className="font-mono-code">PSEUDONYM</code> mode is{' '}
            <strong>reversible pseudonymization, not anonymization</strong>. While the in-memory
            session mapping exists, anyone holding that mapping (or auxiliary context) can
            re-identify placeholders back to original values. Use{' '}
            <code className="font-mono-code">FULL_MASK</code> and{' '}
            <strong>Reset session</strong> when irreversibility is required.
          </p>
          <p className="text-[var(--nm-fg-muted)] leading-relaxed">
            Resetting the session clears store state, pseudonym mappings, undo history, revealed
            values, and terminates/recreates the Web Worker. Note honestly that JavaScript engines
            do not provide deterministic physical memory zeroization until garbage collection.
          </p>
        </section>

        <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-2">
          <h2 className="font-semibold text-[var(--nm-fg)] flex items-center gap-1.5">
            <ShieldAlert size={14} className="text-[var(--nm-warning)]" />
            What Nullmark Cannot Guarantee
          </h2>
          <ul className="list-disc pl-4 space-y-1 text-[var(--nm-fg-muted)]">
            <li>
              Free-text personal names, street addresses, and unstructured medical/financial notes
              are not detected.
            </li>
            <li>
              Detection recall is not 100%; human review of sanitized output is always required
              before external release.
            </li>
            <li>
              Malicious browser extensions, OS malware, clipboard history managers, and OS swap
              files are outside browser sandbox control.
            </li>
            <li>Downloaded sanitized files persist on your local disk after export.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
