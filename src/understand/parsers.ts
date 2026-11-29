import { DISTRICTS } from './districts';
import type { District } from './districts';
import { NO_WORDS, NUMBER_WORDS, YES_WORDS } from './lexicons';

/**
 * Deterministic parsing. Everything here runs before any model is called, and
 * works on the recogniser's alternatives so one bad transcript is not fatal.
 */

/** Lowercase, strip punctuation, map Devanagari/Odia digits to Latin, collapse spaces. */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[୦-୯]/g, (d) => String(d.charCodeAt(0) - 0x0b66))
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    // Keep combining marks (\p{M}): Devanagari and Odia vowel signs and
    // viramas live there, and stripping them would corrupt every word.
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Digits first (browsers usually return "45"), then number words. */
export function parseNumber(text: string, min: number, max: number): number | null {
  const norm = normalize(text);
  if (!norm) return null;

  // A number glued to a unit ("45 saal") still parses; 5000 is out of range.
  const digits = norm.match(/\d{1,4}/g);
  if (digits) {
    for (const raw of digits) {
      const value = Number(raw);
      if (value >= min && value <= max) return value;
    }
  }

  // Longest phrase first, so "forty five" beats "forty".
  const entries = Object.entries(NUMBER_WORDS)
    .map(([word, value]) => [normalize(word), value] as const)
    .filter(([needle, value]) => needle.length > 0 && value >= min && value <= max)
    .sort((a, b) => b[0].length - a[0].length);

  for (const [needle, value] of entries) {
    if (
      norm === needle ||
      norm.includes(` ${needle} `) ||
      norm.startsWith(`${needle} `) ||
      norm.endsWith(` ${needle}`)
    ) {
      return value;
    }
  }
  return null;
}

export type YesNo = 'yes' | 'no' | null;

export function parseYesNo(text: string): YesNo {
  const norm = normalize(text);
  if (!norm) return null;

  const hit = (haystack: string, words: string[]): boolean =>
    words.some((word) => {
      const needle = normalize(word);
      if (!needle) return false;
      return (
        haystack === needle ||
        haystack.includes(` ${needle} `) ||
        haystack.startsWith(`${needle} `) ||
        haystack.endsWith(` ${needle}`)
      );
    });

  const no = hit(norm, NO_WORDS);
  // Mask negated copulas/auxiliaries ("nahi hai", "don't have", "नहीं है") before
  // checking YES_WORDS so "mere paas bank account nahi hai" parses as 'no'
  // rather than colliding on bare "hai"/"have", while "haan nahi" still stays null.
  const yesHaystack = no
    ? norm
        .replace(
          /\b(?:nahi hai|nahin hai|nahi|nahin|na|nai|don t have|dont have|do not have|have not|haven t|havent|don t|dont|do not|did not|didn t|didnt|not)\b/g,
          ' ',
        )
        .replace(/(?:नहीं है|नही है|नहीं|नही|ନାହିଁ|ନା)/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : norm;
  const yes = yesHaystack ? hit(yesHaystack, YES_WORDS) : false;

  // "haan nahi" is contradictory: ask again rather than guess.
  if (yes && no) return null;
  if (yes) return 'yes';
  if (no) return 'no';
  return null;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = row;
  }
  return prev[b.length];
}

export interface DistrictMatch {
  district: District;
  distance: number;
  weak: boolean;
}

/**
 * Exact variant first, then fuzzy over variants with a threshold of 2 for words
 * of six or more letters and 1 for shorter words. A weak match is read back.
 */
export function parseDistrict(text: string): DistrictMatch | null {
  const norm = normalize(text);
  if (!norm) return null;

  const candidates: { district: District; variant: string }[] = [];
  for (const district of DISTRICTS) {
    for (const variant of [district.en, district.id, district.hi, district.or, district.bn, ...district.variants]) {
      const needle = normalize(variant);
      if (needle) candidates.push({ district, variant: needle });
    }
  }

  for (const candidate of candidates) {
    if (norm === candidate.variant) {
      return { district: candidate.district, distance: 0, weak: false };
    }
  }
  // Containment: "main khordha mein rehti hoon" or "আমি কলকাতায় থাকি".
  for (const candidate of candidates) {
    if (candidate.variant.length >= 3 && norm.includes(candidate.variant)) {
      return { district: candidate.district, distance: 0, weak: false };
    }
  }

  const words = norm.split(' ').filter((w) => w.length > 2);
  const probes = words.length ? [...words, norm] : [norm];
  let best: { district: District; distance: number } | null = null;

  for (const probe of probes) {
    for (const candidate of candidates) {
      const threshold = candidate.variant.length >= 6 ? 2 : 1;
      // Short probes are only compared against short variants of similar shape.
      if (Math.abs(probe.length - candidate.variant.length) > threshold) continue;
      const distance = levenshtein(probe, candidate.variant);
      if (distance <= threshold && (!best || distance < best.distance)) {
        best = { district: candidate.district, distance };
      }
    }
  }

  if (!best) return null;
  return { district: best.district, distance: best.distance, weak: best.distance > 0 };
}

/** Which script a transcript is written in, by character count. */
export interface ScriptCounts {
  devanagari: number;
  odia: number;
  bengali: number;
  latin: number;
  total: number;
}

export function scriptCounts(text: string): ScriptCounts {
  let devanagari = 0;
  let odia = 0;
  let bengali = 0;
  let latin = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x0900 && code <= 0x097f) devanagari += 1;
    else if (code >= 0x0b00 && code <= 0x0b7f) odia += 1;
    else if (code >= 0x0980 && code <= 0x09ff) bengali += 1;
    else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) latin += 1;
  }
  return { devanagari, odia, bengali, latin, total: devanagari + odia + bengali + latin };
}

export type ScriptLang = 'hi' | 'or' | 'bn' | 'en';

export function detectScriptLang(text: string): ScriptLang | null {
  const counts = scriptCounts(text);
  if (counts.total === 0) return null;
  const { devanagari, odia, bengali, latin } = counts;
  if (devanagari >= odia && devanagari >= bengali && devanagari >= latin) {
    return devanagari / counts.total > 0.5 ? 'hi' : null;
  }
  if (odia >= devanagari && odia >= bengali && odia >= latin) {
    return odia / counts.total > 0.5 ? 'or' : null;
  }
  if (bengali >= devanagari && bengali >= odia && bengali >= latin) {
    return bengali / counts.total > 0.5 ? 'bn' : null;
  }
  return latin / counts.total > 0.6 ? 'en' : null;
}

/**
 * If more than 60% of the letters belong to a different script than the chosen
 * language, we offer to switch (spec 8.4). Digits and loanwords do not trigger it.
 */
export function shouldOfferLanguageSwitch(text: string, selected: ScriptLang): ScriptLang | null {
  const counts = scriptCounts(text);
  if (counts.total < 4) return null;
  const shares: Record<ScriptLang, number> = {
    hi: counts.devanagari / counts.total,
    or: counts.odia / counts.total,
    bn: counts.bengali / counts.total,
    en: counts.latin / counts.total,
  };
  if (shares[selected] >= 0.4) return null;
  const best = (Object.keys(shares) as ScriptLang[]).sort((a, b) => shares[b] - shares[a])[0];
  if (best === selected) return null;
  return shares[best] > 0.6 ? best : null;
}
