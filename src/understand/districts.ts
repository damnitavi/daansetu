/**
 * The 30 districts of Odisha, with the display name in each launch language and
 * the spellings people actually say or that recognisers return.
 *
 * Adding a district: one object here. Nothing else knows about districts.
 */
export interface District {
  id: string;
  en: string;
  hi: string;
  or: string;
  bn: string;
  variants: string[];
}

export const DISTRICTS: District[] = [
  { id: 'Angul', en: 'Angul', hi: 'अंगुल', or: 'ଅନୁଗୋଳ', bn: 'অঙ্গুল', variants: ['angul', 'anugul', 'अनुगुल', 'ଅନୁଗୁଳ'] },
  { id: 'Balangir', en: 'Balangir', hi: 'बलांगीर', or: 'ବଲାଙ୍ଗୀର', bn: 'বলাঙ্গীর', variants: ['balangir', 'bolangir', 'balangiri', 'बोलांगीर'] },
  { id: 'Balasore', en: 'Balasore', hi: 'बालासोर', or: 'ବାଲେଶ୍ୱର', bn: 'বালেশ্বর', variants: ['balasore', 'baleshwar', 'baleswar', 'बालेश्वर'] },
  { id: 'Bargarh', en: 'Bargarh', hi: 'बरगढ़', or: 'ବରଗଡ଼', bn: 'বরগড়', variants: ['bargarh', 'baragarh', 'बरगढ'] },
  { id: 'Bhadrak', en: 'Bhadrak', hi: 'भद्रक', or: 'ଭଦ୍ରକ', bn: 'ভদ্রক', variants: ['bhadrak', 'bhadrakh'] },
  { id: 'Boudh', en: 'Boudh', hi: 'बौद्ध', or: 'ବୌଦ୍ଧ', bn: 'বৌদ্ধ', variants: ['boudh', 'baudh', 'boudha', 'बौध'] },
  { id: 'Cuttack', en: 'Cuttack', hi: 'कटक', or: 'କଟକ', bn: 'কটক', variants: ['cuttack', 'katak', 'kattak', 'कटक'] },
  { id: 'Deogarh', en: 'Deogarh', hi: 'देवगढ़', or: 'ଦେବଗଡ଼', bn: 'দেবগড়', variants: ['deogarh', 'debagarh', 'देवगढ'] },
  { id: 'Dhenkanal', en: 'Dhenkanal', hi: 'ढेंकानाल', or: 'ଢେଙ୍କାନାଳ', bn: 'ঢেঙ্কানাল', variants: ['dhenkanal', 'dhenkanala', 'dhenkanal'] },
  { id: 'Gajapati', en: 'Gajapati', hi: 'गजपति', or: 'ଗଜପତି', bn: 'গজপতি', variants: ['gajapati', 'gajpati'] },
  { id: 'Ganjam', en: 'Ganjam', hi: 'गंजाम', or: 'ଗଞ୍ଜାମ', bn: 'গঞ্জাম', variants: ['ganjam', 'ganjama', 'गंजम'] },
  { id: 'Jagatsinghpur', en: 'Jagatsinghpur', hi: 'जगतसिंहपुर', or: 'ଜଗତସିଂହପୁର', bn: 'জগৎসিংহপুর', variants: ['jagatsinghpur', 'jagatsinghapur', 'jagatsingpur'] },
  { id: 'Jajpur', en: 'Jajpur', hi: 'जाजपुर', or: 'ଯାଜପୁର', bn: 'যাজপুর', variants: ['jajpur', 'yajpur', 'jajapura'] },
  { id: 'Jharsuguda', en: 'Jharsuguda', hi: 'झारसुगुड़ा', or: 'ଝାରସୁଗୁଡ଼ା', bn: 'ঝাড়সুগুড়া', variants: ['jharsuguda', 'jharsugudha', 'jharsugura'] },
  { id: 'Kalahandi', en: 'Kalahandi', hi: 'कालाहांडी', or: 'କଳାହାଣ୍ଡି', bn: 'কালাহান্ডি', variants: ['kalahandi', 'kalahand'] },
  { id: 'Kandhamal', en: 'Kandhamal', hi: 'कंधमाल', or: 'କନ୍ଧମାଳ', bn: 'কন্ধমাল', variants: ['kandhamal', 'phulbani', 'kandhamala', 'फुलबनी'] },
  { id: 'Kendrapara', en: 'Kendrapara', hi: 'केंद्रपाड़ा', or: 'କେନ୍ଦ୍ରାପଡ଼ା', bn: 'কেন্দ্রাপাড়া', variants: ['kendrapara', 'kendrapara', 'kendrapada'] },
  { id: 'Kendujhar', en: 'Kendujhar', hi: 'केंदुझर', or: 'କେନ୍ଦୁଝର', bn: 'কেন্দুঝর', variants: ['kendujhar', 'keonjhar', 'kendujhara'] },
  { id: 'Khordha', en: 'Khordha', hi: 'खोरधा', or: 'ଖୋର୍ଦ୍ଧା', bn: 'খোর্ধা', variants: ['khordha', 'khurda', 'khorda', 'khorddha', 'खुर्दा'] },
  { id: 'Koraput', en: 'Koraput', hi: 'कोरापुट', or: 'କୋରାପୁଟ', bn: 'কোরাপুট', variants: ['koraput', 'koraput'] },
  { id: 'Malkangiri', en: 'Malkangiri', hi: 'मलकानगिरी', or: 'ମାଲକାନଗିରି', bn: 'মালকানগিরি', variants: ['malkangiri', 'malkanagiri'] },
  { id: 'Mayurbhanj', en: 'Mayurbhanj', hi: 'मयूरभंज', or: 'ମୟୂରଭଞ୍ଜ', bn: 'ময়ূরভঞ্জ', variants: ['mayurbhanj', 'mayurabhanj', 'mayurbhanja'] },
  { id: 'Nabarangpur', en: 'Nabarangpur', hi: 'नबरंगपुर', or: 'ନବରଙ୍ଗପୁର', bn: 'নবরঙ্গপুর', variants: ['nabarangpur', 'nowrangpur', 'nawarangpur', 'nabrangpur'] },
  { id: 'Nayagarh', en: 'Nayagarh', hi: 'नयागढ़', or: 'ନୟାଗଡ଼', bn: 'নয়াগড়', variants: ['nayagarh', 'nayagarha', 'नयागढ'] },
  { id: 'Nuapada', en: 'Nuapada', hi: 'नुआपाड़ा', or: 'ନୂଆପଡ଼ା', bn: 'নুয়াপাড়া', variants: ['nuapada', 'nuapara', 'nowapada'] },
  { id: 'Puri', en: 'Puri', hi: 'पुरी', or: 'ପୁରୀ', bn: 'পুরী', variants: ['puri', 'puri'] },
  { id: 'Rayagada', en: 'Rayagada', hi: 'रायगड़ा', or: 'ରାୟଗଡ଼ା', bn: 'রায়গড়া', variants: ['rayagada', 'rayagarha', 'raygada'] },
  { id: 'Sambalpur', en: 'Sambalpur', hi: 'संबलपुर', or: 'ସମ୍ବଲପୁର', bn: 'সম্বলপুর', variants: ['sambalpur', 'sambhalpur', 'sambalpura'] },
  { id: 'Subarnapur', en: 'Subarnapur', hi: 'सुवर्णपुर', or: 'ସୁବର୍ଣ୍ଣପୁର', bn: 'সুবর্ণপুর', variants: ['subarnapur', 'sonepur', 'subernapur', 'sonapur'] },
  { id: 'Sundargarh', en: 'Sundargarh', hi: 'सुंदरगढ़', or: 'ସୁନ୍ଦରଗଡ଼', bn: 'সুন্দরগড়', variants: ['sundargarh', 'sundergarh', 'सुंदरगढ'] },
];

export const DISTRICT_IDS = DISTRICTS.map((d) => d.id);

export function districtById(id: string | null | undefined): District | undefined {
  if (!id) return undefined;
  return DISTRICTS.find((d) => d.id === id);
}
