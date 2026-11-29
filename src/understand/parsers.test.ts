import { describe, expect, it } from 'vitest';
import {
  detectScriptLang,
  normalize,
  parseDistrict,
  parseNumber,
  parseYesNo,
  shouldOfferLanguageSwitch,
} from './parsers';

describe('normalize', () => {
  it('keeps Indic combining marks', () => {
    expect(normalize('हाँ')).toBe('हाँ');
    expect(normalize('ଠିକ୍ ଅଛି')).toContain('ଠିକ୍');
  });

  it('maps Devanagari and Odia digits to Latin', () => {
    expect(normalize('४५')).toBe('45');
    expect(normalize('୪୫')).toBe('45');
  });

  it('drops zero-width characters and punctuation', () => {
    expect(normalize('haan\u200b, ji!')).toBe('haan ji');
  });
});

describe('parseNumber (age)', () => {
  const cases: [string, number][] = [
    ['45', 45],
    ['मेरी उम्र 45 है', 45],
    ['ମୋ ବୟସ 45', 45],
    ['forty five', 45],
    ['meri umar 45 saal hai', 45],
    ['पैंतालीस', 45],
    ['पचास साल', 50],
  ];

  it.each(cases)('%s -> %i', (text, expected) => {
    expect(parseNumber(text, 18, 110)).toBe(expected);
  });

  it('rejects values outside the range', () => {
    expect(parseNumber('5000', 18, 110)).toBeNull();
    expect(parseNumber('5', 18, 110)).toBeNull();
    expect(parseNumber('कोई नहीं', 18, 110)).toBeNull();
  });

  it('accepts a class number in the class range', () => {
    expect(parseNumber('class 8', 1, 12)).toBe(8);
    expect(parseNumber('fifth', 1, 12)).toBe(5);
    expect(parseNumber('आठवीं', 1, 12)).toBe(8);
    expect(parseNumber('पाँच', 1, 12)).toBe(5);
  });
});

describe('parseYesNo', () => {
  const yes = ['हाँ', 'हां', 'haan', 'ji', 'ହଁ', 'ଠିକ୍ ଅଛି', 'yes', 'sure', 'mere paas hai'];
  const no = [
    'nahi',
    'नहीं',
    'नही',
    'ନାହିଁ',
    'no',
    'mere paas bank account nahi hai',
    "I don't have a bank account",
    'नहीं है',
  ];

  it.each(yes)('%s -> yes', (text) => {
    expect(parseYesNo(text)).toBe('yes');
  });

  it.each(no)('%s -> no', (text) => {
    expect(parseYesNo(text)).toBe('no');
  });

  it('treats a contradictory answer as unparsed', () => {
    expect(parseYesNo('haan nahi')).toBeNull();
    expect(parseYesNo('')).toBeNull();
  });
});

describe('parseDistrict', () => {
  const khordha = ['Khurda', 'Khorda', 'Khordha', 'खोरधा', 'ଖୋର୍ଦ୍ଧା'];

  it.each(khordha)('%s -> Khordha', (text) => {
    expect(parseDistrict(text)?.district.id).toBe('Khordha');
  });

  it('matches two spellings of the same district', () => {
    expect(parseDistrict('Balasore')?.district.id).toBe('Balasore');
    expect(parseDistrict('Baleshwar')?.district.id).toBe('Balasore');
  });

  it('finds a district inside a sentence', () => {
    expect(parseDistrict('main Khordha mein rehti hoon')?.district.id).toBe('Khordha');
    expect(parseDistrict('আমি কলকাতায় থাকি')?.district.id).toBe('Kolkata');
    expect(parseDistrict('হাওড়া')?.district.id).toBe('Howrah');
    expect(parseDistrict('খোর্ধা')?.district.id).toBe('Khordha');
  });

  it('marks a near miss as weak so it can be read back', () => {
    const match = parseDistrict('khordh');
    expect(match?.district.id).toBe('Khordha');
    expect(match?.weak).toBe(true);
  });

  it('returns null for something that is not a district', () => {
    expect(parseDistrict('delhi')).toBeNull();
  });
});

describe('script detection', () => {
  it('classifies each script', () => {
    expect(detectScriptLang('मैं खोरधा में रहती हूँ')).toBe('hi');
    expect(detectScriptLang('ମୁଁ ଖୋର୍ଦ୍ଧାରେ ରୁହେ')).toBe('or');
    expect(detectScriptLang('I live in Khordha')).toBe('en');
    expect(detectScriptLang('45')).toBeNull();
  });

  it('offers a switch only when the other script dominates', () => {
    expect(shouldOfferLanguageSwitch('ମୁଁ ଓଡ଼ିଆ କୁହେ', 'hi')).toBe('or');
    expect(shouldOfferLanguageSwitch('ମୁଁ ଓଡ଼ିଆ କୁହେ', 'or')).toBeNull();
    expect(shouldOfferLanguageSwitch('हाँ जी', 'hi')).toBeNull();
  });
});
