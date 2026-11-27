import { useCallback, useEffect } from 'react';
import { AppShell } from './components/common/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { DashboardView } from './components/dashboard/DashboardView';
import { InspectorRail } from './components/editor/InspectorRail';
import { SanitizerView } from './components/editor/SanitizerView';
import { AnalyticsView } from './components/results/AnalyticsView';
import { AuditView } from './components/results/AuditView';
import { LandingPage } from './components/landing/LandingPage';
import { PrivacyView } from './components/results/PrivacyView';
import { SettingsView } from './components/settings/SettingsView';
import { useNullmarkStore } from './store/useNullmarkStore';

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
  } = useNullmarkStore();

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
          inspector={<InspectorRail />}
          onCopySanitized={handleCopySanitized}
        >
          <div key={activeView} className="h-full min-h-0 nm-view-enter">
            {renderView()}
          </div>
        </AppShell>
      )}
    </ErrorBoundary>
  );
}
