import { z } from 'zod';
import type { Lang } from '../i18n';
import type { Facts, FactKey } from './facts';
import { EVENT_KEYWORDS } from './lexicons';
import type { EventCode } from './lexicons';
import { normalize, parseDistrict, parseNumber, parseYesNo } from './parsers';

export const EVENT_CODES: EventCode[] = [
  'DEATH_IN_FAMILY',
  'GIRL_IN_SCHOOL',
  'DISABILITY_ILLNESS',
];

export interface Extraction {
  events: EventCode[];
  facts: Facts;
  confidence: number;
  needs_clarification: boolean;
  source: 'llm' | 'keyword';
}

/* -------------------------------------------------------------------------- */
/* Keyword detector (fallback and first pass)                                 */
/* -------------------------------------------------------------------------- */

export function detectEventsByKeyword(text: string): EventCode[] {
  const norm = normalize(text);
  const found: EventCode[] = [];
  for (const code of EVENT_CODES) {
    const hit = EVENT_KEYWORDS[code].some((keyword) => {
      const needle = normalize(keyword);
      return needle.length > 1 && norm.includes(needle);
    });
    if (hit) found.push(code);
  }
  return found;
}

/** Regex extraction for age, district, daughter's class and bank status. */
export function extractFactsByRegex(text: string): Facts {
  const facts: Facts = {};
  const norm = normalize(text);

  const classMatch =
    norm.match(/(?:class|std|standard|grade|kaksha|kakshya|कक्षा|श्रेणी|ଶ୍ରେଣୀ|শ্রেণী|শ্রেণি|ক্লাস)\s*(\d{1,2})\b/) ??
    norm.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:class|std|standard|grade|kaksha|kakshya|कक्षा|श्रेणी|ଶ୍ରେଣୀ|শ্রেণী|শ্রেণি|ক্লাস)\b/);
  if (classMatch) {
    const value = Number(classMatch[1]);
    if (value >= 1 && value <= 12) {
      facts.daughter_class = value;
      facts.daughter_in_school = true;
    }
  } else if (/(?:class|std|standard|grade|kaksha|kakshya|कक्षा|श्रेणी|ଶ୍ରେଣୀ|শ্রেণী|শ্রেণি|ক্লাস)/i.test(norm)) {
    const wordClass = parseNumber(norm, 1, 12);
    if (wordClass !== null) {
      facts.daughter_class = wordClass;
      facts.daughter_in_school = true;
    }
  }

  const age = parseNumber(norm, 18, 110);
  if (age !== null) facts.age = age;

  const district = parseDistrict(text);
  if (district && !district.weak) facts.district = district.district.id;

  if (/(bank|account|jan dhan|बैंक|ବ୍ୟାଙ୍କ|खाता|ଖାତା|passbook|पासबुक|ପାସବୁକ|ব্যাঙ্ক|ব্যাংক|অ্যাকাউন্ট|পাসবুক|পাসবই)/i.test(norm)) {
    const yn = parseYesNo(text);
    if (yn === 'yes') facts.has_bank_account = true;
    if (yn === 'no') facts.has_bank_account = false;
  }

  if (
    /(disability certificate|disability card|udid|viklang card|divyang card|विकलांगता प्रमाण|दिव्यांग प्रमाण|विकलांग कार्ड|ଦିବ୍ୟାଙ୍ଗତା ପ୍ରମାଣ|প্রতিবন্ধী সার্টিফিকেট|প্রতিবন্ধী কার্ড)/i.test(
      norm,
    )
  ) {
    const yn = parseYesNo(text);
    facts.has_disability_cert = yn === 'no' ? false : true;
  }

  return facts;
}

/* -------------------------------------------------------------------------- */
/* LLM call                                                                   */
/* -------------------------------------------------------------------------- */

const FactsSchema = z
  .object({
    age: z.number().int().min(18).max(110).nullable().optional(),
    district: z.string().nullable().optional(),
    has_bank_account: z.boolean().nullable().optional(),
    daughter_in_school: z.boolean().nullable().optional(),
    daughter_class: z.number().int().min(1).max(12).nullable().optional(),
    has_disability_cert: z.boolean().nullable().optional(),
  })
  .default({});

const ExtractSchema = z.object({
  events: z.array(z.enum(['DEATH_IN_FAMILY', 'GIRL_IN_SCHOOL', 'DISABILITY_ILLNESS'])).default([]),
  facts: FactsSchema,
  confidence: z.number().min(0).max(1).default(0),
  needs_clarification: z.boolean().default(false),
});

export async function extractFromSpeech(
  text: string,
  lang: Lang,
  known: Facts,
  alternatives: string[] = [],
): Promise<Extraction> {
  // Every recogniser alternative gets a keyword pass; the first value wins.
  const variants = Array.from(new Set([text, ...alternatives].map((v) => v.trim()).filter(Boolean)));
  const keywordEvents = Array.from(
    new Set(variants.flatMap((variant) => detectEventsByKeyword(variant))),
  ) as EventCode[];
  const keywordFacts: Facts = {};
  for (const variant of variants) {
    const found = extractFactsByRegex(variant);
    for (const key of Object.keys(found) as FactKey[]) {
      if (keywordFacts[key] === undefined) keywordFacts[key] = found[key];
    }
  }
  const fallback: Extraction = {
    events: keywordEvents,
    facts: keywordFacts,
    confidence: keywordEvents.length ? 0.5 : 0,
    needs_clarification: keywordEvents.length === 0,
    source: 'keyword',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const response = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang, known }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return fallback;
    const parsed = ExtractSchema.safeParse(await response.json());
    if (!parsed.success) return fallback;

    const { events, facts, confidence } = parsed.data;
    const merged: Facts = { ...keywordFacts };
    for (const [key, value] of Object.entries(facts)) {
      if (value === null || value === undefined) continue;
      merged[key as keyof Facts] = value as never;
    }
    // Where they disagree on events, the model wins (spec 10.2).
    const finalEvents = events.length ? events : keywordEvents;
    return {
      events: finalEvents,
      facts: merged,
      confidence,
      needs_clarification: finalEvents.length === 0,
      source: events.length ? 'llm' : 'keyword',
    };
  } catch {
    return fallback;
  }
}

/* -------------------------------------------------------------------------- */
/* Rejection classification                                                   */
/* -------------------------------------------------------------------------- */

export async function classifyRejection(
  text: string,
  lang: Lang,
  localMatch: string | null,
): Promise<string> {
  if (localMatch) return localMatch;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const response = await fetch('/api/classify-rejection', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return 'OTHER';
    const data = (await response.json()) as { code?: string };
    return data.code ?? 'OTHER';
  } catch {
    return 'OTHER';
  }
}
