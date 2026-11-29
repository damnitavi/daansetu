import en from './en.json';
import hi from './hi.json';
import or from './or.json';
import bn from './bn.json';

export type Lang = 'hi' | 'or' | 'bn' | 'en';

export interface LanguageMeta {
  code: Lang;
  /** Name written in its own script, spoken by the picker. */
  native: string;
  latin: string;
  locale: string;
  /** Short letter for the language badge. */
  mark: string;
  dir: 'ltr';
}

export const LANGUAGES: LanguageMeta[] = [
  { code: 'hi', native: 'हिन्दी', latin: 'Hindi', locale: 'hi-IN', mark: 'हि', dir: 'ltr' },
  { code: 'or', native: 'ଓଡ଼ିଆ', latin: 'Odia', locale: 'or-IN', mark: 'ଓ', dir: 'ltr' },
  { code: 'bn', native: 'বাংলা', latin: 'Bengali', locale: 'bn-IN', mark: 'বা', dir: 'ltr' },
  { code: 'en', native: 'English', latin: 'English', locale: 'en-IN', mark: 'En', dir: 'ltr' },
];

export const DEFAULT_LANG: Lang = 'hi';

const PACKS: Record<Lang, Record<string, string>> = {
  en: en as Record<string, string>,
  hi: hi as Record<string, string>,
  or: or as Record<string, string>,
  bn: bn as Record<string, string>,
};

export function isLang(value: unknown): value is Lang {
  return value === 'hi' || value === 'or' || value === 'bn' || value === 'en';
}

export function languageMeta(lang: Lang): LanguageMeta {
  return LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
}

/** Fill {slots}. A missing slot is left visible rather than silently blanked. */
export function fill(template: string, slots?: Record<string, string | number>): string {
  if (!slots) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in slots ? String(slots[key]) : match,
  );
}

/**
 * Translate a key. Falls back to English, then to the key itself, so a missing
 * string can never break the flow. `missing` is reported for the debug flag.
 */
export function t(lang: Lang, key: string, slots?: Record<string, string | number>): string {
  const text = PACKS[lang]?.[key] ?? PACKS.en[key] ?? key;
  return fill(text, slots);
}

export function hasTranslation(lang: Lang, key: string): boolean {
  return Boolean(PACKS[lang]?.[key]);
}

export function tAll(lang: Lang, key: string): string {
  return t(lang, key);
}
