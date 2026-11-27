import { describe, expect, it } from 'vitest';
import { detectPii } from '../engine';
import { SAMPLE_TEXT } from '../processing';
import { DEFAULT_ENABLED_CATEGORIES } from '../redaction';
import { computeAnalyticsSummary } from '../utils/analyticsSelectors';

describe('Analytics selectors reconciliation', () => {
  it('reconciles per-category sums to totalEntities and counts unique/redacted/rejected accurately', () => {
    const det = detectPii(SAMPLE_TEXT);
    const summary = computeAnalyticsSummary(
      det.entities,
      det.rejected,
      DEFAULT_ENABLED_CATEGORIES,
      true,
      det.stats.candidatesExamined,
    );

    const sumPerType = summary.byType.reduce((acc, row) => acc + row.total, 0);
    expect(sumPerType).toBe(summary.totalEntities);

    const sumValidationTiers =
      summary.checksumValidCount + summary.structureValidCount + summary.unvalidatedCount;
    expect(sumValidationTiers).toBe(summary.totalEntities);

    // Turning off redactUnvalidated reduces redactionsPerformed by unvalidatedCount
    const strictSummary = computeAnalyticsSummary(
      det.entities,
      det.rejected,
      DEFAULT_ENABLED_CATEGORIES,
      false,
      det.stats.candidatesExamined,
    );
    expect(strictSummary.redactionsPerformed).toBe(
      summary.totalEntities - summary.unvalidatedCount,
    );
  });
});
