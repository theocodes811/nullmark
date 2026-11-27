export type EntityType =
  | 'EMAIL'
  | 'PHONE'
  | 'IP_ADDRESS'
  | 'PAN'
  | 'AADHAAR'
  | 'CREDIT_CARD'
  | 'SECRET';

export const ALL_ENTITY_TYPES: readonly EntityType[] = [
  'EMAIL',
  'PHONE',
  'IP_ADDRESS',
  'PAN',
  'AADHAAR',
  'CREDIT_CARD',
  'SECRET',
] as const;

export type ValidationStatus =
  | 'PATTERN_MATCH'
  | 'STRUCTURE_VALID'
  | 'CHECKSUM_VALID'
  | 'REJECTED';

export type AcceptedValidationStatus = Exclude<ValidationStatus, 'REJECTED'>;

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export type RejectionReason =
  | 'LUHN_FAILED'
  | 'VERHOEFF_FAILED'
  | 'FIRST_DIGIT_INVALID'
  | 'OCTET_OUT_OF_RANGE'
  | 'LENGTH_INVALID'
  | 'FORMAT_INVALID'
  | 'VERSION_STRING'
  | 'TIMESTAMP_OR_MAC'
  | 'EMBEDDED_IN_LONGER_RUN'
  | 'SHORT_NUMBER'
  | 'LOW_ENTROPY';

export type IpScope =
  | 'private'
  | 'loopback'
  | 'link-local'
  | 'documentation'
  | 'public';

export interface EntityMetadata {
  network?: string;
  ipVersion?: 'IPv4' | 'IPv6';
  ipScope?: IpScope;
  holderType?: string;
  secretKind?: string;
  entropy?: number;
  headerBoost?: boolean;
  cell?: { row: number; col: number };
}

export interface DetectedEntity {
  id: string;
  type: EntityType;
  value: string;
  canonical: string;
  start: number;
  end: number;
  status: AcceptedValidationStatus;
  confidence: ConfidenceLevel;
  metadata: EntityMetadata;
}

export interface RejectedCandidate {
  id: string;
  type: EntityType;
  value: string;
  start: number;
  end: number;
  reason: RejectionReason;
  detail?: string;
}

export interface DetectionStats {
  candidatesExamined: number;
  durationMs: number;
}

export interface DetectionResult {
  entities: DetectedEntity[];
  rejected: RejectedCandidate[];
  stats: DetectionStats;
}

export interface DetectOptions {
  /** Optional header hint for CSV columns (raises ordinal confidence when matching, never bypasses validation). */
  headerHintType?: EntityType | null;
}
