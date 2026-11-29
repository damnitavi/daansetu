/**
 * The 30 districts of Odisha, with the display name in each launch language and
 * the spellings people actually say or that recognisers return.
 *
 * Adding a district: one object here. Nothing else knows about districts.
 */
export type StateCode = 'OD' | 'WB';

export interface District {
  id: string;
  state: StateCode;
  en: string;
  hi: string;
  or: string;
  bn: string;
  variants: string[];
}

export const DISTRICTS: District[] = [
  { id: 'Angul', state: 'OD', en: 'Angul', hi: 'अंगुल', or: 'ଅନୁଗୋଳ', bn: 'অঙ্গুল', variants: ['angul', 'anugul', 'अनुगुल', 'ଅନୁଗୁଳ'] },
  { id: 'Balangir', state: 'OD', en: 'Balangir', hi: 'बलांगीर', or: 'ବଲାଙ୍ଗୀର', bn: 'বলাঙ্গীর', variants: ['balangir', 'bolangir', 'balangiri', 'बोलांगीर'] },
  { id: 'Balasore', state: 'OD', en: 'Balasore', hi: 'बालासोर', or: 'ବାଲେଶ୍ୱର', bn: 'বালেশ্বর', variants: ['balasore', 'baleshwar', 'baleswar', 'बालेश्वर'] },
  { id: 'Bargarh', state: 'OD', en: 'Bargarh', hi: 'बरगढ़', or: 'ବରଗଡ଼', bn: 'বরগড়', variants: ['bargarh', 'baragarh', 'बरगढ'] },
  { id: 'Bhadrak', state: 'OD', en: 'Bhadrak', hi: 'भद्रक', or: 'ଭଦ୍ରକ', bn: 'ভদ্রক', variants: ['bhadrak', 'bhadrakh'] },
  { id: 'Boudh', state: 'OD', en: 'Boudh', hi: 'बौद्ध', or: 'ବୌଦ୍ଧ', bn: 'বৌদ্ধ', variants: ['boudh', 'baudh', 'boudha', 'बौध'] },
  { id: 'Cuttack', state: 'OD', en: 'Cuttack', hi: 'कटक', or: 'କଟକ', bn: 'কটক', variants: ['cuttack', 'katak', 'kattak', 'कटक'] },
  { id: 'Deogarh', state: 'OD', en: 'Deogarh', hi: 'देवगढ़', or: 'ଦେବଗଡ଼', bn: 'দেবগড়', variants: ['deogarh', 'debagarh', 'देवगढ'] },
  { id: 'Dhenkanal', state: 'OD', en: 'Dhenkanal', hi: 'ढेंकानाल', or: 'ଢେଙ୍କାନାଳ', bn: 'ঢেঙ্কানাল', variants: ['dhenkanal', 'dhenkanala', 'dhenkanal'] },
  { id: 'Gajapati', state: 'OD', en: 'Gajapati', hi: 'गजपति', or: 'ଗଜପତି', bn: 'গজপতি', variants: ['gajapati', 'gajpati'] },
  { id: 'Ganjam', state: 'OD', en: 'Ganjam', hi: 'गंजाम', or: 'ଗଞ୍ଜାମ', bn: 'গঞ্জাম', variants: ['ganjam', 'ganjama', 'गंजम'] },
  { id: 'Jagatsinghpur', state: 'OD', en: 'Jagatsinghpur', hi: 'जगतसिंहपुर', or: 'ଜଗତସିଂହପୁର', bn: 'জগৎসিংহপুর', variants: ['jagatsinghpur', 'jagatsinghapur', 'jagatsingpur'] },
  { id: 'Jajpur', state: 'OD', en: 'Jajpur', hi: 'जाजपुर', or: 'ଯାଜପୁର', bn: 'যাজপুর', variants: ['jajpur', 'yajpur', 'jajapura'] },
  { id: 'Jharsuguda', state: 'OD', en: 'Jharsuguda', hi: 'झारसुगुड़ा', or: 'ଝାରସୁଗୁଡ଼ା', bn: 'ঝাড়সুগুড়া', variants: ['jharsuguda', 'jharsugudha', 'jharsugura'] },
  { id: 'Kalahandi', state: 'OD', en: 'Kalahandi', hi: 'कालाहांडी', or: 'କଳାହାଣ୍ଡି', bn: 'কালাহান্ডি', variants: ['kalahandi', 'kalahand'] },
  { id: 'Kandhamal', state: 'OD', en: 'Kandhamal', hi: 'कंधमाल', or: 'କନ୍ଧମାଳ', bn: 'কন্ধমাল', variants: ['kandhamal', 'phulbani', 'kandhamala', 'फुलबनी'] },
  { id: 'Kendrapara', state: 'OD', en: 'Kendrapara', hi: 'केंद्रपाड़ा', or: 'କେନ୍ଦ୍ରାପଡ଼ା', bn: 'কেন্দ্রাপাড়া', variants: ['kendrapara', 'kendrapara', 'kendrapada'] },
  { id: 'Kendujhar', state: 'OD', en: 'Kendujhar', hi: 'केंदुझर', or: 'କେନ୍ଦୁଝର', bn: 'কেন্দুঝর', variants: ['kendujhar', 'keonjhar', 'kendujhara'] },
  { id: 'Khordha', state: 'OD', en: 'Khordha', hi: 'खोरधा', or: 'ଖୋର୍ଦ୍ଧା', bn: 'খোর্ধা', variants: ['khordha', 'khurda', 'khorda', 'khorddha', 'खुर्दा'] },
  { id: 'Koraput', state: 'OD', en: 'Koraput', hi: 'कोरापुट', or: 'କୋରାପୁଟ', bn: 'কোরাপুট', variants: ['koraput', 'koraput'] },
  { id: 'Malkangiri', state: 'OD', en: 'Malkangiri', hi: 'मलकानगिरी', or: 'ମାଲକାନଗିରି', bn: 'মালকানগিরি', variants: ['malkangiri', 'malkanagiri'] },
  { id: 'Mayurbhanj', state: 'OD', en: 'Mayurbhanj', hi: 'मयूरभंज', or: 'ମୟୂରଭଞ୍ଜ', bn: 'ময়ূরভঞ্জ', variants: ['mayurbhanj', 'mayurabhanj', 'mayurbhanja'] },
  { id: 'Nabarangpur', state: 'OD', en: 'Nabarangpur', hi: 'नबरंगपुर', or: 'ନବରଙ୍ଗପୁର', bn: 'নবরঙ্গপুর', variants: ['nabarangpur', 'nowrangpur', 'nawarangpur', 'nabrangpur'] },
  { id: 'Nayagarh', state: 'OD', en: 'Nayagarh', hi: 'नयागढ़', or: 'ନୟାଗଡ଼', bn: 'নয়াগড়', variants: ['nayagarh', 'nayagarha', 'नयागढ'] },
  { id: 'Nuapada', state: 'OD', en: 'Nuapada', hi: 'नुआपाड़ा', or: 'ନୂଆପଡ଼ା', bn: 'নুয়াপাড়া', variants: ['nuapada', 'nuapara', 'nowapada'] },
  { id: 'Puri', state: 'OD', en: 'Puri', hi: 'पुरी', or: 'ପୁରୀ', bn: 'পুরী', variants: ['puri', 'puri'] },
  { id: 'Rayagada', state: 'OD', en: 'Rayagada', hi: 'रायगड़ा', or: 'ରାୟଗଡ଼ା', bn: 'রায়গড়া', variants: ['rayagada', 'rayagarha', 'raygada'] },
  { id: 'Sambalpur', state: 'OD', en: 'Sambalpur', hi: 'संबलपुर', or: 'ସମ୍ବଲପୁର', bn: 'সম্বলপুর', variants: ['sambalpur', 'sambhalpur', 'sambalpura'] },
  { id: 'Subarnapur', state: 'OD', en: 'Subarnapur', hi: 'सुवर्णपुर', or: 'ସୁବର୍ଣ୍ଣପୁର', bn: 'সুবর্ণপুর', variants: ['subarnapur', 'sonepur', 'subernapur', 'sonapur'] },
  { id: 'Sundargarh', state: 'OD', en: 'Sundargarh', hi: 'सुंदरगढ़', or: 'ସୁନ୍ଦରଗଡ଼', bn: 'সুন্দরগড়', variants: ['sundargarh', 'sundergarh', 'सुंदरगढ'] },
  // West Bengal districts & major places
  { id: 'Kolkata', state: 'WB', en: 'Kolkata', hi: 'कोलकाता', or: 'କୋଲକାତା', bn: 'কলকাতা', variants: ['kolkata', 'calcutta', 'কলকাতায়', 'কলকাতার', 'কলিকাতা'] },
  { id: 'Howrah', state: 'WB', en: 'Howrah', hi: 'हावड़ा', or: 'ହାୱଡ଼ା', bn: 'হাওড়া', variants: ['howrah', 'haora', 'হাওড়ায়', 'হাওড়ার'] },
  { id: 'North 24 Parganas', state: 'WB', en: 'North 24 Parganas', hi: 'उत्तर 24 परगना', or: 'ଉତ୍ତର ୨୪ ପରଗନା', bn: 'উত্তর ২৪ পরগনা', variants: ['north 24 parganas', 'barasat', 'barrackpore', 'বারাসাত', 'ব্যারাকপুর', 'বসিরহাট', 'বনগাঁ', 'উত্তর চব্বিশ পরগনা'] },
  { id: 'South 24 Parganas', state: 'WB', en: 'South 24 Parganas', hi: 'दक्षिण 24 परगना', or: 'ଦକ୍ଷିଣ ୨୪ ପରଗନା', bn: 'দক্ষিণ ২৪ পরগনা', variants: ['south 24 parganas', 'alipore', 'baruipur', 'sonarpur', 'diamond harbour', 'বারুইপুর', 'সোনারপুর', 'আলিপুর', 'দক্ষিণ চব্বিশ পরগনা'] },
  { id: 'Hooghly', state: 'WB', en: 'Hooghly', hi: 'हुगली', or: 'ହୁଗୁଳି', bn: 'হুগলি', variants: ['hooghly', 'hugli', 'chinsurah', 'serampore', 'chandannagar', 'শ্রীরামপুর', 'চুঁচুড়া', 'চন্দননগর'] },
  { id: 'Nadia', state: 'WB', en: 'Nadia', hi: 'नदिया', or: 'ନଦିଆ', bn: 'নদিয়া', variants: ['nadia', 'nadiya', 'krishnanagar', 'kalyani', 'ranaghat', 'কৃষ্ণনগর', 'কল্যাণী', 'রানাঘাট'] },
  { id: 'Purba Bardhaman', state: 'WB', en: 'Purba Bardhaman', hi: 'पूर्व बर्धमान', or: 'ପୂର୍ବ ବର୍ଦ୍ଧମାନ', bn: 'পূর্ব বর্ধমান', variants: ['bardhaman', 'burdwan', 'purba bardhaman', 'katwa', 'kalna', 'বর্ধমান', 'কাটোয়া', 'কালনা'] },
  { id: 'Paschim Bardhaman', state: 'WB', en: 'Paschim Bardhaman', hi: 'पश्चिम बर्धमान', or: 'ପଶ୍ଚିମ ବର୍ଦ୍ଧମାନ', bn: 'পশ্চিম বর্ধমান', variants: ['paschim bardhaman', 'asansol', 'durgapur', 'আসানসোল', 'দুর্গাপুর'] },
  { id: 'Murshidabad', state: 'WB', en: 'Murshidabad', hi: 'मुर्शिदाबाद', or: 'ମୁର୍ଶିଦାବାଦ', bn: 'মুর্শিদাবাদ', variants: ['murshidabad', 'berhampore', 'baharampur', 'বহরমপুর'] },
  { id: 'Malda', state: 'WB', en: 'Malda', hi: 'मालदा', or: 'ମାଲଦା', bn: 'মালদা', variants: ['malda', 'maldah', 'english bazar', 'মালদহ'] },
  { id: 'Purba Medinipur', state: 'WB', en: 'Purba Medinipur', hi: 'पूर्व मेदिनीपुर', or: 'ପୂର୍ବ ମେଦିନୀପୁର', bn: 'পূর্ব মেদিনীপুর', variants: ['purba medinipur', 'tamluk', 'haldia', 'contai', 'kanthi', 'তমলুক', 'হলদিয়া', 'কাঁথি', 'মেদিনীপুর'] },
  { id: 'Paschim Medinipur', state: 'WB', en: 'Paschim Medinipur', hi: 'पश्चिम मेदिनीपुर', or: 'ପଶ୍ଚିମ ମେଦିନୀପୁର', bn: 'পশ্চিম মেদিনীপুর', variants: ['paschim medinipur', 'midnapore', 'medinipur', 'kharagpur', 'খড়গপুর', 'ঘাটাল'] },
  { id: 'Bankura', state: 'WB', en: 'Bankura', hi: 'बांकुड़ा', or: 'ବାଙ୍କୁଡ଼ା', bn: 'বাঁকুড়া', variants: ['bankura', 'bishnupur', 'বাঁকুড়ায়', 'বিষ্ণুপুর'] },
  { id: 'Birbhum', state: 'WB', en: 'Birbhum', hi: 'बीरभूम', or: 'ବୀରଭୂମ', bn: 'বীরভূম', variants: ['birbhum', 'suri', 'bolpur', 'shantiniketan', 'সিউড়ি', 'বোলপুর', 'শান্তিনিকেতন'] },
  { id: 'Purulia', state: 'WB', en: 'Purulia', hi: 'पुरुलिया', or: 'ପୁରୁଲିଆ', bn: 'পুরুলিয়া', variants: ['purulia', 'puruliya'] },
  { id: 'Darjeeling', state: 'WB', en: 'Darjeeling', hi: 'दार्जिलिंग', or: 'ଦାର୍ଜିଲିଂ', bn: 'দার্জিলিং', variants: ['darjeeling', 'siliguri', 'শিলিগুড়ি', 'কার্শিয়াং'] },
  { id: 'Kalimpong', state: 'WB', en: 'Kalimpong', hi: 'कालिम्पोंग', or: 'କାଲିମପୋଙ୍ଗ', bn: 'কালিম্পং', variants: ['kalimpong'] },
  { id: 'Jalpaiguri', state: 'WB', en: 'Jalpaiguri', hi: 'जलपाईगुड़ी', or: 'ଜଲପାଇଗୁଡ଼ି', bn: 'জলপাইগুড়ি', variants: ['jalpaiguri'] },
  { id: 'Alipurduar', state: 'WB', en: 'Alipurduar', hi: 'अलीपुरद्वार', or: 'ଅଲିପୁରଦୁଆର', bn: 'আলিপুরদুয়ার', variants: ['alipurduar'] },
  { id: 'Cooch Behar', state: 'WB', en: 'Cooch Behar', hi: 'कूचबिहार', or: 'କୁଚବିହାର', bn: 'কোচবিহার', variants: ['cooch behar', 'coochbehar', 'kochbihar', 'কোচবিহার'] },
  { id: 'Uttar Dinajpur', state: 'WB', en: 'Uttar Dinajpur', hi: 'उत्तर दिनाजपुर', or: 'ଉତ୍ତର ଦିନାଜପୁର', bn: 'উত্তর দিনাজপুর', variants: ['uttar dinajpur', 'raiganj', 'islampur', 'রায়গঞ্জ', 'ইসলামপুর', 'দিনাজপুর'] },
  { id: 'Dakshin Dinajpur', state: 'WB', en: 'Dakshin Dinajpur', hi: 'दक्षिण दिनाजपुर', or: 'ଦକ୍ଷିଣ ଦିନାଜପୁର', bn: 'দক্ষিণ দিনাজপুর', variants: ['dakshin dinajpur', 'balurghat', 'বালুরঘাট'] },
  { id: 'Jhargram', state: 'WB', en: 'Jhargram', hi: 'झाड़ग्राम', or: 'ଝାଡ଼ଗ୍ରାମ', bn: 'ঝাড়গ্রাম', variants: ['jhargram'] },
];

export const DISTRICT_IDS = DISTRICTS.map((d) => d.id);

export function districtById(id: string | null | undefined): District | undefined {
  if (!id) return undefined;
  return DISTRICTS.find((d) => d.id === id);
}
