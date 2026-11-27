import { Suspense, lazy, useCallback, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell } from './components/common/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LandingPage } from './components/landing/LandingPage';
import { useNullmarkStore } from './store/useNullmarkStore';

const DashboardView = lazy(() =>
  import('./components/dashboard/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const SanitizerView = lazy(() =>
  import('./components/editor/SanitizerView').then((m) => ({ default: m.SanitizerView })),
);
const AnalyticsView = lazy(() =>
  import('./components/results/AnalyticsView').then((m) => ({ default: m.AnalyticsView })),
);
const AuditView = lazy(() =>
  import('./components/results/AuditView').then((m) => ({ default: m.AuditView })),
);
const PrivacyView = lazy(() =>
  import('./components/results/PrivacyView').then((m) => ({ default: m.PrivacyView })),
);
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const InspectorRail = lazy(() =>
  import('./components/editor/InspectorRail').then((m) => ({ default: m.InspectorRail })),
);

function ViewFallback() {
  return (
    <div className="h-full min-h-[240px] flex items-center justify-center text-xs font-mono-code text-[var(--nm-fg-muted)]">
      Loading workspace module…
    </div>
  );
}

export function App() {
  const {
    showLanding,
    activeView,
    documentFormat,
    redaction,
    csvRedaction,
    logAuditEvent,
    resetSession,
    incrementCspViolation,
    showToast,
  } = useNullmarkStore(
    useShallow((s) => ({
      showLanding: s.showLanding,
      activeView: s.activeView,
      documentFormat: s.documentFormat,
      redaction: s.redaction,
      csvRedaction: s.csvRedaction,
      logAuditEvent: s.logAuditEvent,
      resetSession: s.resetSession,
      incrementCspViolation: s.incrementCspViolation,
      showToast: s.showToast,
    })),
  );

  useEffect(() => {
    const onCspViolation = () => {
      incrementCspViolation();
    };
    document.addEventListener('securitypolicyviolation', onCspViolation);
    return () => {
      document.removeEventListener('securitypolicyviolation', onCspViolation);
    };
  }, [incrementCspViolation]);

  const handleCopySanitized = useCallback(async () => {
    const output =
      documentFormat === 'csv'
        ? csvRedaction?.outputCsv
        : redaction?.output;
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      logAuditEvent({
        action: 'COPY',
        status: 'ok',
        counts: {
          redactionsPerformed:
            documentFormat === 'csv'
              ? csvRedaction?.redactionsPerformed
              : redaction?.redactionsPerformed,
        },
        note: 'Copied sanitized output to clipboard',
      });
      showToast('success', 'Sanitized output copied to clipboard.');
    } catch {
      showToast('error', 'Clipboard write failed in this browser context.');
    }
  }, [documentFormat, csvRedaction, redaction, logAuditEvent, showToast]);

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'sanitizer':
        return <SanitizerView onCopySanitized={handleCopySanitized} />;
      case 'analytics':
        return <AnalyticsView />;
      case 'audit':
        return <AuditView />;
      case 'privacy':
        return <PrivacyView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  return (
    <ErrorBoundary onReset={() => resetSession({ clearAudit: true })}>
      {showLanding ? (
        <LandingPage />
      ) : (
        <AppShell
          inspector={
            <Suspense fallback={<ViewFallback />}>
              <InspectorRail />
            </Suspense>
          }
          onCopySanitized={handleCopySanitized}
        >
          <div key={activeView} className="h-full min-h-0 nm-view-enter">
            <Suspense fallback={<ViewFallback />}>{renderView()}</Suspense>
          </div>
        </AppShell>
      )}
    </ErrorBoundary>
  );
}
