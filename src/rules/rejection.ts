import raw from './rejection.json';
import type { Lang } from '../i18n';
import { normalize } from '../understand/parsers';

export type RejectionCode =
  | 'MISSING_DOCUMENT'
  | 'NAME_MISMATCH'
  | 'AGE_PROOF_MISSING'
  | 'BANK_NOT_LINKED'
  | 'INCOMPLETE_FORM'
  | 'WRONG_OFFICE'
  | 'OTHER';

export interface RejectionEntry {
  keywords: string[];
  explain: Record<Lang, string>;
  fix: Record<Lang, string>;
}

const TABLE = raw as unknown as Record<string, RejectionEntry>;

export const REJECTION_CODES: RejectionCode[] = [
  'MISSING_DOCUMENT',
  'NAME_MISMATCH',
  'AGE_PROOF_MISSING',
  'BANK_NOT_LINKED',
  'INCOMPLETE_FORM',
  'WRONG_OFFICE',
  'OTHER',
];

export const REJECTION_LABEL_KEY: Record<RejectionCode, string> = {
  MISSING_DOCUMENT: 'rej_missing_document',
  NAME_MISMATCH: 'rej_name_mismatch',
  AGE_PROOF_MISSING: 'rej_age_proof',
  BANK_NOT_LINKED: 'rej_bank_not_linked',
  INCOMPLETE_FORM: 'rej_incomplete_form',
  WRONG_OFFICE: 'rej_wrong_office',
  OTHER: 'rej_other',
};

export function rejectionEntry(code: string): RejectionEntry {
  return TABLE[code] ?? TABLE.OTHER;
}

/** Must be one of the seven known codes; anything else becomes OTHER. */
export function normalizeCode(value: string | null | undefined): RejectionCode {
  const upper = (value ?? '').toUpperCase();
  return (REJECTION_CODES as string[]).includes(upper) ? (upper as RejectionCode) : 'OTHER';
}

export function matchRejectionCode(text: string): RejectionCode | null {
  const norm = normalize(text);
  if (!norm) return null;
  for (const code of REJECTION_CODES) {
    if (code === 'OTHER') continue;
    const entry = TABLE[code];
    if (!entry) continue;
    const hit = entry.keywords.some((keyword) => {
      const needle = normalize(keyword);
      return needle.length > 2 && norm.includes(needle);
    });
    if (hit) return code;
  }
  return null;
}
