/**
 * Multilingual lexicons. Every list holds native script, romanised spellings and
 * the English words people mix in, so "mere paas bank account hai" and
 * "ମୋ ପାଖରେ bank account ଅଛି" both parse.
 *
 * These are starter lists: extend them from real test recordings.
 */
import type { Lang } from '../i18n';

export const YES_WORDS = [
  'हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'जी हां', 'हाँ जी', 'हां जी', 'जी बिल्कुल',
  'ठीक है', 'ठीक', 'सही', 'सही है', 'बिल्कुल', 'बिल्कुल सही', 'सही बात', 'अच्छा', 'चलेगा', 'हो गया', 'मेरे पास है', 'है',
  'haan', 'han', 'ha', 'haa', 'ji', 'ji haan', 'haan ji', 'han ji', 'haanji', 'hanji', 'ji bilkul',
  'theek hai', 'thik hai', 'thik', 'sahi', 'sahi hai', 'bilkul', 'bilkul sahi', 'acha', 'achha', 'chalega', 'mere paas hai', 'paas hai', 'hai',
  'ହଁ', 'ହାଁ', 'ହଁ ହଁ', 'ହଁ ଅଛି', 'ଠିକ୍ ଅଛି', 'ଠିକ ଅଛି', 'ଠିକ୍', 'ଅଛି', 'ହଉ', 'ମୋ ପାଖରେ ଅଛି',
  'thik achhi', 'achhi', 'mo pakhare achhi', 'hau',
  // Bengali
  'হ্যাঁ', 'হ্যা', 'জি', 'জি হ্যাঁ', 'হ্যাঁ জি', 'ঠিক আছে', 'ঠিক', 'সঠিক', 'আছে', 'আমার আছে', 'অবশ্যই', 'চলবে',
  'hyaa', 'hae', 'thik achhe', 'achhe', 'amar achhe',
  'yes', 'yeah', 'yea', 'ya', 'yep', 'yup', 'sure', 'definitely', 'of course', 'ok', 'okay',
  'right', 'correct', 'true', 'affirmative', 'yes please', 'yes i do', 'i do', 'i have', 'it is', 'that is right', 'thats right', 'have',
];

export const NO_WORDS = [
  'नहीं', 'नही', 'ना', 'न', 'गलत', 'नहीं है', 'नही है', 'बिल्कुल नहीं', 'नहीं जी', 'ना जी',
  'मेरे पास नहीं है', 'मेरे पास नहीं', 'कोई नहीं', 'कुछ नहीं', 'नहीं मिला', 'नहीं बना',
  'nahi', 'nahin', 'na', 'nai', 'galat', 'nahi hai', 'nahin hai', 'nahi ji', 'na ji',
  'mere paas nahi', 'mere paas nahi hai', 'paas nahi hai', 'koi nahi', 'kuch nahi', 'bilkul nahi', 'nahi mila', 'nahi bana',
  'ନା', 'ନାହିଁ', 'ନାହିଁ ନାହିଁ', 'ନାହିଁ ନା', 'ଭୁଲ୍', 'ମୋ ପାଖରେ ନାହିଁ', 'କିଛି ନାହିଁ', 'କେହି ନାହିଁ', 'ହୋଇନାହିଁ',
  'nahin', 'bhul', 'nahi na', 'mo pakhare nahin', 'kichi nahin',
  // Bengali
  'না', 'নাহ', 'নেই', 'নয়', 'ভুল', 'আমার নেই', 'কিছু নেই', 'কেউ না', 'হয়নি', 'পাইনি', 'নেই নেই',
  'na', 'nah', 'nei', 'noy', 'bhul', 'amar nei', 'kichu nei', 'hoyni',
  'no', 'nope', 'nah', 'not', 'wrong', 'never', 'don\'t', 'dont', 'do not', 'did not', 'didn\'t', 'didnt',
  'haven\'t', 'havent', 'have not', 'don\'t have', 'dont have', 'do not have', 'i don\'t', 'i do not',
  'none', 'nothing', 'not at all', 'not really', 'negative', 'no way',
];

/** Digits and number words. Covers class (1..12) and age (18..110). */
export const NUMBER_WORDS: Record<string, number> = {
  // English 1..17 + ordinals
  one: 1, first: 1, '1st': 1,
  two: 2, second: 2, '2nd': 2,
  three: 3, third: 3, '3rd': 3,
  four: 4, fourth: 4, '4th': 4,
  five: 5, fifth: 5, '5th': 5,
  six: 6, sixth: 6, '6th': 6,
  seven: 7, seventh: 7, '7th': 7,
  eight: 8, eighth: 8, '8th': 8,
  nine: 9, ninth: 9, '9th': 9,
  ten: 10, tenth: 10, '10th': 10,
  eleven: 11, eleventh: 11, '11th': 11,
  twelve: 12, twelfth: 12, '12th': 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  // English 18..100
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
  'sixty one': 61, 'sixty two': 62, 'sixty three': 63, 'sixty four': 64, 'sixty five': 65,
  'sixty six': 66, 'sixty seven': 67, 'sixty eight': 68, 'sixty nine': 69,
  'seventy one': 71, 'seventy two': 72, 'seventy three': 73, 'seventy four': 74, 'seventy five': 75,
  'seventy six': 76, 'seventy seven': 77, 'seventy eight': 78, 'seventy nine': 79,
  'eighty one': 81, 'eighty two': 82, 'eighty three': 83, 'eighty four': 84, 'eighty five': 85,
  'eighty six': 86, 'eighty seven': 87, 'eighty eight': 88, 'eighty nine': 89,
  // Hindi 1..17 + ordinals
  एक: 1, पहला: 1, पहली: 1, दो: 2, दूसरा: 2, दूसरी: 2, तीन: 3, तीसरा: 3, तीसरी: 3,
  चार: 4, चौथा: 4, चौथी: 4, पाँच: 5, पांच: 5, पाँचवीं: 5, पांचवीं: 5,
  छह: 6, छः: 6, छठी: 6, सात: 7, सातवीं: 7, आठ: 8, आठवीं: 8,
  नौ: 9, नौवीं: 9, दस: 10, दसवीं: 10, ग्यारह: 11, ग्यारहवीं: 11,
  बारह: 12, बारहवीं: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, सोलह: 16, सत्रह: 17,
  // Hindi 18..90
  अठारह: 18, अंठारह: 18, उन्नीस: 19, बीस: 20, इक्कीस: 21, बाईस: 22, तेईस: 23,
  चौबीस: 24, पच्चीस: 25, छब्बीस: 26, सत्ताईस: 27, अट्ठाईस: 28, उनतीस: 29,
  तीस: 30, इकतीस: 31, बत्तीस: 32, तैंतीस: 33, चौंतीस: 34, पैंतीस: 35, छत्तीस: 36,
  सैंतीस: 37, अड़तीस: 38, उनतालीस: 39, चालीस: 40, इकतालीस: 41, बयालीस: 42,
  तैंतालीस: 43, चौवालीस: 44, पैंतालीस: 45, छियालीस: 46, सैंतालीस: 47, अड़तालीस: 48,
  उनचास: 49, पचास: 50, पचपन: 55, साठ: 60, पैंसठ: 65, सत्तर: 70, पचहत्तर: 75, अस्सी: 80, नब्बे: 90,
  // Hindi romanised
  ek: 1, pehli: 1, do: 2, dusri: 2, teen: 3, teesri: 3, char: 4, chauthi: 4,
  paanch: 5, panch: 5, panchvi: 5, chhe: 6, chhathi: 6, saat: 7, saatvi: 7,
  aath: 8, aathvi: 8, nau: 9, nauvi: 9, das: 10, dasvi: 10, gyarah: 11, barah: 12,
  atharah: 18, unnis: 19, bees: 20, bis: 20, ikkis: 21, pachchis: 25, pachees: 25,
  tees: 30, paintees: 35, chaalis: 40, chalees: 40, pentallis: 45, paintalis: 45,
  pachas: 50, pachaas: 50, pachpan: 55, saath: 60, painsath: 65, sattar: 70, assi: 80, nabbe: 90,
  // Odia 1..17
  ଏକ: 1, ଦୁଇ: 2, ତିନି: 3, ଚାରି: 4, ପାଞ୍ଚ: 5, ଛଅ: 6, ସାତ: 7, ଆଠ: 8, ନଅ: 9, ଦଶ: 10,
  ଏଗାର: 11, ବାର: 12, ତେର: 13, ଚଉଦ: 14, ପନ୍ଦର: 15, ଷୋହଳ: 16, ସତର: 17,
  // Odia 18..90
  ଅଠର: 18, ଅଣ୍ଡେଇଶ: 19, କୋଡ଼ିଏ: 20, ଏକୋଇଶ: 21, ବାଇଶ: 22, ତେଇଶ: 23, ଚବିଶ: 24,
  ପଚିଶ: 25, ଛବିଶ: 26, ସତେଇଶ: 27, ଅଠେଇଶ: 28, ଅଣତିରିଶ: 29, ତିରିଶ: 30, ଏକତିରିଶ: 31,
  ବତିଶ: 32, ତେତିଶ: 33, ଚଉତିରିଶ: 34, ପଇଁତିରିଶ: 35, ଛତିଶ: 36, ସଇଁତିରିଶ: 37,
  ଅଠତିରିଶ: 38, ଅଣଚାଳିଶ: 39, ଚାଳିଶ: 40, ଏକଚାଳିଶ: 41, ବୟାଳିଶ: 42, ତେୟାଳିଶ: 43,
  ଚଉରାଳିଶ: 44, ପଇଁଚାଳିଶ: 45, ଛୟାଳିଶ: 46, ସତଚାଳିଶ: 47, ଅଠଚାଳିଶ: 48, ଅଣଚାଶ: 49,
  ପଚାଶ: 50, ଷାଠିଏ: 60, ସତୁରି: 70, ଅଶୀ: 80, ନବେ: 90,
  // Odia romanised
  kodhie: 20, tirish: 30, chalish: 40, pachash: 50, sathie: 60,
  // Bengali 1..17
  এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10,
  এগারো: 11, বারো: 12, তেরো: 13, চোদ্দ: 14, পনেরো: 15, ষোলো: 16, সতেরো: 17,
  // Bengali 18..90
  আঠারো: 18, উনিশ: 19, কুড়ি: 20, একুশ: 21, বাইশ: 22, তেইশ: 23, চব্বিশ: 24,
  পঁচিশ: 25, ছাব্বিশ: 26, সাতাশ: 27, আঠাশ: 28, উনত্রিশ: 29, ত্রিশ: 30,
  একত্রিশ: 31, বত্রিশ: 32, তেত্রিশ: 33, চৌত্রিশ: 34, পঁয়ত্রিশ: 35, ছত্রিশ: 36,
  সাতত্রিশ: 37, আটত্রিশ: 38, উনচল্লিশ: 39, চল্লিশ: 40, একচল্লিশ: 41, বিয়াল্লিশ: 42,
  তেতাল্লিশ: 43, চুয়াল্লিশ: 44, পঁয়তাল্লিশ: 45, ছেচল্লিশ: 46, সাতচল্লিশ: 47,
  আটচল্লিশ: 48, উনপঞ্চাশ: 49, পঞ্চাশ: 50, ষাট: 60, সত্তর: 70, আশি: 80, নব্বই: 90,
};

export type EventCode = 'DEATH_IN_FAMILY' | 'GIRL_IN_SCHOOL' | 'DISABILITY_ILLNESS';

export const EVENT_KEYWORDS: Record<EventCode, string[]> = {
  DEATH_IN_FAMILY: [
    'गुज़र गए', 'गुजर गए', 'गुज़र', 'मर गए', 'मर गया', 'देहांत', 'निधन', 'विधवा', 'बेवा', 'स्वर्गवास',
    'पति की मृत्यु', 'पति नहीं रहे', 'पति की मौत', 'मौत', 'खत्म हो गए', 'चल बसे', 'छोड़कर चले गए', 'नहीं रहे',
    'guzar gaye', 'gujar gaye', 'mar gaye', 'mar gaya', 'dehant', 'nidhan', 'widow', 'widowed', 'widhwa', 'bewa',
    'pati nahi rahe', 'pati ki maut', 'maut', 'khatam ho gaye', 'chal base', 'nahi rahe',
    'husband died', 'passed away', 'passing away', 'death', 'died', 'expired', 'no more', 'deceased', 'demise',
    'lost my husband', 'husband is gone', 'breadwinner', 'funeral',
    'ମୃତ୍ୟୁ', 'ମରିଗଲେ', 'ମରିଗଲା', 'ବିଧବା', 'ଦେହାନ୍ତ', 'ସ୍ୱର୍ଗବାସ', 'ଗତକାଲି ଚାଲିଗଲେ',
    'ସ୍ୱାମୀ ନାହାନ୍ତି', 'ସ୍ୱାମୀ ଚାଲିଗଲେ', 'ଚାଲିଗଲେ', 'swami nahanti', 'swami chaligale', 'mrutyu', 'bidhaba',
    // Bengali
    'মৃত্যু', 'মারা গেছে', 'মারা গেছেন', 'বিধবা', 'বিধবা ভাতা', 'স্বামী মারা গেছেন', 'স্বামী নেই', 'স্বামী গত হয়েছেন', 'চলে গেছেন', 'দেহান্ত', 'প্রয়াত',
    'swami mara gechen', 'bidhoba', 'mrityu', 'mara geche',
  ],
  GIRL_IN_SCHOOL: [
    'बेटी', 'बच्ची', 'लड़की', 'स्कूल', 'पढ़ाई', 'पढ़ रही', 'पढ़ती', 'कक्षा', 'छात्रा', 'छात्रवृत्ति', 'स्कॉलरशिप', 'दाखिला', 'नामांकन',
    'beti', 'bacchi', 'ladki', 'school', 'padhai', 'padh rahi', 'padhti', 'class', 'kaksha', 'standard', 'grade',
    'daughter', 'girl', 'studying', 'study', 'studies', 'student', 'college', 'schooling', 'education', 'scholarship',
    'ଝିଅ', 'ଝିଅଟି', 'ସ୍କୁଲ', 'ପାଠ', 'ପଢ଼ୁଛି', 'ପାଠପଢ଼ା', 'ଶ୍ରେଣୀ', 'ଛାତ୍ରୀ', 'ବୃତ୍ତି', 'ଛାତ୍ରବୃତ୍ତି',
    'jhia', 'padhuchi', 'patha',
    // Bengali
    'মেয়ে', 'কন্যা', 'কন্যাশ্রী', 'ছাত্রী', 'স্কুল', 'স্কুলে যায়', 'পড়াশোনা', 'পড়ছে', 'ক্লাস', 'শ্রেণী', 'বৃত্তি', 'ছাত্রবৃত্তি',
    'meye', 'konnya', 'chhatri', 'porashona', 'porche',
  ],
  DISABILITY_ILLNESS: [
    'विकलांग', 'विकलांगता', 'दिव्यांग', 'अपंग', 'अपाहिज', 'निःशक्त', 'बीमार', 'बीमारी', 'अस्वस्थ', 'तबीयत',
    'इलाज', 'दवाई', 'अस्पताल', 'ऑपरेशन', 'लकवा', 'दृष्टिहीन', 'अंधा', 'बहरा', 'गूंगा', 'कैंसर', 'किडनी', 'टीबी', 'मानसिक',
    'viklang', 'divyang', 'apahij', 'bimar', 'bimari', 'tabiyat', 'ilaaj', 'ilaj', 'dawai', 'aspatal', 'lakwa',
    'disabled', 'disability', 'handicap', 'handicapped', 'differently abled', 'special needs',
    'ill', 'illness', 'sick', 'sickness', 'blind', 'deaf', 'mute', 'polio', 'paralysis', 'paralyzed',
    'cancer', 'kidney', 'tuberculosis', 'bedridden', 'chronic', 'medical', 'treatment', 'hospital', 'surgery', 'wheelchair',
    'ଦିବ୍ୟାଙ୍ଗ', 'ଅକ୍ଷମ', 'ଅସୁସ୍ଥ', 'ବେମାର', 'ବେମାରୀ', 'ପକ୍ଷାଘାତ', 'ଦୃଷ୍ଟିହୀନ', 'ରୋଗ', 'ରୋଗୀ', 'ଚିକିତ୍ସା', 'ଔଷଧ', 'ଡାକ୍ତରଖାନା',
    'dibyanga', 'asustha', 'bemari', 'roga', 'chikitsa',
    // Bengali
    'প্রতিবন্ধী', 'বিকলাঙ্গ', 'দিব্যাঙ্গ', 'অসুস্থ', 'রোগ', 'রোগী', 'চিকিৎসা', 'হাসপাতাল', 'অপারেশন', 'পক্ষাঘাত',
    'অন্ধ', 'বধির', 'বোবা', 'ক্যান্সার', 'কিডনি', 'যক্ষ্মা', 'মানসিক',
    'protibondhi', 'bikalango', 'osustho', 'rog', 'chikitsha', 'haspataal',
  ],
};

/** Used on the "which part is wrong?" step. */
export const FACT_KEYWORDS: Record<string, string[]> = {
  age: ['उम्र', 'उमर', 'साल', 'वर्ष', 'age', 'umar', 'saal', 'years', 'old', 'ବୟସ', 'ବର୍ଷ', 'বয়স', 'বছর'],
  district: ['जिला', 'ज़िला', 'गाँव', 'गांव', 'शहर', 'district', 'jila', 'zila', 'gaon', 'place', 'city', 'town', 'ଜିଲ୍ଲା', 'ଗାଁ', 'জেলা', 'গ্রাম'],
  events: [
    'परिवार', 'पति', 'बेटी', 'बीमारी', 'विकलांग', 'family', 'husband', 'daughter', 'illness', 'disability', 'event', 'situation',
    'ପରିବାର', 'ସ୍ୱାମୀ', 'ଝିଅ', 'ବେମାରୀ', 'পরিবার', 'স্বামী', 'মেয়ে', 'রোগ',
  ],
};

export const LANG_NAMES: Record<Lang, Record<Lang, string>> = {
  en: { en: 'English', hi: 'Hindi', or: 'Odia', bn: 'Bengali' },
  hi: { en: 'अंग्रेज़ी', hi: 'हिंदी', or: 'ओड़िया', bn: 'बांग्ला' },
  or: { en: 'ଇଂରାଜୀ', hi: 'ହିନ୍ଦୀ', or: 'ଓଡ଼ିଆ', bn: 'ବାଂଲା' },
  bn: { en: 'ইংরেজি', hi: 'হিন্দি', or: 'ওড়িয়া', bn: 'বাংলা' },
};
