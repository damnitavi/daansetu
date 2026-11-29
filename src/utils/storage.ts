import type { Lang } from '../i18n';
import { isLang } from '../i18n';

const LANG_KEY = 'daansetu.lang';
export const FAMILIES_KEY = 'daansetu.families';

/** The only persisted preference: which language this person reads. */
export function loadLanguage(): Lang | null {
  try {
    const value = localStorage.getItem(LANG_KEY);
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveLanguage(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* private mode: nothing persists, the app still works */
  }
}

export interface FamilyRow {
  id: string;
  createdAt: string;
  language: Lang;
  schemesFound: number;
  documentsPending: number;
}

/** Helper-mode rows. Labels are "Family 1, 2, 3": no names, no ID numbers. */
export function loadFamilies(): FamilyRow[] {
  try {
    const raw = localStorage.getItem(FAMILIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FamilyRow[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => row && typeof row.id === 'string');
  } catch {
    return [];
  }
}

export function saveFamilies(rows: FamilyRow[]): void {
  try {
    localStorage.setItem(FAMILIES_KEY, JSON.stringify(rows.slice(0, 500)));
  } catch {
    /* ignore */
  }
}
