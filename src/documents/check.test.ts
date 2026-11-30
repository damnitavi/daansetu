import { describe, expect, it } from 'vitest';
import type { DocFields } from './check';
import { checkDocument, sameName } from './check';

function fields(overrides: Partial<DocFields> = {}): DocFields {
  return {
    document_type: 'death_certificate',
    name: 'Sunita Behera',
    relative_name: null,
    date: '2024-05-10',
    issuing_office: null,
    has_seal: true,
    has_signature: true,
    expiry_date: null,
    age: null,
    district: null,
    readable: true,
    id_number_present: false,
    ...overrides,
  };
}

const base = {
  lang: 'en' as const,
  expectedDocId: 'death_certificate' as const,
  expectedDocName: 'Death certificate',
  known: {},
  previousNames: {},
  now: new Date('2026-11-30T00:00:00'),
};

describe('sameName', () => {
  it('matches the same name across scripts and spellings', () => {
    expect(sameName('सुनीता बेहरा', 'Sunita Behera')).toBe(true);
    expect(sameName('ସୁନୀତା ବେହେରା', 'Sunita Behera')).toBe(true);
    expect(sameName('Sunita', 'Suneeta')).toBe(true);
  });

  it('keeps different names apart', () => {
    expect(sameName('Sunita Behera', 'Ramesh Patel')).toBe(false);
    expect(sameName('', 'Sunita')).toBe(false);
  });
});

describe('checkDocument', () => {
  it('is green for a readable, complete, matching document', () => {
    const result = checkDocument({ ...base, fields: fields() });
    expect(result.status).toBe('green');
    expect(result.issues).toEqual([]);
    expect(result.lines.at(-1)).toContain('office');
  });

  it('is red when the photo shows a different document', () => {
    const result = checkDocument({ ...base, fields: fields({ document_type: 'aadhaar' }) });
    expect(result.status).toBe('red');
    expect(result.issues).toContain('wrong_document');
  });

  it('is red when the photo cannot be read', () => {
    const result = checkDocument({ ...base, fields: fields({ readable: false }) });
    expect(result.status).toBe('red');
    expect(result.issues).toContain('unreadable');
  });

  it('is amber when the date or seal is missing', () => {
    const noDate = checkDocument({ ...base, fields: fields({ date: null }) });
    expect(noDate.status).toBe('amber');
    expect(noDate.issues).toContain('missing_date');

    const noSeal = checkDocument({
      ...base,
      fields: fields({ has_seal: false, has_signature: false }),
    });
    expect(noSeal.issues).toContain('missing_seal');
  });

  it('flags an income certificate older than a year', () => {
    const result = checkDocument({
      ...base,
      expectedDocId: 'income_certificate',
      expectedDocName: 'Income certificate',
      fields: fields({ document_type: 'income_certificate', date: '2024-01-15' }),
    });
    expect(result.issues).toContain('expired');
    expect(result.status).toBe('amber');
  });

  it('flags an age that does not fit the answers', () => {
    const result = checkDocument({
      ...base,
      known: { age: 35 },
      fields: fields({ age: 52 }),
    });
    expect(result.issues).toContain('age_differs');
  });

  it('treats Khurda and Khordha as the same district', () => {
    const result = checkDocument({
      ...base,
      known: { district: 'Khordha' },
      fields: fields({ district: 'Khurda' }),
    });
    expect(result.issues).not.toContain('district_differs');
  });

  it('flags a name that differs from an earlier document', () => {
    const result = checkDocument({
      ...base,
      previousNames: { bank_passbook: 'Sunita Behera' },
      fields: fields({ name: 'Ramesh Patel' }),
    });
    expect(result.issues).toContain('name_differs');
  });
});
