import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AlertTriangle, BarChart3, ShieldAlert, Sparkles } from 'lucide-react';
import { ALL_ENTITY_TYPES, type RejectionReason } from '../../engine/entityTypes';
import { useNullmarkStore } from '../../store/useNullmarkStore';
import { computeAnalyticsSummary, selectActiveScanData } from '../../utils/analyticsSelectors';
import { evaluateComplianceRisk } from '../../utils/complianceRisk';
import {
  ENTITY_UI_META,
  REJECTION_REASON_LABEL,
} from '../../utils/entityMetadata';
import { EntityIcon } from '../common/EntityBadge';

export function AnalyticsView() {
  const {
    documentFormat,
    inputText,
    detection,
    csvScan,
    enabledCategories,
    redactUnvalidated,
    loadSampleText,
  } = useNullmarkStore(
    useShallow((s) => ({
      documentFormat: s.documentFormat,
      inputText: s.inputText,
      detection: s.detection,
      csvScan: s.csvScan,
      enabledCategories: s.enabledCategories,
      redactUnvalidated: s.redactUnvalidated,
      loadSampleText: s.loadSampleText,
    })),
  );

  const compliance = useMemo(() => {
    const { entities } = selectActiveScanData(documentFormat, detection, csvScan);
    return evaluateComplianceRisk(
      entities,
      documentFormat === 'text' ? inputText : undefined,
    );
  }, [documentFormat, csvScan, detection, inputText]);

  const summary = useMemo(() => {
    const { entities, rejected } = selectActiveScanData(documentFormat, detection, csvScan);
    const candidatesExamined =
      documentFormat === 'csv'
        ? csvScan?.candidatesExamined
        : detection?.stats.candidatesExamined;
    return computeAnalyticsSummary(
      entities,
      rejected,
      enabledCategories,
      redactUnvalidated,
      candidatesExamined,
    );
  }, [documentFormat, csvScan, detection, enabledCategories, redactUnvalidated]);

  // SVG Donut slices (always call hook unconditionally before early empty return)
  const donutRadius = 44;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    const active = summary.byType.filter((r) => r.total > 0);
    return active.reduce<{
      offset: number;
      items: Array<{
        type: (typeof active)[number]['type'];
        total: number;
        dashArray: string;
        dashOffset: number;
        color: string;
      }>;
    }>(
      (acc, r) => {
        const fraction = summary.totalEntities > 0 ? r.total / summary.totalEntities : 0;
        const dashLength = fraction * donutCircumference;
        acc.items.push({
          type: r.type,
          total: r.total,
          dashArray: `${dashLength} ${donutCircumference - dashLength}`,
          dashOffset: -acc.offset,
          color: ENTITY_UI_META[r.type].colorHex,
        });
        acc.offset += dashLength;
        return acc;
      },
      { offset: 0, items: [] },
    ).items;
  }, [summary.byType, summary.totalEntities, donutCircumference]);

  if (!detection && !csvScan) {
    return (
      <div className="max-w-4xl mx-auto border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-8 text-center space-y-3">
        <BarChart3 size={28} className="mx-auto text-[var(--nm-fg-muted)]" />
        <h2 className="text-sm font-semibold text-[var(--nm-fg)]">No scan telemetry yet</h2>
        <p className="text-xs text-[var(--nm-fg-muted)] max-w-md mx-auto">
          Analytics are computed live from your current local scan result. Paste text, import a
          file, or load sample data to inspect distribution and validation funnels.
        </p>
        <button
          type="button"
          onClick={loadSampleText}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--nm-accent)] text-[var(--nm-accent-fg)] text-xs font-medium cursor-pointer"
        >
          <Sparkles size={13} /> LOAD SAMPLE DATA
        </button>
      </div>
    );
  }

  const maxCategoryCount = Math.max(1, ...summary.byType.map((r) => r.total));

  const rejectedEntries = Object.entries(summary.rejectedByReason) as [
    RejectionReason,
    number,
  ][];

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold text-[var(--nm-fg)]">Scan Analytics</h1>
          <p className="text-xs text-[var(--nm-fg-muted)]">
            Derived directly from verified local scan outputs. All category counts reconcile to{' '}
            {summary.totalEntities} total entities.
          </p>
        </div>
        <span className="text-[11px] font-mono-code px-2 py-1 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] tabular-nums">
          {summary.categoriesDetected} / {ALL_ENTITY_TYPES.length} categories active
        </span>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Total Entities</div>
          <div className="text-2xl font-semibold font-mono-code tabular-nums mt-1">
            {summary.totalEntities}
          </div>
        </div>
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Unique Canonical</div>
          <div className="text-2xl font-semibold font-mono-code tabular-nums mt-1">
            {summary.uniqueEntities}
          </div>
        </div>
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Redactions Performed</div>
          <div className="text-2xl font-semibold font-mono-code tabular-nums mt-1 text-[var(--nm-accent)]">
            {summary.redactionsPerformed}
          </div>
        </div>
        <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-3.5">
          <div className="text-[11px] text-[var(--nm-fg-muted)]">Blast Radius Score</div>
          <div className="text-2xl font-semibold font-mono-code tabular-nums mt-1 text-[var(--nm-warning)]">
            {compliance.blastRadiusScore}/100{' '}
            <span className="text-xs font-medium align-middle">({compliance.severity})</span>
          </div>
        </div>
      </div>

      {/* Compliance & Quasi-Identifier Linkage Engine */}
      <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={15} className="text-[var(--nm-warning)]" />
            <h2 className="text-xs font-semibold text-[var(--nm-fg)]">
              Regulatory Exposure &amp; Quasi-Identifier Linkage
            </h2>
          </div>
          <span className="text-[11px] text-[var(--nm-fg-muted)]">
            {compliance.aiSafetyVerdict}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {compliance.frameworks.map((fw) => (
            <div
              key={fw.id}
              className={`rounded border p-2.5 space-y-1 ${
                fw.triggered
                  ? 'border-[var(--nm-warning)]/40 bg-[var(--nm-warning)]/5'
                  : 'border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] opacity-70'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--nm-fg)]">{fw.name}</span>
                <span
                  className={`text-[10px] font-mono-code px-1.5 py-0.5 rounded ${
                    fw.triggered
                      ? 'bg-[var(--nm-warning)]/15 text-[var(--nm-warning)]'
                      : 'bg-[var(--nm-bg-elevated)] text-[var(--nm-fg-muted)]'
                  }`}
                >
                  {fw.triggered ? `${fw.entityCount} IN SCOPE` : 'CLEAR'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--nm-fg-muted)] leading-snug">{fw.summary}</p>
            </div>
          ))}
        </div>

        {compliance.linkageHotspots.length > 0 && (
          <div className="rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] p-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--nm-fg)]">
              <AlertTriangle size={12} className="text-[var(--nm-warning)]" />
              Identity Linkage Hotspots (Multi-PII Co-occurrence)
            </div>
            <div className="flex flex-wrap gap-2">
              {compliance.linkageHotspots.map((spot) => (
                <span
                  key={spot.locationLabel}
                  className="text-[11px] font-mono-code px-2 py-0.5 rounded border border-[var(--nm-border-strong)] bg-[var(--nm-bg-surface)]"
                >
                  {spot.locationLabel}: {spot.distinctTypes.join(' + ')} ({spot.entityCount})
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Category Distribution (Horizontal bars + SVG Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-3">
          <h2 className="text-xs font-semibold text-[var(--nm-fg)]">Per-Category Breakdown</h2>
          <div className="space-y-2.5">
            {summary.byType.map((row) => {
              const meta = ENTITY_UI_META[row.type];
              const pct = Math.round((row.total / maxCategoryCount) * 100);
              return (
                <div key={row.type} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span style={{ color: meta.colorHex }}>
                        <EntityIcon type={row.type} size={13} />
                      </span>
                      {meta.label}
                    </span>
                    <span className="font-mono-code text-[11px] text-[var(--nm-fg-muted)] tabular-nums">
                      {row.total} total · {row.unique} unique · {row.redacted} redacted
                    </span>
                  </div>
                  <div className="h-2 w-full rounded bg-[var(--nm-bg-elevated)] border border-[var(--nm-border)] overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${row.total > 0 ? Math.max(4, pct) : 0}%`,
                        backgroundColor: meta.colorHex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Hand-built SVG Donut */}
        <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 flex flex-col justify-between gap-3">
          <h2 className="text-xs font-semibold text-[var(--nm-fg)]">Entity Share (SVG)</h2>
          <div className="flex items-center justify-center py-2">
            <svg width="132" height="132" viewBox="0 0 120 120" aria-label="Entity distribution chart">
              <circle
                cx="60"
                cy="60"
                r={donutRadius}
                fill="none"
                stroke="var(--nm-border)"
                strokeWidth="16"
              />
              <g transform="rotate(-90 60 60)">
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.type}
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </g>
              <text
                x="60"
                y="58"
                textAnchor="middle"
                className="fill-[var(--nm-fg)] text-base font-semibold font-mono-code"
              >
                {summary.totalEntities}
              </text>
              <text
                x="60"
                y="73"
                textAnchor="middle"
                className="fill-[var(--nm-fg-muted)] text-[9px]"
              >
                ENTITIES
              </text>
            </svg>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {summary.byType.map((r) => (
              <div key={r.type} className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 truncate text-[var(--nm-fg-muted)]">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: ENTITY_UI_META[r.type].colorHex }}
                  />
                  {ENTITY_UI_META[r.type].shortTag}
                </span>
                <span className="font-mono-code tabular-nums">{r.total}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Validation Funnel */}
      <section className="border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md p-4 space-y-3">
        <h2 className="text-xs font-semibold text-[var(--nm-fg)]">Validation Funnel</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5">
            <div className="text-[10px] text-[var(--nm-fg-muted)]">Examined</div>
            <div className="text-lg font-mono-code font-semibold tabular-nums mt-0.5">
              {summary.candidatesExamined}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5">
            <div className="text-[10px] text-[var(--nm-success)]">Checksum Valid</div>
            <div className="text-lg font-mono-code font-semibold tabular-nums mt-0.5">
              {summary.checksumValidCount}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5">
            <div className="text-[10px] text-[var(--nm-accent)]">Structure Valid</div>
            <div className="text-lg font-mono-code font-semibold tabular-nums mt-0.5">
              {summary.structureValidCount}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5">
            <div className="text-[10px] text-[var(--nm-warning)]">Pattern Only</div>
            <div className="text-lg font-mono-code font-semibold tabular-nums mt-0.5">
              {summary.unvalidatedCount}
            </div>
          </div>
          <div className="border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] rounded p-2.5">
            <div className="text-[10px] text-[var(--nm-fg-muted)]">Rejected</div>
            <div className="text-lg font-mono-code font-semibold tabular-nums mt-0.5">
              {summary.rejectedCount}
            </div>
          </div>
        </div>

        {rejectedEntries.length > 0 && (
          <div className="pt-2 border-t border-[var(--nm-border)]">
            <div className="text-[11px] font-medium text-[var(--nm-fg-muted)] mb-1.5">
              Rejected Candidates by Reason Code
            </div>
            <div className="flex flex-wrap gap-2">
              {rejectedEntries.map(([reason, count]) => (
                <div
                  key={reason}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] text-[11px]"
                >
                  <span className="font-mono-code text-[var(--nm-warning)]">{reason}</span>
                  <span className="text-[var(--nm-fg-muted)]">
                    ({REJECTION_REASON_LABEL[reason]})
                  </span>
                  <span className="font-mono-code font-semibold tabular-nums">×{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
