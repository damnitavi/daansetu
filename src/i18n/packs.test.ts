import { describe, expect, it } from 'vitest';
import en from './en.json';
import hi from './hi.json';
import or from './or.json';
import bn from './bn.json';

const base = en as Record<string, string>;

describe('phrase packs', () => {
  it('every language has exactly the same keys', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(base).sort());
    expect(Object.keys(or).sort()).toEqual(Object.keys(base).sort());
    expect(Object.keys(bn).sort()).toEqual(Object.keys(base).sort());
  });

  it('no value is empty', () => {
    for (const [lang, pack] of [
      ['en', en],
      ['hi', hi],
      ['or', or],
      ['bn', bn],
    ] as const) {
      for (const [key, value] of Object.entries(pack as Record<string, string>)) {
        expect(value.trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the same slots in every language', () => {
    const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(base)) {
      expect(slots((hi as Record<string, string>)[key]), `hi.${key}`).toEqual(slots(base[key]));
      expect(slots((or as Record<string, string>)[key]), `or.${key}`).toEqual(slots(base[key]));
      expect(slots((bn as Record<string, string>)[key]), `bn.${key}`).toEqual(slots(base[key]));
    }
  });

  it('has no missing Hindi, Odia or Bengali string', () => {
    // Slots-only templates are the same by design in every language.
    const languageNeutral = new Set(['confirm_fact_line']);
    for (const key of Object.keys(base)) {
      if (languageNeutral.has(key)) continue;
      expect((hi as Record<string, string>)[key], `hi.${key}`).not.toBe(base[key]);
      expect((or as Record<string, string>)[key], `or.${key}`).not.toBe(base[key]);
      expect((bn as Record<string, string>)[key], `bn.${key}`).not.toBe(base[key]);
    }
  });
});
