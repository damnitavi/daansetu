import { describe, expect, it } from 'vitest';
import type { DocFields } from './check';
import { docName } from '../utils/checklist';
import { checkDocument } from './check';
import {
  WALLET_LIMIT,
  Wallet,
  isWalletDoc,
  memoryStore,
  recheckWalletDoc,
  savedOn,
  sortNewestFirst,
  walletSummary,
} from './wallet';
import type { WalletDoc } from './wallet';

const THUMB = 'data:image/jpeg;base64,AAAA';

function fields(overrides: Partial<DocFields> = {}): DocFields {
  return {
    document_type: 'death_certificate',
    name: 'Sunita Das',
    relative_name: 'Ramesh Das',
    date: '2024-03-11',
    issuing_office: 'Gram Panchayat',
    has_seal: true,
    has_signature: true,
    expiry_date: null,
    age: null,
    district: 'Khordha',
    readable: true,
    id_number_present: false,
    ...overrides,
  };
}

function record(overrides: Partial<WalletDoc> = {}): WalletDoc {
  return {
    id: 'doc-1',
    docId: 'death_certificate',
    docLabel: 'Death certificate',
    savedAt: '2026-01-02T10:00:00.000Z',
    checkedAt: '2026-01-02T10:00:00.000Z',
    fields: fields(),
    prevNames: {},
    thumb: THUMB,
    ...overrides,
  };
}

describe('wallet storage', () => {
  it('saves a paper and lists it newest first', async () => {
    const wallet = new Wallet(memoryStore());
    await wallet.save(
      {
        docId: 'death_certificate',
        docLabel: 'Death certificate',
        fields: fields(),
        prevNames: {},
        thumb: THUMB,
      },
      new Date('2026-01-01T10:00:00.000Z'),
    );
    const later = await wallet.save(
      {
        docId: 'income_certificate',
        docLabel: 'Income certificate',
        fields: fields({ document_type: 'income_certificate' }),
        prevNames: {},
        thumb: THUMB,
      },
      new Date('2026-02-01T10:00:00.000Z'),
    );

    const list = await wallet.list();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(later.id);
    expect(list[0].docId).toBe('income_certificate');
  });

  it('refuses a thumbnail that is not an image', async () => {
    const wallet = new Wallet(memoryStore());
    await expect(
      wallet.save({
        docId: 'aadhaar',
        docLabel: 'Aadhaar',
        fields: fields(),
        prevNames: {},
        thumb: 'javascript:alert(1)',
      }),
    ).rejects.toThrow('bad_thumbnail');
  });

  it('drops corrupted records instead of showing them', async () => {
    const store = memoryStore();
    await store.put(record());
    // A torn write from another tab: the shape is wrong, the id is not.
    await store.put({ id: 'broken', docId: 'aadhaar', thumb: 'nope' } as unknown as WalletDoc);

    const list = await new Wallet(store).list();
    expect(list.map((doc) => doc.id)).toEqual(['doc-1']);
  });

  it('keeps only the newest papers when the wallet is full', async () => {
    const wallet = new Wallet(memoryStore());
    for (let index = 0; index < WALLET_LIMIT + 3; index += 1) {
      await wallet.save(
        {
          docId: 'aadhaar',
          docLabel: `Paper ${index}`,
          fields: fields({ document_type: 'aadhaar' }),
          prevNames: {},
          thumb: THUMB,
        },
        new Date(2026, 0, 1 + index),
      );
    }
    const list = await wallet.list();
    expect(list).toHaveLength(WALLET_LIMIT);
    expect(list[0].docLabel).toBe(`Paper ${WALLET_LIMIT + 2}`);
    expect(list.some((doc) => doc.docLabel === 'Paper 0')).toBe(false);
  });

  it('removes one paper and can clear the wallet', async () => {
    const wallet = new Wallet(memoryStore([record(), record({ id: 'doc-2' })]));
    await wallet.remove('doc-1');
    expect((await wallet.list()).map((doc) => doc.id)).toEqual(['doc-2']);
    await wallet.clear();
    expect(await wallet.list()).toEqual([]);
  });

  it('records when a paper was last checked', async () => {
    const wallet = new Wallet(memoryStore([record()]));
    await wallet.touch('doc-1', new Date('2026-03-03T09:00:00.000Z'));
    const [doc] = await wallet.list();
    expect(doc.checkedAt).toBe('2026-03-03T09:00:00.000Z');
  });
});

describe('re-checking a saved paper', () => {
  it('still reports a readable, complete paper as green', () => {
    const result = recheckWalletDoc(record(), {}, 'en', new Date('2026-01-10T00:00:00.000Z'));
    expect(result.status).toBe('green');
    expect(result.issues).toEqual([]);
    // Even a green result ends at the office, never at "verified".
    expect(result.lines.at(-1)).toContain('confirm at the office');
  });

  it('turns an old income certificate amber while it sits in the wallet', () => {
    const doc = record({
      docId: 'income_certificate',
      docLabel: 'Income certificate',
      savedAt: '2025-01-05T00:00:00.000Z',
      fields: fields({ document_type: 'income_certificate', date: '2025-01-05' }),
    });
    const result = recheckWalletDoc(doc, {}, 'en', new Date('2026-06-01T00:00:00.000Z'));
    expect(result.issues).toContain('expired');
    expect(result.status).toBe('amber');
  });

  it('keeps the same answer as the live check for the same fields', () => {
    const doc = record();
    const live = checkDocument({
      lang: 'hi',
      expectedDocId: 'death_certificate',
      expectedDocName: docName('death_certificate', 'hi'),
      fields: doc.fields,
      known: {},
      previousNames: {},
      now: new Date('2026-02-02T00:00:00.000Z'),
    });
    const saved = recheckWalletDoc(doc, {}, 'hi', new Date('2026-02-02T00:00:00.000Z'));
    expect(saved).toEqual(live);
  });

  it('summarises the list for reading aloud', () => {
    const good = record();
    const stale = record({
      id: 'doc-2',
      docId: 'income_certificate',
      docLabel: 'Income certificate',
      fields: fields({ document_type: 'income_certificate', date: '2024-01-05' }),
    });
    const summary = walletSummary([good, stale], {}, 'en', new Date('2026-06-01T00:00:00.000Z'));
    expect(summary).toContain('2 papers saved');
    expect(summary).toContain('1 look right');
    expect(summary).toContain('1 need a look');
  });
});

describe('wallet helpers', () => {
  it('validates a full record and rejects a missing thumb', () => {
    expect(isWalletDoc(record())).toBe(true);
    const { thumb: _thumb, ...rest } = record();
    expect(isWalletDoc(rest)).toBe(false);
  });

  it('sorts newest first without mutating the input', () => {
    const older = record({ id: 'old', savedAt: '2025-01-01T00:00:00.000Z' });
    const newer = record({ id: 'new', savedAt: '2026-01-01T00:00:00.000Z' });
    const input = [older, newer];
    expect(sortNewestFirst(input).map((doc) => doc.id)).toEqual(['new', 'old']);
    expect(input.map((doc) => doc.id)).toEqual(['old', 'new']);
  });

  it('formats the saved date in the chosen language', () => {
    expect(savedOn('2026-01-02T10:00:00.000Z', 'en')).toContain('Saved on');
    expect(savedOn('2026-01-02T10:00:00.000Z', 'hi')).toContain('सेव');
    expect(savedOn('not a date', 'en')).toBe('');
  });
});
