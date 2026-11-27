import {
  ALL_ENTITY_TYPES,
  type DetectedEntity,
  type EntityType,
  type RejectedCandidate,
  type RejectionReason,
} from '../engine/entityTypes';
import {
  shouldRedactEntity,
  type EnabledCategories,
} from '../redaction/redactionEngine';

export interface CategoryAnalyticsRow {
  type: EntityType;
  total: number;
  unique: number;
  redacted: number;
  checksumValid: number;
  structureValid: number;
  patternMatch: number;
}

export interface AnalyticsSummary {
  totalEntities: number;
  uniqueEntities: number;
  redactionsPerformed: number;
  validatedCount: number;
  checksumValidCount: number;
  structureValidCount: number;
  unvalidatedCount: number;
  rejectedCount: number;
  candidatesExamined: number;
  categoriesDetected: number;
  byType: CategoryAnalyticsRow[];
  rejectedByReason: Partial<Record<RejectionReason, number>>;
}

/**
 * Single authoritative selector computing all analytics metrics directly from real scan results.
 * Guarantees invariant: sum(byType[t].total) === totalEntities.
 */
export function computeAnalyticsSummary(
  entities: readonly DetectedEntity[],
  rejected: readonly RejectedCandidate[],
  enabledCategories: EnabledCategories,
  redactUnvalidated: boolean,
  candidatesExaminedOverride?: number,
): AnalyticsSummary {
  const uniqueAll = new Set<string>();
  const uniquePerType = new Map<EntityType, Set<string>>();
  const rowsMap = new Map<EntityType, CategoryAnalyticsRow>();

  for (const type of ALL_ENTITY_TYPES) {
    uniquePerType.set(type, new Set());
    rowsMap.set(type, {
      type,
      total: 0,
      unique: 0,
      redacted: 0,
      checksumValid: 0,
      structureValid: 0,
      patternMatch: 0,
    });
  }

  let redactionsPerformed = 0;
  let checksumValidCount = 0;
  let structureValidCount = 0;
  let unvalidatedCount = 0;

  for (const ent of entities) {
    const row = rowsMap.get(ent.type)!;
    row.total += 1;

    uniqueAll.add(`${ent.type}::${ent.canonical}`);
    uniquePerType.get(ent.type)!.add(ent.canonical);

    if (ent.status === 'CHECKSUM_VALID') {
      row.checksumValid += 1;
      checksumValidCount += 1;
    } else if (ent.status === 'STRUCTURE_VALID') {
      row.structureValid += 1;
      structureValidCount += 1;
    } else {
      row.patternMatch += 1;
      unvalidatedCount += 1;
    }

    if (shouldRedactEntity(ent, enabledCategories, redactUnvalidated)) {
      row.redacted += 1;
      redactionsPerformed += 1;
    }
  }

  const byType: CategoryAnalyticsRow[] = ALL_ENTITY_TYPES.map((type) => {
    const row = rowsMap.get(type)!;
    row.unique = uniquePerType.get(type)!.size;
    return row;
  });

  const rejectedByReason: Partial<Record<RejectionReason, number>> = {};
  for (const rej of rejected) {
    rejectedByReason[rej.reason] = (rejectedByReason[rej.reason] ?? 0) + 1;
  }

  const categoriesDetected = byType.filter((r) => r.total > 0).length;
  const totalEntities = entities.length;
  const validatedCount = checksumValidCount + structureValidCount;
  const rejectedCount = rejected.length;
  const candidatesExamined = Math.max(
    candidatesExaminedOverride ?? totalEntities + rejectedCount,
    totalEntities + rejectedCount,
  );

  return {
    totalEntities,
    uniqueEntities: uniqueAll.size,
    redactionsPerformed,
    validatedCount,
    checksumValidCount,
    structureValidCount,
    unvalidatedCount,
    rejectedCount,
    candidatesExamined,
    categoriesDetected,
    byType,
    rejectedByReason,
  };
}

/**
 * Extracts active entities and rejected candidates uniformly for text or CSV scans.
 */
export function selectActiveScanData(
  documentFormat: 'text' | 'csv',
  detection: { entities: readonly DetectedEntity[]; rejected: readonly RejectedCandidate[] } | null,
  csvScan: { entities: readonly DetectedEntity[]; rejected: readonly RejectedCandidate[] } | null,
): {
  entities: readonly DetectedEntity[];
  rejected: readonly RejectedCandidate[];
} {
  if (documentFormat === 'csv') {
    return {
      entities: csvScan?.entities ?? [],
      rejected: csvScan?.rejected ?? [],
    };
  }
  return {
    entities: detection?.entities ?? [],
    rejected: detection?.rejected ?? [],
  };
}
