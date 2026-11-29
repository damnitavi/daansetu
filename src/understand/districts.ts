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
  variants: string[];
}

export const DISTRICTS: District[] = [
  { id: 'Angul', en: 'Angul', hi: 'अंगुल', or: 'ଅନୁଗୋଳ', variants: ['angul', 'anugul', 'अनुगुल', 'ଅନୁଗୁଳ'] },
  { id: 'Balangir', en: 'Balangir', hi: 'बलांगीर', or: 'ବଲାଙ୍ଗୀର', variants: ['balangir', 'bolangir', 'balangiri', 'बोलांगीर'] },
  { id: 'Balasore', en: 'Balasore', hi: 'बालासोर', or: 'ବାଲେଶ୍ୱର', variants: ['balasore', 'baleshwar', 'baleswar', 'बालेश्वर'] },
  { id: 'Bargarh', en: 'Bargarh', hi: 'बरगढ़', or: 'ବରଗଡ଼', variants: ['bargarh', 'baragarh', 'बरगढ'] },
  { id: 'Bhadrak', en: 'Bhadrak', hi: 'भद्रक', or: 'ଭଦ୍ରକ', variants: ['bhadrak', 'bhadrakh'] },
  { id: 'Boudh', en: 'Boudh', hi: 'बौद्ध', or: 'ବୌଦ୍ଧ', variants: ['boudh', 'baudh', 'boudha', 'बौध'] },
  { id: 'Cuttack', en: 'Cuttack', hi: 'कटक', or: 'କଟକ', variants: ['cuttack', 'katak', 'kattak', 'कटक'] },
  { id: 'Deogarh', en: 'Deogarh', hi: 'देवगढ़', or: 'ଦେବଗଡ଼', variants: ['deogarh', 'debagarh', 'देवगढ'] },
  { id: 'Dhenkanal', en: 'Dhenkanal', hi: 'ढेंकानाल', or: 'ଢେଙ୍କାନାଳ', variants: ['dhenkanal', 'dhenkanala', 'dhenkanal'] },
  { id: 'Gajapati', en: 'Gajapati', hi: 'गजपति', or: 'ଗଜପତି', variants: ['gajapati', 'gajpati'] },
  { id: 'Ganjam', en: 'Ganjam', hi: 'गंजाम', or: 'ଗଞ୍ଜାମ', variants: ['ganjam', 'ganjama', 'गंजम'] },
  { id: 'Jagatsinghpur', en: 'Jagatsinghpur', hi: 'जगतसिंहपुर', or: 'ଜଗତସିଂହପୁର', variants: ['jagatsinghpur', 'jagatsinghapur', 'jagatsingpur'] },
  { id: 'Jajpur', en: 'Jajpur', hi: 'जाजपुर', or: 'ଯାଜପୁର', variants: ['jajpur', 'yajpur', 'jajapura'] },
  { id: 'Jharsuguda', en: 'Jharsuguda', hi: 'झारसुगुड़ा', or: 'ଝାରସୁଗୁଡ଼ା', variants: ['jharsuguda', 'jharsugudha', 'jharsugura'] },
  { id: 'Kalahandi', en: 'Kalahandi', hi: 'कालाहांडी', or: 'କଳାହାଣ୍ଡି', variants: ['kalahandi', 'kalahand'] },
  { id: 'Kandhamal', en: 'Kandhamal', hi: 'कंधमाल', or: 'କନ୍ଧମାଳ', variants: ['kandhamal', 'phulbani', 'kandhamala', 'फुलबनी'] },
  { id: 'Kendrapara', en: 'Kendrapara', hi: 'केंद्रपाड़ा', or: 'କେନ୍ଦ୍ରାପଡ଼ା', variants: ['kendrapara', 'kendrapara', 'kendrapada'] },
  { id: 'Kendujhar', en: 'Kendujhar', hi: 'केंदुझर', or: 'କେନ୍ଦୁଝର', variants: ['kendujhar', 'keonjhar', 'kendujhara'] },
  { id: 'Khordha', en: 'Khordha', hi: 'खोरधा', or: 'ଖୋର୍ଦ୍ଧା', variants: ['khordha', 'khurda', 'khorda', 'khorddha', 'खुर्दा'] },
  { id: 'Koraput', en: 'Koraput', hi: 'कोरापुट', or: 'କୋରାପୁଟ', variants: ['koraput', 'koraput'] },
  { id: 'Malkangiri', en: 'Malkangiri', hi: 'मलकानगिरी', or: 'ମାଲକାନଗିରି', variants: ['malkangiri', 'malkanagiri'] },
  { id: 'Mayurbhanj', en: 'Mayurbhanj', hi: 'मयूरभंज', or: 'ମୟୂରଭଞ୍ଜ', variants: ['mayurbhanj', 'mayurabhanj', 'mayurbhanja'] },
  { id: 'Nabarangpur', en: 'Nabarangpur', hi: 'नबरंगपुर', or: 'ନବରଙ୍ଗପୁର', variants: ['nabarangpur', 'nowrangpur', 'nawarangpur', 'nabrangpur'] },
  { id: 'Nayagarh', en: 'Nayagarh', hi: 'नयागढ़', or: 'ନୟାଗଡ଼', variants: ['nayagarh', 'nayagarha', 'नयागढ'] },
  { id: 'Nuapada', en: 'Nuapada', hi: 'नुआपाड़ा', or: 'ନୂଆପଡ଼ା', variants: ['nuapada', 'nuapara', 'nowapada'] },
  { id: 'Puri', en: 'Puri', hi: 'पुरी', or: 'ପୁରୀ', variants: ['puri', 'puri'] },
  { id: 'Rayagada', en: 'Rayagada', hi: 'रायगड़ा', or: 'ରାୟଗଡ଼ା', variants: ['rayagada', 'rayagarha', 'raygada'] },
  { id: 'Sambalpur', en: 'Sambalpur', hi: 'संबलपुर', or: 'ସମ୍ବଲପୁର', variants: ['sambalpur', 'sambhalpur', 'sambalpura'] },
  { id: 'Subarnapur', en: 'Subarnapur', hi: 'सुवर्णपुर', or: 'ସୁବର୍ଣ୍ଣପୁର', variants: ['subarnapur', 'sonepur', 'subernapur', 'sonapur'] },
  { id: 'Sundargarh', en: 'Sundargarh', hi: 'सुंदरगढ़', or: 'ସୁନ୍ଦରଗଡ଼', variants: ['sundargarh', 'sundergarh', 'सुंदरगढ'] },
];

export const DISTRICT_IDS = DISTRICTS.map((d) => d.id);

export function districtById(id: string | null | undefined): District | undefined {
  if (!id) return undefined;
  return DISTRICTS.find((d) => d.id === id);
}
