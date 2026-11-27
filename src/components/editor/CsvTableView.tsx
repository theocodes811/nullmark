import { useMemo, useState } from 'react';
import { csvCellKey, type CsvRedactionResult, type CsvScanResult } from '../../processing';
import type { EnabledCategories } from '../../redaction';
import { ENTITY_UI_META } from '../../utils/entityMetadata';

interface CsvTableViewProps {
  csvScan: CsvScanResult;
  csvRedaction: CsvRedactionResult;
  visualFilters: EnabledCategories;
  onSelectEntity: (id: string) => void;
}

const PAGE_SIZE = 100;

export function CsvTableView({
  csvScan,
  csvRedaction,
  visualFilters,
  onSelectEntity,
}: CsvTableViewProps) {
  const [tableMode, setTableMode] = useState<'sanitized' | 'original' | 'compare'>('compare');
  const [page, setPage] = useState(0);

  const { parsed, columnStats, cellScans } = csvScan;
  const maxColEntities = useMemo(
    () => Math.max(1, ...columnStats.map((c) => c.entityCount)),
    [columnStats],
  );

  const totalRows = parsed.rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const startRow = safePage * PAGE_SIZE;
  const endRow = Math.min(totalRows, startRow + PAGE_SIZE);

  const visibleRowIndices = useMemo(() => {
    const arr: number[] = [];
    for (let r = startRow; r < endRow; r += 1) {
      arr.push(r);
    }
    return arr;
  }, [startRow, endRow]);

  return (
    <div className="flex flex-col border border-[var(--nm-border)] rounded-md bg-[var(--nm-bg-surface)] overflow-hidden flex-1 min-h-0">
      {/* Header toolbar */}
      <div className="px-3 py-2 border-b border-[var(--nm-border)] bg-[var(--nm-bg-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[11px] text-[var(--nm-fg-muted)] font-mono-code tabular-nums">
          <span>
            {parsed.rowCount} rows × {parsed.colCount} cols
          </span>
          <span>·</span>
          <span>Delimiter: {parsed.delimiter === '\t' ? 'TAB' : `"${parsed.delimiter}"`}</span>
          <span>·</span>
          <span className="text-[var(--nm-accent)]">
            {csvRedaction.redactionsPerformed} cells/tokens sanitized
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="CSV table view mode"
            className="inline-flex rounded border border-[var(--nm-border)] bg-[var(--nm-bg-canvas)] p-0.5 text-[11px]"
          >
            {(
              [
                { id: 'compare', label: 'Before / After' },
                { id: 'sanitized', label: 'Sanitized' },
                { id: 'original', label: 'Original' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTableMode(opt.id)}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  tableMode === opt.id
                    ? 'bg-[var(--nm-accent)] text-[var(--nm-accent-fg)] font-medium'
                    : 'text-[var(--nm-fg-muted)] hover:text-[var(--nm-fg)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1 text-[11px] tabular-nums">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-2 py-0.5 rounded border border-[var(--nm-border)] disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <span className="text-[var(--nm-fg-muted)]">
                {safePage + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="px-2 py-0.5 rounded border border-[var(--nm-border)] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table with column PII heatmap header */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-[12px] font-mono-code">
          <thead className="sticky top-0 z-10 bg-[var(--nm-bg-elevated)] border-b border-[var(--nm-border-strong)]">
            <tr>
              <th className="px-2 py-2 text-[10px] text-[var(--nm-fg-subtle)] font-normal border-r border-[var(--nm-border)] w-12 text-right">
                #
              </th>
              {columnStats.map((colStat) => {
                const heatPct = Math.round((colStat.entityCount / maxColEntities) * 100);
                return (
                  <th
                    key={colStat.col}
                    className="px-2.5 py-2 border-r border-[var(--nm-border)] align-top min-w-[140px]"
                  >
                    <div className="flex items-center justify-between gap-1.5 font-sans text-[11px] font-semibold text-[var(--nm-fg)]">
                      <span className="truncate">{colStat.headerName}</span>
                      <span className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--nm-bg-canvas)] border border-[var(--nm-border)] tabular-nums">
                        {colStat.entityCount}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <div className="flex-1 h-1 rounded bg-[var(--nm-border)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--nm-accent)]"
                          style={{ width: `${colStat.entityCount > 0 ? Math.max(8, heatPct) : 0}%` }}
                        />
                      </div>
                      {colStat.hint && (
                        <span className="font-sans text-[9px] uppercase text-[var(--nm-fg-subtle)]">
                          {ENTITY_UI_META[colStat.hint].shortTag} hint
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {visibleRowIndices.map((r) => {
              const origRow = parsed.rows[r] ?? [];
              const sanRow = csvRedaction.sanitizedRows[r] ?? [];
              const isHeaderRow = r === 0;

              return (
                <tr
                  key={r}
                  className={`border-b border-[var(--nm-border)]/60 ${
                    isHeaderRow ? 'bg-[var(--nm-bg-elevated)]/40 font-semibold' : 'hover:bg-[var(--nm-bg-hover)]/35'
                  }`}
                >
                  <td className="px-2 py-1.5 text-[10px] text-[var(--nm-fg-subtle)] text-right border-r border-[var(--nm-border)] tabular-nums align-top">
                    {r + 1}
                  </td>
                  {columnStats.map((colStat) => {
                    const c = colStat.col;
                    const origVal = origRow[c] ?? '';
                    const sanVal = sanRow[c] ?? '';
                    const key = csvCellKey(r, c);
                    const cellScan = cellScans.get(key);
                    const visibleEntities =
                      cellScan?.entities.filter((e) => visualFilters[e.type]) ?? [];
                    const firstEnt = visibleEntities[0];
                    const changed = origVal !== sanVal;
                    const meta = firstEnt ? ENTITY_UI_META[firstEnt.type] : null;

                    return (
                      <td
                        key={c}
                        onClick={() => firstEnt && onSelectEntity(firstEnt.id)}
                        className={`px-2.5 py-1.5 border-r border-[var(--nm-border)]/60 align-top whitespace-pre-wrap break-words max-w-[320px] ${
                          firstEnt ? 'cursor-pointer' : ''
                        }`}
                        style={
                          changed && meta
                            ? {
                                backgroundColor: meta.bgTint,
                              }
                            : undefined
                        }
                      >
                        {tableMode === 'original' ? (
                          <span>{origVal}</span>
                        ) : tableMode === 'sanitized' ? (
                          <span className={changed ? 'font-medium text-[var(--nm-fg)]' : ''}>
                            {sanVal}
                          </span>
                        ) : changed ? (
                          <div className="space-y-1">
                            <div className="text-[11px] text-[var(--nm-fg-muted)] line-through">
                              {origVal}
                            </div>
                            <div className="text-[12px] font-medium text-[var(--nm-fg)]">
                              {sanVal}
                            </div>
                          </div>
                        ) : (
                          <span>{origVal}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
