import type { EntityType, RejectionReason } from '../engine/entityTypes';
import type { RedactionMode } from '../redaction/redactionEngine';

export type AuditAction =
  | 'IMPORT'
  | 'SCAN'
  | 'MODE_CHANGE'
  | 'REDACTION'
  | 'COPY'
  | 'DOWNLOAD'
  | 'CLEAR'
  | 'RESET'
  | 'SETTINGS_CHANGE'
  | 'REIDENTIFY';

export interface AuditFileMetadata {
  extension: string;
  sizeBytes: number;
  rows?: number;
  cols?: number;
}

export interface AuditCounts {
  totalEntities?: number;
  redactionsPerformed?: number;
  rejectedCount?: number;
  byType?: Partial<Record<EntityType, number>>;
  rejectedByReason?: Partial<Record<RejectionReason, number>>;
}

export interface AuditSettingsSnapshot {
  enabledCategories: EntityType[];
  redactUnvalidated: boolean;
}

export interface AuditEntryInput {
  action: AuditAction;
  status: 'ok' | 'error';
  durationMs?: number;
  mode: RedactionMode;
  settingsSnapshot: AuditSettingsSnapshot;
  counts?: AuditCounts;
  fileMeta?: AuditFileMetadata;
  note?: string;
}

export interface AuditEntry extends AuditEntryInput {
  id: string;
  timestamp: string;
  prevHash: string;
  entryHash: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenIndex?: number;
}
