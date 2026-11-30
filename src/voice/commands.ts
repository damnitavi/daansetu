import type { Lang } from '../i18n';
import { normalize } from '../understand/parsers';

/**
 * Voice commands. Every action in the app has a spoken form in Hindi, Odia,
 * English and romanised Hinglish/Odia, so a person who cannot read or tap can
 * still drive the whole screen.
 *
 * Matching is whole-phrase on normalised text (lowercase, punctuation removed,
 * Devanagari/Odia digits mapped, combining marks kept).
 */
export type VoiceAction =
  | 'repeat'
  | 'stop'
  | 'share'
  | 'print'
  | 'read'
  | 'restart'
  | 'rejection'
  | 'back'
  | 'continue'
  | 'helper'
  | 'tracker'
  | 'next_family'
  | 'diagnostics'
  | 'language'
  | 'dont_know'
  | 'something_else'
  | 'wallet'
  | 'save_doc'
  | 'scan';

export interface CommandMatch {
  action: VoiceAction;
  /** Present when the same sentence also named a language. */
  lang?: Lang;
}

const ACTION_WORDS: Record<VoiceAction, string[]> = {
  repeat: [
    'repeat', 'repeat please', 'say that again', 'say again', 'pardon', 'once more', 'again please', 'again',
    'phir se bolo', 'phir bolo', 'phir se kaho', 'ek baar aur', 'dobara', 'kya bola', 'kya kaha',
    'दोहराओ', 'दोबारा', 'फिर से बोलो', 'फिर बोलो', 'एक बार और', 'फिर से कहो',
    'ପୁଣି କୁହ', 'ପୁଣି ଶୁଣାଅ', 'ଦୋହରାଅ', 'ଆଉ ଥରେ କୁହ',
  ],
  stop: [
    'stop', 'stop talking', 'be quiet', 'quiet', 'shut up', 'cancel', 'ruko', 'band karo', 'bandh karo', 'bas', 'rehne do',
    'रुको', 'बंद करो', 'चुप रहो', 'रहने दो',
    'ଅଟକ', 'ବନ୍ଦ କର', 'ଚୁପ ରୁହ',
  ],
  share: [
    'share', 'share it', 'send on whatsapp', 'whatsapp', 'send it', 'forward',
    'bhejo', 'share karo', 'whatsapp par bhejo', 'साझा करो', 'व्हाट्सऐप पर भेजो', 'भेजो',
    'ବାଣ୍ଟ', 'ହ୍ୱାଟସଆପରେ ପଠାଅ', 'ପଠାଅ',
  ],
  print: [
    'print', 'print it', 'save as pdf', 'save pdf', 'pdf', 'chhapo', 'print karo',
    'प्रिंट', 'प्रिंट करो', 'छापो', 'पीडीएफ',
    'ପ୍ରିଣ୍ଟ', 'ପ୍ରିଣ୍ଟ କର', 'ଛାପ', 'ପିଡିଏଫ',
  ],
  read: [
    'read aloud', 'read it out', 'read it', 'read out', 'read', 'sunao', 'padhkar sunao', 'bol kar sunao', 'padho',
    'पढ़कर सुनाओ', 'पढ़ो', 'सुनाओ', 'पढ़ के सुनाओ',
    'ପଢ଼ି ଶୁଣାଅ', 'ଶୁଣାଅ',
  ],
  restart: [
    'start again', 'restart', 'start over', 'start fresh', 'reset', 'new family',
    'shuru se', 'phir se shuru', 'naye sire se', 'dobara shuru', 'फिर से शुरू', 'नए सिरे से', 'दोबारा शुरू', 'शुरू से',
    'ପୁଣି ଆରମ୍ଭ', 'ନୂଆରୁ ଆରମ୍ଭ', 'ପୁଣି ଶୁରୁ',
  ],
  rejection: [
    'my application was rejected', 'application rejected', 'form rejected', 'rejected', 'rejection', 'rejection help',
    'rad ho gaya', 'radd ho gaya', 'application rad', 'cancel ho gaya', 'form radd', 'naam kat gaya',
    'मेरा आवेदन रद्द हुआ', 'आवेदन रद्द', 'रद्द', 'अस्वीकार', 'नाम कट गया',
    'ମୋ ଆବେଦନ ରଦ୍ଦ ହେଲା', 'ଆବେଦନ ରଦ୍ଦ', 'ରଦ୍ଦ', 'ନାମଞ୍ଜୁର',
  ],
  back: [
    'go back', 'back', 'return', 'previous', 'peeche', 'peeche jao', 'wapas', 'wapas jao', 'pichla',
    'पीछे', 'वापस', 'लौटो', 'पीछे जाओ',
    'ପଛକୁ', 'ଫେର', 'ଫେରନ୍ତୁ',
  ],
  continue: [
    'continue', 'next', 'next step', 'go ahead', 'move on', 'proceed', 'aage', 'aage badho', 'aage chalo', 'agla', 'chalo',
    'आगे', 'आगे बढ़ो', 'आगे चलो', 'अगला',
    'ଆଗକୁ', 'ଆଗକୁ ବଢ଼', 'ପରବର୍ତ୍ତୀ',
  ],
  helper: [
    'helper mode', 'helper', 'sahayak mode', 'सहायक मोड', 'सहायक', 'ସହାୟକ ମୋଡ', 'ସହାୟକ',
  ],
  tracker: [
    'families helped', 'family list', 'tracker', 'how many families', 'kitne parivar',
    'परिवार सूची', 'कितने परिवार', 'ପରିବାର ତାଲିକା', 'କେତେ ପରିବାର',
  ],
  next_family: [
    'next family', 'another family', 'agla parivar', 'अगला परिवार', 'ପରବର୍ତ୍ତୀ ପରିବାର',
  ],
  diagnostics: [
    'voice check', 'diagnostics', 'test voice', 'test the microphone', 'mic test', 'check mic',
    'आवाज़ जाँच', 'आवाज़ की जाँच', 'माइक जाँच', 'ସ୍ୱର ଯାଞ୍ଚ', 'ମାଇକ ଯାଞ୍ଚ',
  ],
  language: [
    'change language', 'switch language', 'language', 'bhasha badlo', 'bhasha',
    'भाषा बदलो', 'भाषा', 'ଭାଷା ବଦଳାଅ', 'ଭାଷା',
  ],
  dont_know: [
    'i do not know', 'i dont know', 'dont know', 'do not know', 'not sure', 'no idea', 'no clue', 'cant say', 'can not say',
    'pata nahi', 'pata nahi hai', 'nahi pata', 'malum nahi', 'maloom nahi', 'yaad nahi',
    'मुझे नहीं पता', 'पता नहीं', 'मालूम नहीं', 'याद नहीं',
    'ମୁଁ ଜାଣି ନାହିଁ', 'ଜଣା ନାହିଁ', 'ମୋତେ ଜଣା ନାହିଁ',
  ],
  wallet: [
    'my documents', 'saved documents', 'show my documents', 'my papers', 'my saved papers', 'document wallet', 'wallet',
    'mere documents', 'mere kagaz', 'save kiye kagaz', 'mera wallet',
    'मेरे कागज़', 'सेव किए कागज़', 'मेरे दस्तावेज़', 'मेरा बटुआ',
    'ମୋ କାଗଜ', 'ସେଭ୍ କରିଥିବା କାଗଜ', 'ମୋ ଦସ୍ତାବେଜ',
  ],
  scan: [
    'scan a paper', 'scan a document', 'scan document', 'scan paper', 'scan', 'take a photo of a paper',
    'kagaz scan karo', 'scan karo',
    'कागज़ स्कैन करो', 'स्कैन करो',
    'କାଗଜ ସ୍କାନ୍ କର', 'ସ୍କାନ୍ କର',
  ],
  save_doc: [
    'save this', 'save it', 'save document', 'save this paper', 'save the paper', 'save on my phone', 'keep a copy', 'save',
    'isko save karo', 'save karo', 'is kagaz ko save karo', 'phone mein rakh',
    'इसे सेव करो', 'सेव करो', 'कागज़ सेव करो', 'फ़ोन में रखो',
    'ଏହା ସେଭ୍ କର', 'ସେଭ୍ କର', 'କାଗଜ ସେଭ୍ କର', 'ଫୋନରେ ରଖ',
  ],
  something_else: [
    'something else', 'something else happened', 'another problem', 'different problem', 'other problem', 'none of these',
    'koi aur', 'kuch aur', 'kuch alag', 'दूसरी बात', 'कुछ और', 'कोई और', 'कुछ अलग', 'ଆଉ କିଛି', 'ଅନ୍ୟ କିଛି',
  ],
};

const LANGUAGE_WORDS: Record<Lang, string[]> = {
  hi: ['hindi', 'हिन्दी', 'हिंदी', 'हिंदी में', 'hindi mein', 'हिंदी भाषा', 'হিন্দি'],
  or: ['odia', 'oriya', 'odiya', 'ଓଡ଼ିଆ', 'ଓଡିଆ', 'ଓଡ଼ିଆରେ', 'उड़िया', 'ओड़िया', 'ओडिया', 'ওড়িয়া'],
  bn: ['bengali', 'bangla', 'বাংলা', 'বাংলায়', 'বাংলা ভাষা', 'bangla mein', 'बंगाली', 'बांग्ला', 'ବଙ୍ଗାଳୀ'],
  en: ['english', 'angrezi', 'अंग्रेजी', 'इंग्लिश', 'अंग्रेज़ी', 'english mein', 'ଇଂରାଜୀ', 'ইংরেজি'],
};

const ENTRIES: { action: VoiceAction; phrase: string }[] = Object.entries(ACTION_WORDS).flatMap(
  ([action, phrases]) => phrases.map((phrase) => ({ action: action as VoiceAction, phrase: normalize(phrase) })),
);

const SORTED = [...ENTRIES].sort((a, b) => b.phrase.length - a.phrase.length);

function containsPhrase(normalised: string, phrase: string): boolean {
  if (!phrase) return false;
  const padded = ` ${normalised} `;
  return padded.includes(` ${phrase} `);
}

export function matchLanguage(text: string): Lang | null {
  const norm = normalize(text);
  if (!norm) return null;
  for (const lang of ['hi', 'or', 'bn', 'en'] as Lang[]) {
    for (const word of LANGUAGE_WORDS[lang]) {
      if (containsPhrase(norm, normalize(word))) return lang;
    }
  }
  return null;
}

export function matchCommand(text: string): CommandMatch | null {
  const norm = normalize(text);
  if (!norm) return null;
  // A command is a short instruction. Longer speech is a sentence to understand,
  // so words like "kuch aur" inside a story never hijack the flow.
  if (norm.split(' ').length > 10) return null;
  const lang = matchLanguage(text) ?? undefined;

  for (const entry of SORTED) {
    if (containsPhrase(norm, entry.phrase)) {
      return { action: entry.action, lang: entry.action === 'language' ? lang : undefined };
    }
  }

  // A bare language name is a language switch only for short answers
  // ("Odia"), never inside a long sentence.
  if (lang && norm.split(' ').length <= 4) {
    return { action: 'language', lang };
  }
  return null;
}

/** For the language picker: does this transcript name a language? */
export function matchLanguageName(text: string): Lang | null {
  return matchLanguage(text);
}
