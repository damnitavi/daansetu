/**
 * Multilingual lexicons. Every list holds native script, romanised spellings and
 * the English words people mix in, so "mere paas bank account hai" and
 * "ମୋ ପାଖରେ bank account ଅଛି" both parse.
 *
 * These are starter lists: extend them from real test recordings.
 */
import type { Lang } from '../i18n';

export const YES_WORDS = [
  'हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'जी हां', 'ठीक है', 'ठीक', 'सही', 'सही है', 'बिल्कुल', 'अच्छा',
  'haan', 'han', 'ha', 'haa', 'ji', 'ji haan', 'theek hai', 'thik hai', 'sahi', 'sahi hai', 'bilkul', 'acha',
  'ହଁ', 'ହାଁ', 'ଠିକ୍ ଅଛି', 'ଠିକ୍', 'ଅଛି', 'ହଉ', 'ha', 'haan', 'thik achhi', 'thik', 'achhi',
  'yes', 'yeah', 'ya', 'yep', 'ok', 'okay', 'right', 'correct', 'true', 'have', 'hai',
];

export const NO_WORDS = [
  'नहीं', 'नही', 'ना', 'न', 'गलत', 'नहीं है', 'बिल्कुल नहीं',
  'nahi', 'nahin', 'na', 'nai', 'galat', 'nahi hai',
  'ନା', 'ନାହିଁ', 'ନାହିଁ ନାହିଁ', 'ଭୁଲ୍', 'na', 'nahin', 'nahi', 'bhul',
  'no', 'nope', 'not', 'wrong', 'never', 'don\'t', 'dont', 'none',
];

/** Digits and number words. Covers the range the questions actually use. */
export const NUMBER_WORDS: Record<string, number> = {
  // English
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  'twenty one': 21, 'twenty two': 22, 'twenty three': 23, 'twenty four': 24, 'twenty five': 25,
  'twenty six': 26, 'twenty seven': 27, 'twenty eight': 28, 'twenty nine': 29,
  'thirty one': 31, 'thirty two': 32, 'thirty three': 33, 'thirty four': 34, 'thirty five': 35,
  'thirty six': 36, 'thirty seven': 37, 'thirty eight': 38, 'thirty nine': 39,
  'forty one': 41, 'forty two': 42, 'forty three': 43, 'forty four': 44, 'forty five': 45,
  'forty six': 46, 'forty seven': 47, 'forty eight': 48, 'forty nine': 49,
  'fifty one': 51, 'fifty two': 52, 'fifty three': 53, 'fifty four': 54, 'fifty five': 55,
  'fifty six': 56, 'fifty seven': 57, 'fifty eight': 58, 'fifty nine': 59,
  'sixty five': 65, 'sixty eight': 68, 'seventy five': 75, 'eighty five': 85,
  // Hindi
  अठारह: 18, अंठारह: 18, उन्नीस: 19, बीस: 20, इक्कीस: 21, बाईस: 22, तेईस: 23,
  चौबीस: 24, पच्चीस: 25, छब्बीस: 26, सत्ताईस: 27, अट्ठाईस: 28, उनतीस: 29,
  तीस: 30, इकतीस: 31, बत्तीस: 32, तैंतीस: 33, चौंतीस: 34, पैंतीस: 35, छत्तीस: 36,
  सैंतीस: 37, अड़तीस: 38, उनतालीस: 39, चालीस: 40, इकतालीस: 41, बयालीस: 42,
  तैंतालीस: 43, चौवालीस: 44, पैंतालीस: 45, छियालीस: 46, सैंतालीस: 47, अड़तालीस: 48,
  उनचास: 49, पचास: 50, साठ: 60, पैंसठ: 65, सत्तर: 70, अस्सी: 80, नब्बे: 90,
  // Hindi romanised
  atharah: 18, unnis: 19, bees: 20, bis: 20, ikkis: 21, pachchis: 25, pachees: 25,
  tees: 30, paintees: 35, chaalis: 40, chalees: 40, pentallis: 45, paintalis: 45,
  pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  // Odia
  ଅଠର: 18, ଅଣ୍ଡେଇଶ: 19, କୋଡ଼ିଏ: 20, ଏକୋଇଶ: 21, ବାଇଶ: 22, ତେଇଶ: 23, ଚବିଶ: 24,
  ପଚିଶ: 25, ଛବିଶ: 26, ସତେଇଶ: 27, ଅଠେଇଶ: 28, ଅଣତିରିଶ: 29, ତିରିଶ: 30, ଏକତିରିଶ: 31,
  ବତିଶ: 32, ତେତିଶ: 33, ଚଉତିରିଶ: 34, ପଇଁତିରିଶ: 35, ଛତିଶ: 36, ସଇଁତିରିଶ: 37,
  ଅଠତିରିଶ: 38, ଅଣଚାଳିଶ: 39, ଚାଳିଶ: 40, ଏକଚାଳିଶ: 41, ବୟାଳିଶ: 42, ତେୟାଳିଶ: 43,
  ଚଉରାଳିଶ: 44, ପଇଁଚାଳିଶ: 45, ଛୟାଳିଶ: 46, ସତଚାଳିଶ: 47, ଅଠଚାଳିଶ: 48, ଅଣଚାଶ: 49,
  ପଚାଶ: 50, ଷାଠିଏ: 60, ସତୁରି: 70, ଅଶୀ: 80, ନବେ: 90,
  // Odia romanised
  kodhie: 20, tirish: 30, chalish: 40, pachash: 50, sathie: 60,
};

export type EventCode = 'DEATH_IN_FAMILY' | 'GIRL_IN_SCHOOL' | 'DISABILITY_ILLNESS';

export const EVENT_KEYWORDS: Record<EventCode, string[]> = {
  DEATH_IN_FAMILY: [
    'गुज़र गए', 'गुजर गए', 'गुज़र', 'मर गए', 'मर गया', 'देहांत', 'निधन', 'विधवा', 'स्वर्गवास', 'पति की मृत्यु',
    'guzar gaye', 'gujar gaye', 'mar gaye', 'mar gaya', 'dehant', 'nidhan', 'widow', 'widowed',
    'husband died', 'passed away', 'death', 'died', 'expired', 'no more',
    'ମୃତ୍ୟୁ', 'ମରିଗଲେ', 'ମରିଗଲା', 'ବିଧବା', 'ଦେହାନ୍ତ', 'ସ୍ୱର୍ଗବାସ', 'ଗତକାଲି ଚାଲିଗଲେ',
  ],
  GIRL_IN_SCHOOL: [
    'बेटी', 'लड़की', 'स्कूल', 'पढ़ाई', 'पढ़ रही', 'कक्षा', 'छात्रा', 'नामांकन',
    'beti', 'ladki', 'school', 'padhai', 'padh rahi', 'class', 'daughter', 'girl', 'studying', 'student', 'college',
    'ଝିଅ', 'ଝିଅଟି', 'ସ୍କୁଲ', 'ପାଠ', 'ପଢ଼ୁଛି', 'ପାଠପଢ଼ା', 'ଶ୍ରେଣୀ', 'ଛାତ୍ରୀ',
  ],
  DISABILITY_ILLNESS: [
    'विकलांग', 'विकलांगता', 'दिव्यांग', 'अपंग', 'बीमार', 'बीमारी', 'अस्वस्थ', 'लकवा', 'दृष्टिहीन',
    'disabled', 'disability', 'handicap', 'handicapped', 'ill', 'illness', 'sick', 'sickness', 'blind', 'polio',
    'ଦିବ୍ୟାଙ୍ଗ', 'ଅକ୍ଷମ', 'ଅସୁସ୍ଥ', 'ବେମାର', 'ବେମାରୀ', 'ପକ୍ଷାଘାତ', 'ଦୃଷ୍ଟିହୀନ',
  ],
};

/** Used on the "which part is wrong?" step. */
export const FACT_KEYWORDS: Record<string, string[]> = {
  age: ['उम्र', 'उमर', 'साल', 'वर्ष', 'age', 'umar', 'saal', 'years', 'ବୟସ', 'ବର୍ଷ'],
  district: ['जिला', 'ज़िला', 'गाँव', 'गांव', 'district', 'jila', 'zila', 'gaon', 'place', 'ଜିଲ୍ଲା', 'ଗାଁ'],
  events: [
    'परिवार', 'पति', 'बेटी', 'बीमारी', 'विकलांग', 'family', 'husband', 'daughter', 'illness', 'disability',
    'ପରିବାର', 'ସ୍ୱାମୀ', 'ଝିଅ', 'ବେମାରୀ',
  ],
};

export const LANG_NAMES: Record<Lang, Record<Lang, string>> = {
  en: { en: 'English', hi: 'Hindi', or: 'Odia' },
  hi: { en: 'अंग्रेज़ी', hi: 'हिंदी', or: 'ओड़िया' },
  or: { en: 'ଇଂରାଜୀ', hi: 'ହିନ୍ଦୀ', or: 'ଓଡ଼ିଆ' },
};
