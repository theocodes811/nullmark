import type {
  AuditAction,
  AuditEntry,
  AuditEntryInput,
  AuditVerificationResult,
} from './auditTypes';

export const GENESIS_HASH = '0'.repeat(64);

function canonicalPayloadForHash(
  entryWithoutHash: Omit<AuditEntry, 'entryHash'>,
): string {
  return JSON.stringify({
    id: entryWithoutHash.id,
    timestamp: entryWithoutHash.timestamp,
    action: entryWithoutHash.action,
    status: entryWithoutHash.status,
    durationMs: entryWithoutHash.durationMs ?? null,
    mode: entryWithoutHash.mode,
    settingsSnapshot: {
      enabledCategories: [...entryWithoutHash.settingsSnapshot.enabledCategories].sort(),
      redactUnvalidated: entryWithoutHash.settingsSnapshot.redactUnvalidated,
    },
    counts: entryWithoutHash.counts ?? null,
    fileMeta: entryWithoutHash.fileMeta ?? null,
    note: entryWithoutHash.note ?? null,
    prevHash: entryWithoutHash.prevHash,
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Computes SHA-256 digest over metadata-only audit entry JSON via Web Crypto API.
 */
export async function sha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto subtle.digest is required for audit hashing');
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export async function createAuditEntry(
  input: AuditEntryInput,
  prevHash: string,
  seqId: number,
  timestamp = new Date().toISOString(),
): Promise<AuditEntry> {
  const base: Omit<AuditEntry, 'entryHash'> = {
    id: `aud_${seqId}_${Date.now()}`,
    timestamp,
    action: input.action,
    status: input.status,
    durationMs:
      input.durationMs !== undefined ? Math.round(input.durationMs * 100) / 100 : undefined,
    mode: input.mode,
    settingsSnapshot: {
      enabledCategories: [...input.settingsSnapshot.enabledCategories],
      redactUnvalidated: input.settingsSnapshot.redactUnvalidated,
    },
    counts: input.counts,
    fileMeta: input.fileMeta,
    note: input.note,
    prevHash,
  };

  const entryHash = await sha256Hex(canonicalPayloadForHash(base));
  return {
    ...base,
    entryHash,
  };
}

export async function verifyAuditChain(
  entries: readonly AuditEntry[],
): Promise<AuditVerificationResult> {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry.prevHash !== expectedPrev) {
      return { valid: false, checkedCount: i + 1, brokenIndex: i };
    }
    const { entryHash, ...rest } = entry;
    const expectedHash = await sha256Hex(canonicalPayloadForHash(rest));
    if (entryHash !== expectedHash) {
      return { valid: false, checkedCount: i + 1, brokenIndex: i };
    }
    expectedPrev = entryHash;
  }

  return { valid: true, checkedCount: entries.length };
}

export function filterAuditEntries(
  entries: readonly AuditEntry[],
  actionFilter: AuditAction | 'ALL',
): AuditEntry[] {
  if (actionFilter === 'ALL') return [...entries];
  return entries.filter((e) => e.action === actionFilter);
}

export function exportAuditJson(entries: readonly AuditEntry[]): string {
  return JSON.stringify(
    {
      schema: 'nullmark-audit-v1',
      exportedAt: new Date().toISOString(),
      entryCount: entries.length,
      entries,
    },
    null,
    2,
  );
}

export function exportAuditMarkdown(entries: readonly AuditEntry[]): string {
  const lines: string[] = [
    '# Nullmark Local Audit Report',
    '',
    `Exported: ${new Date().toISOString()}`,
    `Entries: ${entries.length}`,
    '',
    '> Metadata and aggregate counts only. Zero raw PII values, fragments, or filenames are recorded.',
    '',
    '| Timestamp | Action | Status | Mode | Entities | Redactions | Rejected | Hash (prefix) |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | --- |',
  ];

  for (const e of entries) {
    lines.push(
      `| ${e.timestamp} | ${e.action} | ${e.status} | ${e.mode} | ${e.counts?.totalEntities ?? '-'} | ${e.counts?.redactionsPerformed ?? '-'} | ${e.counts?.rejectedCount ?? '-'} | \`${e.entryHash.slice(0, 12)}\` |`,
    );
  }

  return lines.join('\n');
}
