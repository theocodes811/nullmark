import type { DetectedEntity, EntityType } from '../engine/entityTypes';
import { generateSyntheticValue } from './synthetic';

const PSEUDONYM_PREFIX: Record<EntityType, string> = {
  EMAIL: 'USER',
  PHONE: 'PHONE',
  PAN: 'PAN',
  AADHAAR: 'AADHAAR',
  CREDIT_CARD: 'CARD',
  IP_ADDRESS: 'IP',
  SECRET: 'SECRET',
};

export interface PseudonymMappingEntry {
  placeholder: string;
  synthetic: string;
  type: EntityType;
  canonical: string;
  sampleOriginal: string;
  occurrences: number;
}

export interface ReidentifyResult {
  output: string;
  replacedCount: number;
}

/**
 * In-memory, session-scoped pseudonym registry.
 * Keys by (type, canonical value) with independent per-type counters.
 * Reversible by design; never persisted or written to audit logs.
 */
export class PseudonymSession {
  private readonly counters: Record<EntityType, number> = {
    EMAIL: 0,
    PHONE: 0,
    PAN: 0,
    AADHAAR: 0,
    CREDIT_CARD: 0,
    IP_ADDRESS: 0,
    SECRET: 0,
  };

  private readonly byKey = new Map<string, PseudonymMappingEntry>();
  private readonly byPlaceholder = new Map<string, PseudonymMappingEntry>();
  private readonly bySynthetic = new Map<string, PseudonymMappingEntry>();

  private makeKey(type: EntityType, canonical: string): string {
    return `${type}::${canonical}`;
  }

  /**
   * Resets occurrence counts before recomputing a document scan while preserving
   * existing (type, canonical) -> placeholder assignments for session stability.
   */
  public resetOccurrenceCounts(): void {
    for (const entry of this.byKey.values()) {
      entry.occurrences = 0;
    }
  }

  /**
   * Returns the consistent placeholder for an entity, assigning a new one on first sighting.
   */
  public assign(entity: DetectedEntity, incrementOccurrence = true): string {
    const key = this.makeKey(entity.type, entity.canonical);
    let entry = this.byKey.get(key);

    if (!entry) {
      this.counters[entity.type] += 1;
      const num = this.counters[entity.type];
      const padded = String(num).padStart(2, '0');
      const placeholder = `${PSEUDONYM_PREFIX[entity.type]}_${padded}`;
      const synthetic = generateSyntheticValue(entity, num);

      entry = {
        placeholder,
        synthetic,
        type: entity.type,
        canonical: entity.canonical,
        sampleOriginal: entity.value,
        occurrences: 0,
      };
      this.byKey.set(key, entry);
      this.byPlaceholder.set(placeholder, entry);
      this.bySynthetic.set(synthetic, entry);
    }

    if (incrementOccurrence) {
      entry.occurrences += 1;
    }

    return entry.placeholder;
  }

  /**
   * Looks up an already-assigned placeholder without creating a new entry.
   */
  public peek(type: EntityType, canonical: string): string | undefined {
    return this.byKey.get(this.makeKey(type, canonical))?.placeholder;
  }

  /**
   * Lists all mappings sorted by type and placeholder number.
   */
  public getEntries(): PseudonymMappingEntry[] {
    return Array.from(this.byKey.values()).map((entry) => ({ ...entry }));
  }

  public peekSynthetic(type: EntityType, canonical: string): string | undefined {
    return this.byKey.get(this.makeKey(type, canonical))?.synthetic;
  }

  /**
   * Restores both pseudonym placeholders (e.g. USER_01) and synthetic shadow values
   * in text using the in-memory session mapping.
   */
  public reidentify(text: string): ReidentifyResult {
    if ((this.byPlaceholder.size === 0 && this.bySynthetic.size === 0) || text.length === 0) {
      return { output: text, replacedCount: 0 };
    }

    let replacedCount = 0;
    const tokenRe = /\b(?:USER|PHONE|PAN|AADHAAR|CARD|IP|SECRET)_\d{2,}\b/g;
    let output = text.replace(tokenRe, (match) => {
      const entry = this.byPlaceholder.get(match);
      if (!entry) return match;
      replacedCount += 1;
      return entry.sampleOriginal;
    });

    if (this.bySynthetic.size > 0) {
      for (const [syntheticVal, entry] of this.bySynthetic.entries()) {
        if (output.includes(syntheticVal)) {
          const parts = output.split(syntheticVal);
          replacedCount += parts.length - 1;
          output = parts.join(entry.sampleOriginal);
        }
      }
    }

    return { output, replacedCount };
  }

  /**
   * Imports mapping entries (e.g. from an encrypted .nullmark vault) into the current session.
   */
  public importEntries(entries: readonly PseudonymMappingEntry[]): void {
    for (const raw of entries) {
      const key = this.makeKey(raw.type, raw.canonical);
      if (this.byKey.has(key)) continue;
      const entry: PseudonymMappingEntry = { ...raw };
      this.byKey.set(key, entry);
      this.byPlaceholder.set(entry.placeholder, entry);
      if (entry.synthetic) {
        this.bySynthetic.set(entry.synthetic, entry);
      }
      const match = /_(\d+)$/.exec(entry.placeholder);
      if (match) {
        const num = Number.parseInt(match[1]!, 10);
        if (num > this.counters[entry.type]) {
          this.counters[entry.type] = num;
        }
      }
    }
  }

  public clear(): void {
    this.byKey.clear();
    this.byPlaceholder.clear();
    this.bySynthetic.clear();
    (Object.keys(this.counters) as EntityType[]).forEach((k) => {
      this.counters[k] = 0;
    });
  }
}
