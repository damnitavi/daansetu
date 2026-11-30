import type { DocFields } from './check';
import { isKnownDocType } from './check';

/**
 * Keyless fallback for when the photo reader is not configured.
 *
 * The person (or a helper) types the few details printed on the paper. They
 * become the same DocFields the photo path produces, so exactly the same
 * deterministic checks run in check.ts — expiry, seal, district, name across
 * papers. Nothing here claims the paper is genuine, and no ID number is ever
 * asked for or stored.
 */

export interface ManualEntry {
  /** Document id from rules/documents.json, e.g. income_certificate. */
  docId: string;
  /** Issue date as YYYY-MM-DD, straight from the date input. */
  date: string;
  /** Expiry printed on the paper, or '' when the paper shows none. */
  validUntil: string;
  /** One yes/no question in the form: a seal or a signature is visible. */
  hasSeal: boolean;
  name: string;
  district: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function realDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  // JS rolls 2026-02-31 over into March, so compare the parts back.
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** `null` when the date is missing or not a real date: there is nothing to check. */
export function manualFields(entry: ManualEntry): DocFields | null {
  const date = entry.date.trim();
  if (!realDate(date)) return null;

  const validUntil = entry.validUntil.trim();
  const name = entry.name.trim().slice(0, 120);
  const district = entry.district.trim().slice(0, 60);

  return {
    document_type: isKnownDocType(entry.docId) ? entry.docId : 'unknown',
    name: name || null,
    relative_name: null,
    date,
    issuing_office: null,
    // The form asks one question, so both marks carry the same answer: the
    // checker flags a paper only when neither a seal nor a signature is there.
    has_seal: entry.hasSeal,
    has_signature: entry.hasSeal,
    expiry_date: realDate(validUntil) ? validUntil : null,
    age: null,
    district: district || null,
    readable: true,
    id_number_present: false,
  };
}
