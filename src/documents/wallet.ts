import type { Lang } from '../i18n';
import { t } from '../i18n';
import { docName } from '../utils/checklist';
import type { DocCheckResult, DocFields, DocumentCheckKnown } from './check';
import { checkDocument, isDocFields, isKnownDocType } from './check';

/**
 * The document wallet: copies a person chooses to keep ON THEIR OWN PHONE.
 *
 * Nothing here touches a server. The photo is downscaled before it is stored,
 * and the record holds only the fields the checker already showed on screen —
 * never an ID number, because DocFields has no such field.
 *
 * "Check again" re-runs the same deterministic checks from check.ts on the
 * saved details, so an income certificate that goes stale while it sits in the
 * wallet turns amber on its own. It can never become a claim that a paper is
 * genuine: every result still ends with the office reminder.
 */

export const WALLET_DB = 'daansetu.wallet';
export const WALLET_STORE = 'docs';
/** Enough papers for one family, small enough for a low-end phone. */
export const WALLET_LIMIT = 24;
/** A data URL longer than this means the thumbnail was not downscaled. */
const MAX_THUMB_CHARS = 1_200_000;

export interface WalletDoc {
  id: string;
  /** Document id from rules/documents.json, e.g. death_certificate. */
  docId: string;
  /** Localised label at the time it was saved (fallback for a missing key). */
  docLabel: string;
  savedAt: string;
  checkedAt: string;
  fields: DocFields;
  /** Names accepted in this session, so cross-document checks still work. */
  prevNames: Record<string, string>;
  /** Downscaled JPEG data URL. Local only. */
  thumb: string;
}

export interface WalletInput {
  docId: string;
  docLabel: string;
  fields: DocFields;
  prevNames: Record<string, string>;
  thumb: string;
}

export interface WalletStore {
  all(): Promise<WalletDoc[]>;
  put(doc: WalletDoc): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry === 'string' && entry.length <= 120) out[key] = entry;
  }
  return out;
}

/** A stored record is only trusted if every field it needs is the right type. */
export function isWalletDoc(value: unknown): value is WalletDoc {
  if (!value || typeof value !== 'object') return false;
  const doc = value as Record<string, unknown>;
  return (
    typeof doc.id === 'string' &&
    doc.id.length > 0 &&
    typeof doc.docId === 'string' &&
    typeof doc.docLabel === 'string' &&
    typeof doc.savedAt === 'string' &&
    !Number.isNaN(Date.parse(doc.savedAt)) &&
    typeof doc.checkedAt === 'string' &&
    !Number.isNaN(Date.parse(doc.checkedAt)) &&
    isDocFields(doc.fields) &&
    typeof doc.thumb === 'string' &&
    doc.thumb.startsWith('data:image/') &&
    doc.thumb.length <= MAX_THUMB_CHARS &&
    (!doc.prevNames || typeof doc.prevNames === 'object')
  );
}

function normalise(raw: unknown): WalletDoc | null {
  if (!isWalletDoc(raw)) return null;
  return { ...raw, prevNames: asStringRecord(raw.prevNames) };
}

export function sortNewestFirst(docs: WalletDoc[]): WalletDoc[] {
  return [...docs].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
}

/* -------------------------------------------------------------------------- */
/* Re-checking a saved paper                                                  */
/* -------------------------------------------------------------------------- */

export function recheckWalletDoc(
  doc: WalletDoc,
  known: DocumentCheckKnown,
  lang: Lang,
  now = new Date(),
): DocCheckResult {
  return checkDocument({
    lang,
    expectedDocId: isKnownDocType(doc.docId) ? doc.docId : 'unknown',
    // Name it in the language on screen now, not the one it was saved in.
    expectedDocName: docName(doc.docId, lang) || doc.docLabel,
    fields: doc.fields,
    known,
    previousNames: doc.prevNames,
    now,
  });
}

export function walletSummary(
  docs: WalletDoc[],
  known: DocumentCheckKnown,
  lang: Lang,
  now = new Date(),
): string {
  const results = docs.map((doc) => recheckWalletDoc(doc, known, lang, now));
  const ok = results.filter((result) => result.status === 'green').length;
  return t(lang, 'wallet_summary', { n: docs.length, ok, look: results.length - ok });
}

/* -------------------------------------------------------------------------- */
/* Stores                                                                     */
/* -------------------------------------------------------------------------- */

/** In-memory store: used when IndexedDB is blocked, and by the tests. */
export function memoryStore(seed: WalletDoc[] = []): WalletStore {
  const rows = new Map<string, WalletDoc>(seed.map((doc) => [doc.id, doc]));
  return {
    all: async () => [...rows.values()],
    put: async (doc) => {
      rows.set(doc.id, doc);
    },
    remove: async (id) => {
      rows.delete(id);
    },
    clear: async () => {
      rows.clear();
    },
  };
}

function requestResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('idb_request_failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('idb_transaction_failed'));
    tx.onabort = () => reject(tx.error ?? new Error('idb_transaction_aborted'));
  });
}

/** IndexedDB store. Rejects when storage is unavailable, so callers can fall back. */
export function indexedDbStore(): Promise<WalletStore> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no_indexeddb'));
      return;
    }
    let open: IDBOpenDBRequest;
    try {
      open = indexedDB.open(WALLET_DB, 1);
    } catch (error) {
      reject(error);
      return;
    }
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(WALLET_STORE)) {
        db.createObjectStore(WALLET_STORE, { keyPath: 'id' });
      }
    };
    open.onerror = () => reject(open.error ?? new Error('idb_open_failed'));
    open.onblocked = () => reject(new Error('idb_blocked'));
    open.onsuccess = () => {
      const db = open.result;
      // A newer tab is upgrading: let it, this tab keeps working from memory.
      db.onversionchange = () => db.close();
      resolve({
        all: async () => {
          const tx = db.transaction(WALLET_STORE, 'readonly');
          const rows = await requestResult(tx.objectStore(WALLET_STORE).getAll());
          return Array.isArray(rows) ? (rows as WalletDoc[]) : [];
        },
        put: async (doc) => {
          const tx = db.transaction(WALLET_STORE, 'readwrite');
          tx.objectStore(WALLET_STORE).put(doc);
          await transactionDone(tx);
        },
        remove: async (id) => {
          const tx = db.transaction(WALLET_STORE, 'readwrite');
          tx.objectStore(WALLET_STORE).delete(id);
          await transactionDone(tx);
        },
        clear: async () => {
          const tx = db.transaction(WALLET_STORE, 'readwrite');
          tx.objectStore(WALLET_STORE).clear();
          await transactionDone(tx);
        },
      });
    };
  });
}

/* -------------------------------------------------------------------------- */
/* The wallet                                                                 */
/* -------------------------------------------------------------------------- */

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class Wallet {
  constructor(private readonly store: WalletStore) {}

  /** Newest first; unreadable records are dropped rather than shown. */
  async list(): Promise<WalletDoc[]> {
    const rows = await this.store.all();
    const valid = rows.map(normalise).filter((doc): doc is WalletDoc => doc !== null);
    return sortNewestFirst(valid);
  }

  async save(input: WalletInput, now = new Date()): Promise<WalletDoc> {
    if (!input.thumb.startsWith('data:image/') || input.thumb.length > MAX_THUMB_CHARS) {
      throw new Error('bad_thumbnail');
    }
    const doc: WalletDoc = {
      id: newId(),
      docId: input.docId.slice(0, 80),
      docLabel: input.docLabel.slice(0, 120),
      savedAt: now.toISOString(),
      checkedAt: now.toISOString(),
      fields: input.fields,
      prevNames: asStringRecord(input.prevNames),
      thumb: input.thumb,
    };
    // Keep the newest WALLET_LIMIT papers; drop the oldest first.
    const existing = await this.list();
    if (existing.length >= WALLET_LIMIT) {
      for (const old of existing.slice(WALLET_LIMIT - 1)) await this.store.remove(old.id);
    }
    await this.store.put(doc);
    return doc;
  }

  /** Record that the checks were run today, so the list can say when. */
  async touch(id: string, now = new Date()): Promise<void> {
    const rows = await this.store.all();
    const found = rows.map(normalise).find((doc) => doc?.id === id);
    if (!found) return;
    await this.store.put({ ...found, checkedAt: now.toISOString() });
  }

  async remove(id: string): Promise<void> {
    await this.store.remove(id);
  }

  async clear(): Promise<void> {
    await this.store.clear();
  }
}

let cached: Promise<Wallet> | null = null;

/** One wallet per tab. Falls back to memory when the browser blocks storage. */
export function openWallet(): Promise<Wallet> {
  if (!cached) {
    cached = indexedDbStore()
      .then((store) => new Wallet(store))
      .catch(() => new Wallet(memoryStore()));
  }
  return cached;
}

/** Tests only: forget the memoised wallet between cases. */
export function resetWalletCache(): void {
  cached = null;
}

/** Localised short date for a saved paper. */
export function savedOn(iso: string, lang: Lang): string {
  const locale =
    lang === 'hi' ? 'hi-IN' : lang === 'or' ? 'or-IN' : lang === 'bn' ? 'bn-IN' : 'en-IN';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return t(lang, 'wallet_saved_on', {
    date: date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
  });
}
