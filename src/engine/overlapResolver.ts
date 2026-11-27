import { STATUS_STRENGTH } from './confidence';
import type { DetectedEntity, EntityType } from './entityTypes';

const TYPE_PRIORITY: Record<EntityType, number> = {
  SECRET: 7,
  CREDIT_CARD: 6,
  AADHAAR: 5,
  PAN: 4,
  EMAIL: 3,
  IP_ADDRESS: 2,
  PHONE: 1,
};

/**
 * Finds the insertion index in a sorted array of non-overlapping intervals.
 * Returns -1 if the candidate overlaps any existing interval.
 */
function findNonOverlappingIndex(
  sorted: readonly DetectedEntity[],
  start: number,
  end: number,
): number {
  let lo = 0;
  let hi = sorted.length;

  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid]!.start < start) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  if (lo > 0 && sorted[lo - 1]!.end > start) {
    return -1;
  }
  if (lo < sorted.length && sorted[lo]!.start < end) {
    return -1;
  }
  return lo;
}

/**
 * Deterministic overlap resolution in O(N log N) time:
 * 1. Validation strength (CHECKSUM_VALID > STRUCTURE_VALID > PATTERN_MATCH)
 * 2. Type specificity (CREDIT_CARD > AADHAAR > PAN > EMAIL > IP_ADDRESS > PHONE)
 * 3. Longer span (end - start)
 * 4. Earlier start
 * Greedily keeps non-overlapping entities, sorted by start offset ascending.
 */
export function resolveOverlaps(candidates: readonly DetectedEntity[]): DetectedEntity[] {
  if (candidates.length === 0) return [];

  const ranked = [...candidates].sort((a, b) => {
    const strengthDiff = STATUS_STRENGTH[b.status] - STATUS_STRENGTH[a.status];
    if (strengthDiff !== 0) return strengthDiff;

    const typeDiff = TYPE_PRIORITY[b.type] - TYPE_PRIORITY[a.type];
    if (typeDiff !== 0) return typeDiff;

    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;

    return a.start - b.start;
  });

  const kept: DetectedEntity[] = [];

  for (const candidate of ranked) {
    const insertAt = findNonOverlappingIndex(kept, candidate.start, candidate.end);
    if (insertAt !== -1) {
      kept.splice(insertAt, 0, candidate);
    }
  }

  return kept;
}
