import { describe, expect, it } from 'vitest';
import { checkDocument } from './check';
import { manualFields } from './manual';

const BASE = {
  docId: 'income_certificate',
  date: '2026-01-15',
  validUntil: '',
  hasSeal: true,
  name: '',
  district: '',
};

const NOW = new Date('2026-11-30T00:00:00');

describe('manualFields', () => {
  it('turns typed details into the checker fields', () => {
    const fields = manualFields({
      ...BASE,
      name: '  Sunita Behera ',
      district: 'Khordha',
      validUntil: '2026-12-31',
    });
    expect(fields).not.toBeNull();
    expect(fields?.document_type).toBe('income_certificate');
    expect(fields?.date).toBe('2026-01-15');
    expect(fields?.expiry_date).toBe('2026-12-31');
    expect(fields?.name).toBe('Sunita Behera');
    expect(fields?.district).toBe('Khordha');
    expect(fields?.readable).toBe(true);
    expect(fields?.id_number_present).toBe(false);
  });

  it('leaves blank optional values out instead of inventing them', () => {
    const fields = manualFields(BASE);
    expect(fields?.name).toBeNull();
    expect(fields?.district).toBeNull();
    expect(fields?.expiry_date).toBeNull();
    expect(fields?.issuing_office).toBeNull();
  });

  it('returns null when there is no usable date to check', () => {
    expect(manualFields({ ...BASE, date: '' })).toBeNull();
    expect(manualFields({ ...BASE, date: '15/01/2026' })).toBeNull();
    expect(manualFields({ ...BASE, date: '2026-02-31' })).toBeNull();
  });

  it('keeps an unknown document id as unknown', () => {
    const fields = manualFields({ ...BASE, docId: 'not_a_paper' });
    expect(fields?.document_type).toBe('unknown');
  });

  it('runs the same expiry rule a photo would', () => {
    const fields = manualFields({ ...BASE, date: '2024-01-15' });
    const result = checkDocument({
      lang: 'en',
      expectedDocId: 'income_certificate',
      expectedDocName: 'income certificate',
      fields: fields!,
      known: {},
      previousNames: {},
      now: NOW,
    });
    expect(result.issues).toContain('expired');
    expect(result.status).toBe('amber');
  });

  it('passes a fresh paper that shows a seal', () => {
    const fields = manualFields({ ...BASE, date: '2026-10-01' });
    const result = checkDocument({
      lang: 'en',
      expectedDocId: 'income_certificate',
      expectedDocName: 'income certificate',
      fields: fields!,
      known: {},
      previousNames: {},
      now: NOW,
    });
    expect(result.issues).toEqual([]);
    expect(result.status).toBe('green');
  });

  it('flags a paper with no seal or signature', () => {
    const fields = manualFields({ ...BASE, date: '2026-10-01', hasSeal: false });
    const result = checkDocument({
      lang: 'en',
      expectedDocId: 'income_certificate',
      expectedDocName: 'income certificate',
      fields: fields!,
      known: {},
      previousNames: {},
      now: NOW,
    });
    expect(result.issues).toContain('missing_seal');
  });

  it('still compares the district with what the person told us', () => {
    const fields = manualFields({ ...BASE, date: '2026-10-01', district: 'Cuttack' });
    const result = checkDocument({
      lang: 'en',
      expectedDocId: 'income_certificate',
      expectedDocName: 'income certificate',
      fields: fields!,
      known: { district: 'Puri' },
      previousNames: {},
      now: NOW,
    });
    expect(result.issues).toContain('district_differs');
  });
});
