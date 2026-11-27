import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { DetectedEntity, EntityType, RejectedCandidate } from '../../engine/entityTypes';
import type { EnabledCategories, RedactionReplacement } from '../../redaction';
import {
  ENTITY_UI_META,
  REJECTION_REASON_LABEL,
  VALIDATION_STATUS_LABEL,
} from '../../utils/entityMetadata';
import { EntityIcon } from '../common/EntityBadge';

interface DiffSplitViewProps {
  sourceText: string;
  sanitizedText: string;
  entities: readonly DetectedEntity[];
  rejected: readonly RejectedCandidate[];
  replacements: readonly RedactionReplacement[];
  visualFilters: EnabledCategories;
  selectedEntityId: string | null;
  selectedRejectedId: string | null;
  onSelectEntity: (id: string) => void;
  onSelectRejected: (id: string) => void;
  sweepCounter: number;
}

interface LineBounds {
  lineNumber: number;
  start: number;
  end: number;
  text: string;
}

function splitLinesWithOffsets(text: string): LineBounds[] {
  const lines: LineBounds[] = [];
  let lineStart = 0;
  let lineNumber = 1;

  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') {
      const lineEnd = i > lineStart && text[i - 1] === '\r' ? i - 1 : i;
      lines.push({
        lineNumber,
        start: lineStart,
        end: lineEnd,
        text: text.slice(lineStart, lineEnd),
      });
      lineStart = i + 1;
      lineNumber += 1;
    }
  }

  lines.push({
    lineNumber,
    start: lineStart,
    end: text.length,
    text: text.slice(lineStart),
  });

  return lines;
}

function buildTooltipSummary(ent: DetectedEntity): string {
  const parts = [
    ENTITY_UI_META[ent.type].label,
    VALIDATION_STATUS_LABEL[ent.status],
    `${ent.confidence} confidence`,
  ];
  if (ent.metadata.network) parts.push(ent.metadata.network);
  if (ent.metadata.ipVersion) {
    parts.push(`${ent.metadata.ipVersion} (${ent.metadata.ipScope})`);
  }
  if (ent.metadata.holderType) parts.push(ent.metadata.holderType);
  return parts.join(' · ');
}

const ROW_WINDOW_THRESHOLD = 180;
const VISIBLE_WINDOW_SIZE = 120;

export function DiffSplitView({
  sourceText,
  sanitizedText,
  entities,
  rejected,
  replacements,
  visualFilters,
  selectedEntityId,
  selectedRejectedId,
  onSelectEntity,
  onSelectRejected,
  sweepCounter,
}: DiffSplitViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [windowStart, setWindowStart] = useState(0);
  const [hoveredTip, setHoveredTip] = useState<{
    id: string;
    label: string;
    detail: string;
  } | null>(null);

  const srcLines = useMemo(() => splitLinesWithOffsets(sourceText), [sourceText]);
  const outLines = useMemo(() => splitLinesWithOffsets(sanitizedText), [sanitizedText]);

  const totalLines = Math.max(srcLines.length, outLines.length);
  const isVirtualized = totalLines > ROW_WINDOW_THRESHOLD;

  const visibleSlice = useMemo(() => {
    if (!isVirtualized) {
      return { startIdx: 0, endIdx: totalLines };
    }
    const clampedStart = Math.max(0, Math.min(windowStart, totalLines - VISIBLE_WINDOW_SIZE));
    return {
      startIdx: clampedStart,
      endIdx: Math.min(totalLines, clampedStart + VISIBLE_WINDOW_SIZE),
    };
  }, [isVirtualized, totalLines, windowStart]);

  // Index entities, rejected candidates, and replacements by line number
  const { srcItemsByLine, outItemsByLine } = useMemo(() => {
    const srcMap = new Map<
      number,
      Array<
        | { kind: 'entity'; item: DetectedEntity }
        | { kind: 'rejected'; item: RejectedCandidate }
      >
    >();
    const outMap = new Map<number, RedactionReplacement[]>();

    const findLineIndex = (lines: readonly LineBounds[], offset: number): number => {
      let lo = 0;
      let hi = lines.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const ln = lines[mid]!;
        if (offset < ln.start) hi = mid - 1;
        else if (offset > ln.end) lo = mid + 1;
        else return mid;
      }
      return Math.max(0, Math.min(lines.length - 1, lo));
    };

    for (const ent of entities) {
      if (!visualFilters[ent.type]) continue;
      const lineIdx = findLineIndex(srcLines, ent.start);
      const arr = srcMap.get(lineIdx) ?? [];
      arr.push({ kind: 'entity', item: ent });
      srcMap.set(lineIdx, arr);
    }

    for (const rej of rejected) {
      if (!visualFilters[rej.type]) continue;
      const lineIdx = findLineIndex(srcLines, rej.start);
      const arr = srcMap.get(lineIdx) ?? [];
      arr.push({ kind: 'rejected', item: rej });
      srcMap.set(lineIdx, arr);
    }

    for (const arr of srcMap.values()) {
      arr.sort((a, b) => a.item.start - b.item.start);
    }

    for (const rep of replacements) {
      const lineIdx = findLineIndex(outLines, rep.outStart);
      const arr = outMap.get(lineIdx) ?? [];
      arr.push(rep);
      outMap.set(lineIdx, arr);
    }

    return { srcItemsByLine: srcMap, outItemsByLine: outMap };
  }, [entities, rejected, replacements, srcLines, outLines, visualFilters]);

  const renderSourceLine = (lineIdx: number, line: LineBounds | undefined): ReactNode => {
    if (!line) return <span className="text-[var(--nm-fg-subtle)]"> </span>;
    const items = srcItemsByLine.get(lineIdx);
    if (!items || items.length === 0) {
      return line.text.length > 0 ? line.text : '\u00A0';
    }

    const parts: ReactNode[] = [];
    let cursor = line.start;

    for (const entry of items) {
      const { start, end } = entry.item;
      if (start < cursor || start >= line.end || end > line.end) {
        continue;
      }
      if (start > cursor) {
        parts.push(sourceText.slice(cursor, start));
      }

      const sliceText = sourceText.slice(start, end);
      if (entry.kind === 'entity') {
        const ent = entry.item;
        const meta = ENTITY_UI_META[ent.type as EntityType];
        const selected = selectedEntityId === ent.id;
        const tipText = buildTooltipSummary(ent);
        const isUnvalidated = ent.status === 'PATTERN_MATCH';

        parts.push(
          <button
            key={ent.id}
            type="button"
            onClick={() => onSelectEntity(ent.id)}
            onMouseEnter={() =>
              setHoveredTip({ id: ent.id, label: meta.shortTag, detail: tipText })
            }
            onMouseLeave={() => setHoveredTip((curr) => (curr?.id === ent.id ? null : curr))}
            onFocus={() => {
              onSelectEntity(ent.id);
              setHoveredTip({ id: ent.id, label: meta.shortTag, detail: tipText });
            }}
            onBlur={() => setHoveredTip((curr) => (curr?.id === ent.id ? null : curr))}
            title={tipText}
            aria-label={`${meta.label} (${VALIDATION_STATUS_LABEL[ent.status]}): ${sliceText}`}
            className="inline-flex items-baseline gap-1 px-1 rounded-sm font-mono-code text-left cursor-pointer align-baseline transition-colors"
            style={{
              backgroundColor: meta.bgTint,
              borderBottom: `2px ${isUnvalidated ? 'dotted' : meta.underlineStyle} ${meta.borderColor}`,
              outline: selected ? `2px solid ${meta.colorHex}` : undefined,
            }}
          >
            <span
              className="inline-flex items-center gap-0.5 text-[9px] font-sans font-semibold uppercase select-none"
              style={{ color: meta.colorHex }}
            >
              <EntityIcon type={ent.type} size={9} />
              {meta.shortTag}
              {isUnvalidated ? '?' : ''}
            </span>
            <span className="text-[var(--nm-fg)]">{sliceText}</span>
          </button>,
        );
      } else {
        const rej = entry.item;
        const selected = selectedRejectedId === rej.id;
        const tipText = `Rejected (${rej.reason}): ${REJECTION_REASON_LABEL[rej.reason]} — Not redacted`;

        parts.push(
          <button
            key={rej.id}
            type="button"
            onClick={() => onSelectRejected(rej.id)}
            onMouseEnter={() =>
              setHoveredTip({ id: rej.id, label: 'REJECTED', detail: tipText })
            }
            onMouseLeave={() => setHoveredTip((curr) => (curr?.id === rej.id ? null : curr))}
            onFocus={() => {
              onSelectRejected(rej.id);
              setHoveredTip({ id: rej.id, label: 'REJECTED', detail: tipText });
            }}
            onBlur={() => setHoveredTip((curr) => (curr?.id === rej.id ? null : curr))}
            title={tipText}
            aria-label={`Rejected ${rej.type} candidate (${rej.reason})`}
            className="inline-flex items-baseline gap-1 px-1 rounded-sm font-mono-code text-left cursor-pointer align-baseline"
            style={{
              backgroundColor: 'var(--nm-rejected-bg)',
              borderBottom: '1.5px dashed var(--nm-rejected-border)',
              outline: selected ? '2px solid var(--nm-rejected-border)' : undefined,
            }}
          >
            <span className="text-[9px] font-sans font-semibold uppercase text-[var(--nm-fg-subtle)] select-none">
              SKIP
            </span>
            <span className="text-[var(--nm-fg-muted)] line-through decoration-[var(--nm-rejected-border)]/70">
              {sliceText}
            </span>
          </button>,
        );
      }

      cursor = end;
    }

    if (cursor < line.end) {
      parts.push(sourceText.slice(cursor, line.end));
    }

    return parts.length > 0 ? parts : '\u00A0';
  };

  const renderOutputLine = (lineIdx: number, line: LineBounds | undefined): ReactNode => {
    if (!line) return '\u00A0';
    const reps = outItemsByLine.get(lineIdx);
    if (!reps || reps.length === 0) {
      return line.text.length > 0 ? line.text : '\u00A0';
    }

    const parts: ReactNode[] = [];
    let cursor = line.start;

    reps.forEach((rep, idx) => {
      if (rep.outStart < cursor || rep.outStart >= line.end || rep.outEnd > line.end) {
        return;
      }
      if (rep.outStart > cursor) {
        parts.push(sanitizedText.slice(cursor, rep.outStart));
      }

      const meta = ENTITY_UI_META[rep.type];
      const staggerDelayMs = Math.min(idx * 25, 160);

      parts.push(
        <span
          key={`${rep.entityId}_${sweepCounter}`}
          className="nm-redacted-token nm-sweep-active font-mono-code font-medium"
          style={{
            backgroundColor: meta.bgTint,
            color: meta.colorHex,
            borderBottom: `1.5px solid ${meta.borderColor}`,
            animationDelay: `${staggerDelayMs}ms`,
          }}
        >
          {sanitizedText.slice(rep.outStart, rep.outEnd)}
        </span>,
      );

      cursor = rep.outEnd;
    });

    if (cursor < line.end) {
      parts.push(sanitizedText.slice(cursor, line.end));
    }

    return parts.length > 0 ? parts : '\u00A0';
  };

  const rowIndices = useMemo(() => {
    const arr: number[] = [];
    for (let i = visibleSlice.startIdx; i < visibleSlice.endIdx; i += 1) {
      arr.push(i);
    }
    return arr;
  }, [visibleSlice]);

  return (
    <div className="flex flex-col border border-[var(--nm-border)] rounded-md bg-[var(--nm-bg-surface)] overflow-hidden min-h-0 flex-1">
      {/* Split pane header */}
      <div className="grid grid-cols-1 md:grid-cols-2 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] text-[11px] font-medium text-[var(--nm-fg-muted)]">
        <div className="px-3 py-2 flex items-center justify-between border-b md:border-b-0 md:border-r border-[var(--nm-border)]">
          <span>Original (Annotated)</span>
          <span className="font-mono-code tabular-nums text-[var(--nm-fg-subtle)]">
            {totalLines} {totalLines === 1 ? 'line' : 'lines'}
          </span>
        </div>
        <div className="px-3 py-2 flex items-center justify-between">
          <span>Sanitized Output</span>
          <span className="font-mono-code tabular-nums text-[var(--nm-accent)]">
            {replacements.length} replaced
          </span>
        </div>
      </div>

      {/* Live focus/hover tooltip banner */}
      {hoveredTip && (
        <div
          role="tooltip"
          className="px-3 py-1.5 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] text-[11px] flex items-center gap-2"
        >
          <span className="font-mono-code font-semibold text-[var(--nm-accent)]">
            [{hoveredTip.label}]
          </span>
          <span className="text-[var(--nm-fg)]">{hoveredTip.detail}</span>
        </div>
      )}

      {/* Virtualization window bar for large inputs */}
      {isVirtualized && (
        <div className="px-3 py-1.5 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[var(--nm-fg-muted)] tabular-nums">
            Showing lines {visibleSlice.startIdx + 1}–{visibleSlice.endIdx} of {totalLines}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={visibleSlice.startIdx === 0}
              onClick={() => setWindowStart(Math.max(0, visibleSlice.startIdx - VISIBLE_WINDOW_SIZE))}
              className="px-2 py-0.5 rounded border border-[var(--nm-border)] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={visibleSlice.endIdx >= totalLines}
              onClick={() =>
                setWindowStart(
                  Math.min(totalLines - VISIBLE_WINDOW_SIZE, visibleSlice.startIdx + VISIBLE_WINDOW_SIZE),
                )
              }
              className="px-2 py-0.5 rounded border border-[var(--nm-border)] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Synchronized line-aligned diff body */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto font-mono-code text-[12px] leading-6"
      >
        {rowIndices.map((idx) => {
          const sLine = srcLines[idx];
          const oLine = outLines[idx];
          return (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-2 border-b border-[var(--nm-border)]/50 hover:bg-[var(--nm-bg-hover)]/40"
            >
              {/* Original line */}
              <div className="flex min-w-0 md:border-r border-[var(--nm-border)]">
                <span
                  aria-hidden="true"
                  className="w-10 shrink-0 select-none text-right pr-2.5 text-[11px] text-[var(--nm-fg-subtle)] tabular-nums border-r border-[var(--nm-border)]/50 bg-[var(--nm-bg-elevated)]/40"
                >
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0 px-2.5 py-0.5 whitespace-pre-wrap break-words">
                  {renderSourceLine(idx, sLine)}
                </div>
              </div>

              {/* Sanitized line */}
              <div className="flex min-w-0 bg-[var(--nm-bg-canvas)]/35 md:bg-transparent">
                <span
                  aria-hidden="true"
                  className="w-10 shrink-0 select-none text-right pr-2.5 text-[11px] text-[var(--nm-fg-subtle)] tabular-nums border-r border-[var(--nm-border)]/50 bg-[var(--nm-bg-elevated)]/40"
                >
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0 px-2.5 py-0.5 whitespace-pre-wrap break-words">
                  {renderOutputLine(idx, oLine)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
