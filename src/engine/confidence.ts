import type {
  AcceptedValidationStatus,
  ConfidenceLevel,
} from './entityTypes';

/**
 * Maps validation status to an ordinal confidence tier (never a probability percentage).
 * Optional headerBoost (e.g. from CSV column headers) can elevate ordinal confidence by one tier
 * without ever bypassing validation.
 */
export function deriveConfidence(
  status: AcceptedValidationStatus,
  headerBoost = false,
): ConfidenceLevel {
  if (status === 'CHECKSUM_VALID') {
    return 'High';
  }
  if (status === 'STRUCTURE_VALID') {
    return headerBoost ? 'High' : 'Medium';
  }
  return headerBoost ? 'Medium' : 'Low';
}

export const STATUS_STRENGTH: Record<AcceptedValidationStatus, number> = {
  CHECKSUM_VALID: 3,
  STRUCTURE_VALID: 2,
  PATTERN_MATCH: 1,
};
