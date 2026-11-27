import type { EntityType } from '../engine/entityTypes';
import {
  DEFAULT_ENABLED_CATEGORIES,
  type CustomLabels,
  type EnabledCategories,
  type RedactionMode,
} from '../redaction';

export type ThemeMode = 'dark' | 'light';

export interface NullmarkPreferences {
  theme: ThemeMode;
  defaultMode: RedactionMode;
  enabledCategories: EnabledCategories;
  redactUnvalidated: boolean;
  maxFileSizeMb: number;
  customLabels: CustomLabels;
}

export const PREFERENCES_STORAGE_KEY = 'nullmark.preferences.v1';

export const DEFAULT_PREFERENCES: NullmarkPreferences = {
  theme: 'dark',
  defaultMode: 'PSEUDONYM',
  enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
  redactUnvalidated: true,
  maxFileSizeMb: 10,
  customLabels: {},
};

export function loadPreferences(): NullmarkPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {
      ...DEFAULT_PREFERENCES,
      enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
      customLabels: {},
    };
  }

  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PREFERENCES,
        enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
        customLabels: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<NullmarkPreferences>;

    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark';
    const defaultMode: RedactionMode =
      parsed.defaultMode === 'FULL_MASK' ||
      parsed.defaultMode === 'PARTIAL_MASK' ||
      parsed.defaultMode === 'PSEUDONYM' ||
      parsed.defaultMode === 'SYNTHETIC'
        ? parsed.defaultMode
        : 'PSEUDONYM';

    const enabledCategories: EnabledCategories = { ...DEFAULT_ENABLED_CATEGORIES };
    if (parsed.enabledCategories && typeof parsed.enabledCategories === 'object') {
      (Object.keys(DEFAULT_ENABLED_CATEGORIES) as EntityType[]).forEach((key) => {
        if (typeof parsed.enabledCategories?.[key] === 'boolean') {
          enabledCategories[key] = parsed.enabledCategories[key];
        }
      });
    }

    const redactUnvalidated =
      typeof parsed.redactUnvalidated === 'boolean' ? parsed.redactUnvalidated : true;

    const maxFileSizeMb =
      typeof parsed.maxFileSizeMb === 'number' &&
      Number.isFinite(parsed.maxFileSizeMb) &&
      parsed.maxFileSizeMb >= 1 &&
      parsed.maxFileSizeMb <= 50
        ? parsed.maxFileSizeMb
        : 10;

    const customLabels: CustomLabels = {};
    if (parsed.customLabels && typeof parsed.customLabels === 'object') {
      (Object.keys(DEFAULT_ENABLED_CATEGORIES) as EntityType[]).forEach((key) => {
        const val = parsed.customLabels?.[key];
        if (typeof val === 'string' && val.length <= 48) {
          customLabels[key] = val;
        }
      });
    }

    return {
      theme,
      defaultMode,
      enabledCategories,
      redactUnvalidated,
      maxFileSizeMb,
      customLabels,
    };
  } catch {
    return {
      ...DEFAULT_PREFERENCES,
      enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
      customLabels: {},
    };
  }
}

export function savePreferences(prefs: NullmarkPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
}
