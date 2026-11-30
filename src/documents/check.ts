import type { Lang } from '../i18n';
import { t } from '../i18n';

/**
 * Deterministic document checks. A vision model only reports what it can see;
 * every comparison below is plain code so the same photo always gets the same
 * answer, and so a model can never silently decide eligibility.
 *
 * No ID number is ever part of DocFields: the model is told not to transcribe
 * one, and the server schema strips anything it did not declare.
 */

export const DOC_TYPES = [
  'death_certificate',
  'aadhaar',
  'bank_passbook',
  'residence_proof',
  'ration_or_bpl_card',
  'age_proof',
  'school_enrolment_certificate',
  'disability_certificate',
  'income_certificate',
] as const;

export type KnownDocType = (typeof DOC_TYPES)[number];
export type DocType = KnownDocType | 'unknown';

export function isKnownDocType(value: unknown): value is KnownDocType {
  return typeof value === 'string' && (DOC_TYPES as readonly string[]).includes(value);
}

export interface DocFields {
  document_type: DocType;
  name: string | null;
  relative_name: string | null;
  date: string | null;
  issuing_office: string | null;
  has_seal: boolean | null;
  has_signature: boolean | null;
  expiry_date: string | null;
  age: number | null;
  district: string | null;
  readable: boolean;
  id_number_present: boolean;
}

/**
 * Shape guard for anything that crosses the network or storage boundary.
 * The server schema already strips undeclared keys; this protects the client
 * from a stale or corrupted saved record as well.
 */
export function isDocFields(value: unknown): value is DocFields {
  if (!value || typeof value !== 'object') return false;
  const fields = value as Record<string, unknown>;
  return (
    typeof fields.readable === 'boolean' &&
    typeof fields.document_type === 'string' &&
    typeof fields.id_number_present === 'boolean'
  );
}

export type DocIssue =
  | 'unreadable'
  | 'wrong_document'
  | 'unknown_document'
  | 'missing_date'
  | 'missing_seal'
  | 'expired'
  | 'name_differs'
  | 'age_differs'
  | 'district_differs';

export type DocStatus = 'green' | 'amber' | 'red';

export interface DocCheckResult {
  status: DocStatus;
  issues: DocIssue[];
  /** Spoken lines, already translated. Always ends with the office reminder. */
  lines: string[];
  /** The document type the checker recognised, for the debug box. */
  detected: DocType;
}

/** Documents whose proof goes stale: offices usually want a recent one. */
const MAX_AGE_MONTHS: Partial<Record<KnownDocType, number>> = {
  income_certificate: 12,
  residence_proof: 12,
  school_enrolment_certificate: 12,
};

/** Documents that must carry a date, seal or signature to be accepted. */
const NEEDS_DATE: KnownDocType[] = [
  'death_certificate',
  'residence_proof',
  'income_certificate',
  'school_enrolment_certificate',
  'disability_certificate',
  'age_proof',
];

const NEEDS_SEAL: KnownDocType[] = [
  'death_certificate',
  'residence_proof',
  'income_certificate',
  'school_enrolment_certificate',
  'disability_certificate',
  'age_proof',
];

/* -------------------------------------------------------------------------- */
/* Name comparison across Hindi, Odia and English spellings                    */
/* -------------------------------------------------------------------------- */

const LETTERS: Record<string, string> = {
  // Devanagari
  अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h', ळ: 'l', क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai',
  'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '',
  // Odia
  ଅ: 'a', ଆ: 'aa', ଇ: 'i', ଈ: 'i', ଉ: 'u', ଊ: 'u', ଋ: 'ri', ଏ: 'e', ଐ: 'ai', ଓ: 'o', ଔ: 'au',
  କ: 'k', ଖ: 'kh', ଗ: 'g', ଘ: 'gh', ଙ: 'n', ଚ: 'ch', ଛ: 'chh', ଜ: 'j', ଝ: 'jh', ଞ: 'n',
  ଟ: 't', ଠ: 'th', ଡ: 'd', ଢ: 'dh', ଣ: 'n', ତ: 't', ଥ: 'th', ଦ: 'd', ଧ: 'dh', ନ: 'n',
  ପ: 'p', ଫ: 'ph', ବ: 'b', ଭ: 'bh', ମ: 'm', ଯ: 'y', ର: 'r', ଲ: 'l', ଳ: 'l', ୱ: 'v', ଶ: 'sh',
  ଷ: 'sh', ସ: 's', ହ: 'h', ଡ଼: 'r', ଢ଼: 'rh',
  'ା': 'a', 'ି': 'i', 'ୀ': 'i', 'ୁ': 'u', 'ୂ': 'u', 'ୃ': 'ri', 'େ': 'e', 'ୈ': 'ai',
  'ୋ': 'o', 'ୌ': 'au', 'ଂ': 'n', 'ଁ': 'n', 'ଃ': 'h', '୍': '',
  // Bengali
  অ: 'a', আ: 'aa', ই: 'i', ঈ: 'i', উ: 'u', ঊ: 'u', ঋ: 'ri', এ: 'e', ঐ: 'ai', ও: 'o', ঔ: 'au',
  ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'n', চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh', ঞ: 'n',
  ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n', ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
  প: 'p', ফ: 'ph', ব: 'b', ভ: 'bh', ম: 'm', য: 'y', র: 'r', ল: 'l', শ: 'sh', ষ: 'sh',
  স: 's', হ: 'h', ড়: 'r', ঢ়: 'rh', য়: 'y',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'ai',
  'ো': 'o', 'ৌ': 'au', 'ং': 'n', 'ঁ': 'n', 'ঃ': 'h', '্': '',
};

const DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '୦': '0', '୧': '1', '୨': '2', '୩': '3', '୪': '4', '୫': '5', '୬': '6', '୭': '7', '୮': '8', '୯': '9',
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

/**
 * Latin skeleton of a name, so सुनीता, ସୁନୀତା and "Sunita" can be compared.
 * Vowels are dropped at the end, which absorbs most spelling variants
 * (Sunita / Suneeta / Sunitha) without merging genuinely different names.
 */
export function nameKey(raw: string): string {
  let latin = '';
  for (const char of raw.normalize('NFC').toLowerCase()) {
    latin += LETTERS[char] ?? DIGITS[char] ?? char;
  }
  const letters = latin
    .replace(/[^a-z]+/g, ' ')
    .replace(/(.)\1+/g, '$1')
    .trim();
  return letters
    .split(' ')
    .map((word) => (word.length > 2 ? `${word[0]}${word.slice(1).replace(/[aeiouy]/g, '')}` : word))
    .join(' ');
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  let previous = Array.from({ length: cols }, (_, i) => i);
  for (let i = 1; i < rows; i += 1) {
    const current = [i];
    for (let j = 1; j < cols; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[cols - 1];
}

/** True when two spellings (any script) plausibly name the same person. */
export function sameName(a: string, b: string): boolean {
  const left = nameKey(a);
  const right = nameKey(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const longest = Math.max(left.length, right.length);
  if (longest < 3) return false;
  return 1 - levenshtein(left, right) / longest >= 0.82;
}

const DISTRICT_ALIASES: Record<string, string> = {
  khordha: 'khordha',
  khurda: 'khordha',
  bhubaneswar: 'khordha',
  cuttack: 'cuttack',
  katak: 'cuttack',
  puri: 'puri',
  ganjam: 'ganjam',
  sambalpur: 'sambalpur',
};

function districtKey(value: string): string {
  const clean = value.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  return DISTRICT_ALIASES[clean] ?? clean;
}

function monthsBetween(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/* -------------------------------------------------------------------------- */
/* The checker                                                                */
/* -------------------------------------------------------------------------- */

export type DocumentCheckKnown = { age?: number | null; district?: string | null };

export interface DocCheckInput {
  lang: Lang;
  /** 'unknown' means "no expectation": only readability can be judged. */
  expectedDocId: DocType;
  expectedDocName: string;
  fields: DocFields;
  known: DocumentCheckKnown;
  /** Names accepted earlier in this conversation, keyed by document id. */
  previousNames: Record<string, string>;
  now?: Date;
}

export function checkDocument({
  lang,
  expectedDocId,
  expectedDocName,
  fields,
  known,
  previousNames,
  now = new Date(),
}: DocCheckInput): DocCheckResult {
  const issues: DocIssue[] = [];
  const notes: string[] = [];
  const doc = expectedDocName;
  const detected = fields.document_type;
  const expected = isKnownDocType(expectedDocId) ? expectedDocId : null;

  if (!fields.readable) issues.push('unreadable');
  else if (detected === 'unknown') issues.push('unknown_document');
  else if (expected && detected !== expected) issues.push('wrong_document');

  if (!issues.includes('unreadable') && !issues.includes('wrong_document')) {
    if (expected && NEEDS_DATE.includes(expected) && !parseDate(fields.date)) {
      issues.push('missing_date');
    }
    if (expected && NEEDS_SEAL.includes(expected) && fields.has_seal === false && fields.has_signature === false) {
      issues.push('missing_seal');
    }

    const expiry = parseDate(fields.expiry_date);
    const issued = parseDate(fields.date);
    const maxMonths = expected ? MAX_AGE_MONTHS[expected] : undefined;
    if (expiry && expiry < now) issues.push('expired');
    else if (maxMonths && issued && monthsBetween(issued, now) > maxMonths) issues.push('expired');

    if (fields.name) {
      const differs = Object.values(previousNames).some((other) => !sameName(fields.name ?? '', other));
      if (differs) issues.push('name_differs');
    }

    if (
      typeof known.age === 'number' &&
      typeof fields.age === 'number' &&
      Math.abs(known.age - fields.age) > 1
    ) {
      issues.push('age_differs');
    }

    if (fields.district && known.district && districtKey(fields.district) !== districtKey(known.district)) {
      issues.push('district_differs');
    }
  }

  const status: DocStatus = issues.some((issue) => issue === 'unreadable' || issue === 'wrong_document')
    ? 'red'
    : issues.length > 0
      ? 'amber'
      : 'green';

  if (status === 'green') notes.push(t(lang, 'photo_ok', { doc }));

  for (const issue of issues) {
    switch (issue) {
      case 'unreadable':
        notes.push(t(lang, 'photo_unreadable'));
        break;
      case 'wrong_document':
        notes.push(t(lang, 'photo_wrong_doc', { doc }));
        break;
      case 'unknown_document':
        notes.push(t(lang, 'photo_unknown_doc', { doc }));
        break;
      case 'missing_date':
        notes.push(t(lang, 'photo_missing_date'));
        break;
      case 'missing_seal':
        notes.push(t(lang, 'photo_missing_seal'));
        break;
      case 'expired':
        notes.push(t(lang, 'photo_expired'));
        break;
      case 'name_differs':
        notes.push(t(lang, 'photo_name_differs'));
        break;
      case 'age_differs':
        notes.push(t(lang, 'photo_age_differs', { age: fields.age ?? '' }));
        break;
      case 'district_differs':
        notes.push(t(lang, 'photo_district_differs', { district: fields.district ?? '' }));
        break;
      default:
        break;
    }
  }

  // Always end at the office: a photo check can never be a verification.
  notes.push(t(lang, 'photo_confirm'));

  return { status, issues: [...new Set(issues)], lines: notes, detected };
}

export const STATUS_LABEL: Record<DocStatus, string> = {
  green: 'photo_status_green',
  amber: 'photo_status_amber',
  red: 'photo_status_red',
};
