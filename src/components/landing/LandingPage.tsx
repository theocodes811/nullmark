import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useNullmarkStore } from '../../store/useNullmarkStore';
import { NullmarkLogo } from '../common/NullmarkLogo';

type PreviewMode = 'PSEUDONYM' | 'PARTIAL' | 'FULL' | 'SYNTHETIC';

const PREVIEW_OUTPUTS: Record<
  PreviewMode,
  { email: string; card: string; pan: string; order: string }
> = {
  PSEUDONYM: {
    email: 'USER_01',
    card: 'CARD_01',
    pan: 'PAN_01',
    order: '4532-7562-7962-4537',
  },
  PARTIAL: {
    email: 'p******@example.com',
    card: 'XXXX-XXXX-XXXX-4536',
    pan: 'AB****234F',
    order: '4532-7562-7962-4537',
  },
  FULL: {
    email: '[REDACTED]',
    card: '[REDACTED]',
    pan: '[REDACTED]',
    order: '4532-7562-7962-4537',
  },
  SYNTHETIC: {
    email: 'alex.mercer@synthetic.local',
    card: '4111-1111-1111-1111',
    pan: 'SYNTH0001A',
    order: '4532-7562-7962-4537',
  },
};

export function LandingPage() {
  const {
    theme,
    toggleTheme,
    enterWorkspace,
    loadSampleText,
    loadSampleCsv,
    loadPresetText,
  } = useNullmarkStore(
    useShallow((s) => ({
      theme: s.theme,
      toggleTheme: s.toggleTheme,
      enterWorkspace: s.enterWorkspace,
      loadSampleText: s.loadSampleText,
      loadSampleCsv: s.loadSampleCsv,
      loadPresetText: s.loadPresetText,
    })),
  );

  const [previewMode, setPreviewMode] = useState<PreviewMode>('PSEUDONYM');
  const [autoCycle, setAutoCycle] = useState(true);
  const preview = PREVIEW_OUTPUTS[previewMode];

  useEffect(() => {
    if (!autoCycle) return;
    const order: PreviewMode[] = ['PSEUDONYM', 'PARTIAL', 'FULL', 'SYNTHETIC'];
    const id = window.setInterval(() => {
      setPreviewMode((curr) => order[(order.indexOf(curr) + 1) % order.length]!);
    }, 2600);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  return (
    <div className="min-h-screen w-full bg-[var(--nm-bg-canvas)] text-[var(--nm-fg)] flex flex-col overflow-x-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-lg focus:bg-[var(--nm-accent)] focus:text-[var(--nm-accent-fg)] focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Top Luxury Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--nm-border)] bg-[var(--nm-bg-surface)]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <NullmarkLogo />

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-xs font-medium text-[var(--nm-fg-muted)]">
            <a href="#capabilities" className="hover:text-[var(--nm-fg)] transition-colors">
              Capabilities
            </a>
            <a href="#presets" className="hover:text-[var(--nm-fg)] transition-colors">
              Use Cases
            </a>
            <a href="#architecture" className="hover:text-[var(--nm-fg)] transition-colors">
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => enterWorkspace('privacy')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--nm-success)]/30 bg-[var(--nm-success-soft)] hover:bg-[var(--nm-success)]/20 text-[11px] font-medium text-[var(--nm-success)] cursor-pointer transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--nm-success)] animate-pulse" aria-hidden="true" />
              <ShieldCheck size={12} aria-hidden="true" />
              <span className="hidden sm:inline">100% LOCAL PROCESSING</span>
              <span className="sm:hidden">LOCAL</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-1.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] cursor-pointer transition-colors"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            <button
              type="button"
              onClick={() => enterWorkspace('dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--nm-accent)] hover:brightness-110 text-[var(--nm-accent-fg)] text-xs font-semibold shadow-sm shadow-[var(--nm-accent-glow)] cursor-pointer transition-all"
            >
              Open Workspace
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-12 nm-fade-up">
          <div className="nm-hero-surface p-6 sm:p-10 lg:p-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--nm-accent)]/30 bg-[var(--nm-accent-soft)] text-[10px] font-mono-code uppercase tracking-[0.16em] text-[var(--nm-accent)]">
                  <Lock size={11} aria-hidden="true" />
                  <span>Zero-Egress Client-Side Sanitization</span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-normal text-[var(--nm-fg)] leading-[1.04]">
                  Your sensitive data. Your browser. Your control.
                </h1>

                <p className="text-sm sm:text-[15px] text-[var(--nm-fg-muted)] max-w-xl leading-relaxed">
                  An editorial-grade privacy instrument that detects, checksum-validates, and
                  sanitizes PII across support tickets, server logs, clinical notes, resumes, and
                  CSV tables—entirely inside your browser with zero network transmission.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={loadSampleText}
                    className="nm-shimmer-btn nm-btn-press inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[var(--nm-accent)] hover:brightness-110 text-[var(--nm-accent-fg)] text-xs font-semibold shadow-md shadow-[var(--nm-accent-glow)] cursor-pointer"
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    LOAD SAMPLE DATA
                  </button>

                  <button
                    type="button"
                    onClick={loadSampleCsv}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-[var(--nm-fg)] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet size={14} aria-hidden="true" />
                    LOAD SAMPLE CSV
                  </button>

                  <button
                    type="button"
                    onClick={() => enterWorkspace('sanitizer')}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-lg text-xs font-medium text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)] cursor-pointer transition-colors"
                  >
                    Paste your own text
                    <ArrowRight size={13} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-[11px] font-mono-code text-[var(--nm-fg-subtle)]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={12} className="text-[var(--nm-success)]" />
                    CSP connect-src &apos;none&apos;
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={12} className="text-[var(--nm-success)]" />
                    Luhn &amp; Verhoeff Validated
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={12} className="text-[var(--nm-success)]" />
                    SHA-256 Audit Chain
                  </span>
                </div>
              </div>

              {/* Interactive Live Redaction Specimen Card */}
              <div className="lg:col-span-5 nm-float-slow">
                <div className="nm-card nm-ring-pulse relative overflow-hidden">
                  <div className="nm-laser-line" aria-hidden="true" />
                  <div className="px-4 py-3 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-code uppercase tracking-[0.12em] text-[var(--nm-fg-muted)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--nm-accent)] animate-ping" aria-hidden="true" />
                      Live Specimen
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Live specimen redaction mode"
                      className="inline-flex rounded-md border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] p-0.5"
                    >
                      {(
                        [
                          { id: 'PSEUDONYM', label: 'Pseudo' },
                          { id: 'PARTIAL', label: 'Partial' },
                          { id: 'FULL', label: 'Full' },
                          { id: 'SYNTHETIC', label: 'Synth' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={previewMode === m.id}
                          onClick={() => {
                            setAutoCycle(false);
                            setPreviewMode(m.id);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                            previewMode === m.id
                              ? 'bg-[var(--nm-accent)] text-[var(--nm-accent-fg)]'
                              : 'text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 space-y-3 font-mono-code text-[11px] leading-relaxed">
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--nm-fg-subtle)]">
                        Detected &amp; Sanitized
                      </div>
                      <div
                        key={previewMode}
                        className="p-3 rounded-lg bg-[var(--nm-bg-canvas)] border border-[var(--nm-border)] space-y-1.5 nm-token-pop"
                      >
                        <div>
                          <span className="text-[var(--nm-fg-muted)]">email: </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--nm-accent-soft)] text-[var(--nm-accent)]">
                            {preview.email}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--nm-fg-muted)]">visa: </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--nm-danger-soft)] text-[var(--nm-danger)]">
                            {preview.card}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--nm-fg-muted)]">pan: </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--nm-warning-soft)] text-[var(--nm-warning)]">
                            {preview.pan}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)]/60 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-[var(--nm-fg-subtle)] block">
                          Luhn-Invalid Order ID (Preserved)
                        </span>
                        <span className="text-[var(--nm-fg-muted)]">{preview.order}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--nm-success-soft)] text-[var(--nm-success)] text-[10px]">
                        SKIPPED
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Architectural Pillars */}
        <section id="capabilities" className="max-w-6xl mx-auto px-4 sm:px-6 py-6 nm-fade-up nm-stagger-1">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="nm-card nm-card-lift p-6 space-y-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--nm-success-soft)] border border-[var(--nm-success)]/25 flex items-center justify-center text-[var(--nm-success)]">
                <Cpu size={17} />
              </div>
              <h2 className="font-display text-2xl text-[var(--nm-fg)]">
                Zero-Egress Web Worker
              </h2>
              <p className="text-xs text-[var(--nm-fg-muted)] leading-relaxed">
                All pattern matching, CSV cell parsing, and redaction execute inside an isolated
                browser Web Worker. Verified offline and locked with{' '}
                <code className="font-mono-code">connect-src &apos;none&apos;</code>.
              </p>
            </div>

            <div className="nm-card nm-card-lift p-6 space-y-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--nm-accent-soft)] border border-[var(--nm-accent)]/25 flex items-center justify-center text-[var(--nm-accent)]">
                <Fingerprint size={17} />
              </div>
              <h2 className="font-display text-2xl text-[var(--nm-fg)]">
                Checksum False-Positive Shield
              </h2>
              <p className="text-xs text-[var(--nm-fg-muted)] leading-relaxed">
                Luhn validation for payment cards, Verhoeff checksums for Aadhaar IDs, and strict
                IPv4/IPv6 bounds prevent false positives on order IDs and version strings.
              </p>
            </div>

            <div className="nm-card nm-card-lift p-6 space-y-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--nm-insight-soft)] border border-[var(--nm-insight)]/25 flex items-center justify-center text-[var(--nm-insight)]">
                <KeyRound size={17} />
              </div>
              <h2 className="font-display text-2xl text-[var(--nm-fg)]">
                Consistent &amp; Reversible
              </h2>
              <p className="text-xs text-[var(--nm-fg-muted)] leading-relaxed">
                Switch instantaneously between Full Mask, Partial Mask, Consistent Pseudonymization
                (<code className="font-mono-code">USER_01</code>), and Synthetic data—plus an
                encrypted <code className="font-mono-code">.nullmark</code> vault.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Use-Case Presets */}
        <section id="presets" className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <div>
              <div className="text-[10px] font-mono-code uppercase tracking-[0.14em] text-[var(--nm-accent)]">
                Instant Evaluation Presets
              </div>
              <h2 className="font-display text-3xl text-[var(--nm-fg)] mt-1">
                Launch with real-world document fixtures
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={loadSampleText}
              className="nm-card p-4 text-left hover:border-[var(--nm-accent)]/50 transition-all cursor-pointer group space-y-2"
            >
              <div className="flex items-center justify-between">
                <FileText size={16} className="text-[var(--nm-accent)]" />
                <ArrowRight size={13} className="text-[var(--nm-fg-subtle)] group-hover:text-[var(--nm-accent)] transition-colors" />
              </div>
              <div className="text-xs font-semibold text-[var(--nm-fg)]">
                Support Ticket &amp; Auth Logs
              </div>
              <p className="text-[11px] text-[var(--nm-fg-muted)]">
                18 PII entities + 6 Luhn/IP false-positive rejections.
              </p>
            </button>

            <button
              type="button"
              onClick={() => loadPresetText('clinical')}
              className="nm-card p-4 text-left hover:border-[var(--nm-accent)]/50 transition-all cursor-pointer group space-y-2"
            >
              <div className="flex items-center justify-between">
                <Stethoscope size={16} className="text-[var(--nm-success)]" />
                <ArrowRight size={13} className="text-[var(--nm-fg-subtle)] group-hover:text-[var(--nm-accent)] transition-colors" />
              </div>
              <div className="text-xs font-semibold text-[var(--nm-fg)]">
                Clinical Intake Note
              </div>
              <p className="text-[11px] text-[var(--nm-fg-muted)]">
                Patient Aadhaar, insurance PAN, co-pay card, and telehealth IP.
              </p>
            </button>

            <button
              type="button"
              onClick={() => loadPresetText('resume')}
              className="nm-card p-4 text-left hover:border-[var(--nm-accent)]/50 transition-all cursor-pointer group space-y-2"
            >
              <div className="flex items-center justify-between">
                <UserCheck size={16} className="text-[var(--nm-insight)]" />
                <ArrowRight size={13} className="text-[var(--nm-fg-subtle)] group-hover:text-[var(--nm-accent)] transition-colors" />
              </div>
              <div className="text-xs font-semibold text-[var(--nm-fg)]">
                Candidate Resume / CV
              </div>
              <p className="text-[11px] text-[var(--nm-fg-muted)]">
                Applicant emails, phone numbers, KYC IDs, and runner IPs.
              </p>
            </button>

            <button
              type="button"
              onClick={loadSampleCsv}
              className="nm-card p-4 text-left hover:border-[var(--nm-accent)]/50 transition-all cursor-pointer group space-y-2"
            >
              <div className="flex items-center justify-between">
                <FileSpreadsheet size={16} className="text-[var(--nm-warning)]" />
                <ArrowRight size={13} className="text-[var(--nm-fg-subtle)] group-hover:text-[var(--nm-accent)] transition-colors" />
              </div>
              <div className="text-xs font-semibold text-[var(--nm-fg)]">
                Employee Records CSV
              </div>
              <p className="text-[11px] text-[var(--nm-fg-muted)]">
                Cell-level RFC-4180 CSV sanitization with 17 rows × 7 cols.
              </p>
            </button>
          </div>
        </section>

        {/* Architecture Footer Strip */}
        <section id="architecture" className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
          <div className="nm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--nm-fg)]">
                Built for verifiable client-side privacy
              </div>
              <div className="text-[11px] text-[var(--nm-fg-muted)]">
                Inspect live browser telemetry, SHA-256 audit hash chains, and compliance posture inside the workspace.
              </div>
            </div>
            <button
              type="button"
              onClick={() => enterWorkspace('dashboard')}
              className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--nm-border-strong)] bg-[var(--nm-bg-elevated)] hover:bg-[var(--nm-bg-hover)] text-xs font-semibold cursor-pointer transition-colors"
            >
              Enter Workspace
              <ArrowRight size={13} />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
