import type { Condition } from './engine';
import type { Lang } from '../i18n';

/**
 * Reason templates. A reason is only ever built from a condition that actually
 * passed, so the app never states a fact the user did not give.
 */
const PH: Record<Lang, string> = { en: '{value}', hi: '{value}', or: '{value}', bn: '{value}' };

type Builder = (condition: Condition, lang: Lang) => string;

const REASONS: Record<string, Builder> = {
  'age>>=': (c, lang) => {
    const value = String(c.value);
    if (lang === 'hi') return `आपकी उम्र ${value} साल या अधिक है`;
    if (lang === 'or') return `ଆପଣଙ୍କ ବୟସ ${value} ବର୍ଷ କିମ୍ବା ଅଧିକ`;
    if (lang === 'bn') return `আপনার বয়স ${value} বছর বা তার বেশি`;
    return `you are ${value} or older`;
  },
  'age><=': (c, lang) => {
    const value = String(c.value);
    if (lang === 'hi') return `आपकी उम्र ${value} साल या कम है`;
    if (lang === 'or') return `ଆପଣଙ୍କ ବୟସ ${value} ବର୍ଷ କିମ୍ବା କମ୍`;
    if (lang === 'bn') return `আপনার বয়স ${value} বছর বা তার কম`;
    return `you are ${value} or younger`;
  },
  'district>in': (c, lang) => {
    if (c.value === 'ALL_WB') {
      if (lang === 'hi') return 'आप पश्चिम बंगाल में रहते हैं';
      if (lang === 'or') return 'ଆପଣ ପଶ୍ଚିମବଙ୍ଗରେ ରୁହନ୍ତି';
      if (lang === 'bn') return 'আপনি পশ্চিমবঙ্গে থাকেন';
      return 'you live in West Bengal';
    }
    if (c.value === 'ALL_ODISHA') {
      if (lang === 'hi') return 'आप ओडिशा में रहते हैं';
      if (lang === 'or') return 'ଆପଣ ଓଡ଼ିଶାରେ ରୁହନ୍ତି';
      if (lang === 'bn') return 'আপনি ওড়িশায় থাকেন';
      return 'you live in Odisha';
    }
    if (lang === 'hi') return 'आप भारत में रहते हैं';
    if (lang === 'or') return 'ଆପଣ ଭାରତରେ ରୁହନ୍ତି';
    if (lang === 'bn') return 'আপনি ভারতে থাকেন';
    return 'you live in India';
  },
  'has_bank_account>==': (_c, lang) => {
    if (lang === 'hi') return 'आपका बैंक खाता है';
    if (lang === 'or') return 'ଆପଣଙ୍କର ବ୍ୟାଙ୍କ ଖାତା ଅଛି';
    if (lang === 'bn') return 'আপনার ব্যাঙ্ক অ্যাকাউন্ট আছে';
    return 'you have a bank account';
  },
  'daughter_in_school>==': (_c, lang) => {
    if (lang === 'hi') return 'आपकी बेटी स्कूल में पढ़ती है';
    if (lang === 'or') return 'ଆପଣଙ୍କ ଝିଅ ସ୍କୁଲରେ ପଢ଼ୁଛି';
    if (lang === 'bn') return 'আপনার মেয়ে স্কুলে পড়ছে';
    return 'your daughter is studying in school';
  },
  'daughter_class><=': (c, lang) => {
    const value = String(c.value);
    if (lang === 'hi') return `वह कक्षा ${value} या उससे नीचे पढ़ती है`;
    if (lang === 'or') return `ସେ ${value} ଶ୍ରେଣୀ କିମ୍ବା ତଳେ ପଢ଼ୁଛି`;
    if (lang === 'bn') return `সে ${value} শ্রেণী বা তার নিচে পড়ছে`;
    return `she is in class ${value} or below`;
  },
  'daughter_class>>=': (c, lang) => {
    const value = String(c.value);
    if (lang === 'hi') return `वह कक्षा ${value} या उससे ऊपर पढ़ती है`;
    if (lang === 'or') return `ସେ ${value} ଶ୍ରେଣୀ କିମ୍ବା ଉପରେ ପଢ଼ୁଛି`;
    if (lang === 'bn') return `সে ${value} শ্রেণী বা তার উপরে পড়ছে`;
    return `she is in class ${value} or above`;
  },
  'has_disability_cert>==': (_c, lang) => {
    if (lang === 'hi') return 'परिवार में विकलांगता प्रमाण पत्र है';
    if (lang === 'or') return 'ପରିବାରରେ ଦିବ୍ୟାଙ୍ଗତା ପ୍ରମାଣପତ୍ର ଅଛି';
    if (lang === 'bn') return 'পরিবারে প্রতিবন্ধী সার্টিফিকেট আছে';
    return 'the family has a disability certificate';
  },
};

export function reasonFor(condition: Condition, lang: Lang): string {
  const key = `${condition.fact}>${condition.op}`;
  const builder = REASONS[key];
  if (builder) return builder(condition, lang).replace('{value}', String(condition.value));
  if (lang === 'hi') return 'आपकी जानकारी इन शर्तों से मिलती है';
  if (lang === 'or') return 'ଆପଣଙ୍କ ସୂଚନା ଏହି ସର୍ତ୍ତ ସହ ମେଳ ଖାଉଛି';
  if (lang === 'bn') return 'আপনার তথ্য এই শর্তগুলির সাথে মিলেছে';
  return 'your details match this scheme';
}

/** The "you will need ..." line for a soft condition that is not satisfied. */
const NOTES: Record<string, Record<Lang, string>> = {
  has_bank_account: {
    en: 'You will need a bank account. It can be opened at any bank.',
    hi: 'आपको बैंक खाता चाहिए। कोई भी बैंक में खाता खुल सकता है।',
    or: 'ଆପଣଙ୍କୁ ବ୍ୟାଙ୍କ ଖାତା ଦରକାର। ଯେକୌଣସି ବ୍ୟାଙ୍କରେ ଖାତା ଖୋଲାଯାଇପାରିବ।',
    bn: 'আপনার ব্যাঙ্ক অ্যাকাউন্ট লাগবে। যেকোনো ব্যাঙ্কে খোলা যায়।',
  },
  has_disability_cert: {
    en: 'You will need a disability certificate from the district medical board.',
    hi: 'आपको ज़िला चिकित्सा बोर्ड से विकलांगता प्रमाण पत्र चाहिए।',
    or: 'ଆପଣଙ୍କୁ ଜିଲ୍ଲା ଡାକ୍ତରୀ ବୋର୍ଡରୁ ଦିବ୍ୟାଙ୍ଗତା ପ୍ରମାଣପତ୍ର ଦରକାର।',
    bn: 'আপনার জেলা মেডিকেল বোর্ড থেকে প্রতিবন্ধী সার্টিফিকেট লাগবে।',
  },
};

export function noteFor(condition: Condition, lang: Lang): string {
  const note = NOTES[condition.fact];
  if (note) return note[lang];
  if (lang === 'hi') return 'कार्यालय में कुछ और कागज़ माँगे जा सकते हैं।';
  if (lang === 'or') return 'ଅଫିସରେ ଆଉ କିଛି କାଗଜ ମାଗିପାରେ।';
  if (lang === 'bn') return 'অফিসে আরও কিছু কাগজ চাইতে পারে।';
  return 'The office may ask for one more paper.';
}

/** Join reasons into a spoken list: "a, b and c". */
export function joinReasons(reasons: string[], lang: Lang): string {
  if (reasons.length === 0) return '';
  if (reasons.length === 1) return reasons[0];
  const and = lang === 'hi' ? 'और' : lang === 'or' ? 'ଏବଂ' : lang === 'bn' ? 'এবং' : 'and';
  return `${reasons.slice(0, -1).join(', ')} ${and} ${reasons[reasons.length - 1]}`;
}

export const PLACEHOLDER_VALUE = PH.en;
