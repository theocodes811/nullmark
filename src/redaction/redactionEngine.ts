import type { DetectedEntity, EntityType } from '../engine/entityTypes';
import { type CustomLabels, fullMaskEntity, partialMaskEntity } from './masking';
import { PseudonymSession } from './pseudonymization';

export type RedactionMode = 'FULL_MASK' | 'PARTIAL_MASK' | 'PSEUDONYM' | 'SYNTHETIC';

export type EnabledCategories = Record<EntityType, boolean>;

export const DEFAULT_ENABLED_CATEGORIES: EnabledCategories = {
  EMAIL: true,
  PHONE: true,
  IP_ADDRESS: true,
  PAN: true,
  AADHAAR: true,
  CREDIT_CARD: true,
  SECRET: true,
};

export interface RedactionOptions {
  mode: RedactionMode;
  enabledCategories: EnabledCategories;
  redactUnvalidated: boolean;
  customLabels?: CustomLabels;
  pseudonymSession?: PseudonymSession;
  /** If false, keeps pseudonym occurrence counters untouched (e.g. when switching display modes). */
  resetOccurrences?: boolean;
}

export interface RedactionReplacement {
  entityId: string;
  type: EntityType;
  srcStart: number;
  srcEnd: number;
  outStart: number;
  outEnd: number;
  text: string;
}

export interface RedactionResult {
  output: string;
  replacements: RedactionReplacement[];
  redactionsPerformed: number;
}

/**
 * Determines whether a detected entity should be redacted under the active settings.
 * Display-level category filters never affect this decision.
 */
export function shouldRedactEntity(
  entity: DetectedEntity,
  enabledCategories: EnabledCategories,
  redactUnvalidated: boolean,
): boolean {
  if (!enabledCategories[entity.type]) {
    return false;
  }
  if (entity.status === 'PATTERN_MATCH' && !redactUnvalidated) {
    return false;
  }
  return true;
}

/**
 * Reconstructs sanitized text in a single linear pass using exact UTF-16 source offsets.
 * Preserves all non-entity characters (CRLF/LF, tabs, emoji surrogate pairs, RTL text, punctuation).
 */
export function redactText(
  source: string,
  entities: readonly DetectedEntity[],
  options: RedactionOptions,
): RedactionResult {
  const session = options.pseudonymSession ?? new PseudonymSession();
  if (options.resetOccurrences !== false) {
    session.resetOccurrenceCounts();
  }

  const active = entities.filter((e) =>
    shouldRedactEntity(e, options.enabledCategories, options.redactUnvalidated),
  );

  // Assign pseudonyms deterministically in source order for all active entities even if
  // currently viewing FULL_MASK or PARTIAL_MASK, so mode switches keep identical mappings.
  const placeholders = new Map<string, string>();
  for (const ent of active) {
    placeholders.set(ent.id, session.assign(ent, true));
  }

  if (active.length === 0) {
    return {
      output: source,
      replacements: [],
      redactionsPerformed: 0,
    };
  }

  const chunks: string[] = [];
  const replacements: RedactionReplacement[] = [];
  let srcCursor = 0;
  let outCursor = 0;

  for (const ent of active) {
    if (ent.start < srcCursor) {
      // Defensive guard against unsorted/overlapping callers
      continue;
    }

    const unchanged = source.slice(srcCursor, ent.start);
    chunks.push(unchanged);
    outCursor += unchanged.length;

    let replacementText: string;
    if (options.mode === 'FULL_MASK') {
      replacementText = fullMaskEntity(ent, options.customLabels);
    } else if (options.mode === 'PARTIAL_MASK') {
      replacementText = partialMaskEntity(ent, options.customLabels);
    } else if (options.mode === 'SYNTHETIC') {
      replacementText =
        session.peekSynthetic(ent.type, ent.canonical) ??
        placeholders.get(ent.id) ??
        fullMaskEntity(ent, options.customLabels);
    } else {
      replacementText = placeholders.get(ent.id) ?? fullMaskEntity(ent, options.customLabels);
    }

    const outStart = outCursor;
    chunks.push(replacementText);
    outCursor += replacementText.length;
    const outEnd = outCursor;

    replacements.push({
      entityId: ent.id,
      type: ent.type,
      srcStart: ent.start,
      srcEnd: ent.end,
      outStart,
      outEnd,
      text: replacementText,
    });

    srcCursor = ent.end;
  }

  chunks.push(source.slice(srcCursor));

  return {
    output: chunks.join(''),
    replacements,
    redactionsPerformed: replacements.length,
  };
}
