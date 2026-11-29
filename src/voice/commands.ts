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
  | 'something_else';

export interface CommandMatch {
  action: VoiceAction;
  /** Present when the same sentence also named a language. */
  lang?: Lang;
}

const ACTION_WORDS: Record<VoiceAction, string[]> = {
  repeat: [
    'repeat', 'repeat please', 'say that again', 'again please', 'again',
    'phir se bolo', 'phir bolo', 'dobara', 'दोहराओ', 'दोबारा', 'फिर से बोलो', 'फिर बोलो',
    'ପୁଣି କୁହ', 'ପୁଣି ଶୁଣାଅ', 'ଦୋହରାଅ',
  ],
  stop: [
    'stop', 'stop talking', 'be quiet', 'ruko', 'band karo', 'रुको', 'बंद करो', 'चुप रहो',
    'ଅଟକ', 'ବନ୍ଦ କର', 'ଚୁପ ରୁହ',
  ],
  share: [
    'share', 'share it', 'send on whatsapp', 'whatsapp', 'send it',
    'bhejo', 'share karo', 'साझा करो', 'व्हाट्सऐप पर भेजो', 'भेजो',
    'ବାଣ୍ଟ', 'ହ୍ୱାଟସଆପରେ ପଠାଅ', 'ପଠାଅ',
  ],
  print: [
    'print', 'print it', 'save as pdf', 'pdf', 'chhapo', 'print karo',
    'प्रिंट', 'प्रिंट करो', 'छापो', 'पीडीएफ',
    'ପ୍ରିଣ୍ଟ', 'ପ୍ରିଣ୍ଟ କର', 'ଛାପ', 'ପିଡିଏଫ',
  ],
  read: [
    'read aloud', 'read it out', 'read it', 'read', 'sunao', 'padhkar sunao', 'bol kar sunao',
    'पढ़कर सुनाओ', 'पढ़ो', 'सुनाओ', 'ପଢ଼ି ଶୁଣାଅ', 'ଶୁଣାଅ',
  ],
  restart: [
    'start again', 'restart', 'start over', 'reset', 'new family',
    'shuru se', 'phir se shuru', 'naye sire se', 'फिर से शुरू', 'नए सिरे से', 'दोबारा शुरू',
    'ପୁଣି ଆରମ୍ଭ', 'ନୂଆରୁ ଆରମ୍ଭ', 'ପୁଣି ଶୁରୁ',
  ],
  rejection: [
    'my application was rejected', 'application rejected', 'rejected', 'rejection', 'rejection help',
    'rad ho gaya', 'radd ho gaya', 'application rad', 'मेरा आवेदन रद्द हुआ', 'आवेदन रद्द', 'रद्द', 'अस्वीकार',
    'ମୋ ଆବେଦନ ରଦ୍ଦ ହେଲା', 'ଆବେଦନ ରଦ୍ଦ', 'ରଦ୍ଦ', 'ନାମଞ୍ଜୁର',
  ],
  back: [
    'go back', 'back', 'return', 'peeche', 'wapas', 'पीछे', 'वापस', 'लौटो',
    'ପଛକୁ', 'ଫେର', 'ଫେରନ୍ତୁ',
  ],
  continue: [
    'continue', 'next', 'go ahead', 'aage', 'aage badho', 'आगे', 'आगे बढ़ो', 'अगला',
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
    'voice check', 'diagnostics', 'test voice', 'test the microphone', 'mic test',
    'आवाज़ जाँच', 'आवाज़ की जाँच', 'माइक जाँच', 'ସ୍ୱର ଯାଞ୍ଚ', 'ମାଇକ ଯାଞ୍ଚ',
  ],
  language: [
    'change language', 'switch language', 'language', 'bhasha badlo', 'bhasha',
    'भाषा बदलो', 'भाषा', 'ଭାଷା ବଦଳାଅ', 'ଭାଷା',
  ],
  dont_know: [
    'i do not know', 'i dont know', 'dont know', 'do not know', 'not sure', 'no idea',
    'pata nahi', 'nahi pata', 'malum nahi', 'मुझे नहीं पता', 'पता नहीं', 'मालूम नहीं',
    'ମୁଁ ଜାଣି ନାହିଁ', 'ଜଣା ନାହିଁ', 'ମୋତେ ଜଣା ନାହିଁ',
  ],
  something_else: [
    'something else', 'something else happened', 'another problem', 'different problem',
    'koi aur', 'kuch aur', 'कुछ और', 'कोई और', 'दूसरी बात', 'ଆଉ କିଛି', 'ଅନ୍ୟ କିଛି',
  ],
};

const LANGUAGE_WORDS: Record<Lang, string[]> = {
  hi: ['hindi', 'हिन्दी', 'हिंदी', 'हिंदी में', 'hindi mein', 'हिंदी भाषा'],
  or: ['odia', 'oriya', 'odiya', 'ଓଡ଼ିଆ', 'ଓଡିଆ', 'ଓଡ଼ିଆରେ', 'उड़िया', 'ओड़िया', 'ओडिया'],
  en: ['english', 'angrezi', 'अंग्रेजी', 'इंग्लिश', 'अंग्रेज़ी', 'english mein', 'ଇଂରାଜୀ'],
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
  for (const lang of ['hi', 'or', 'en'] as Lang[]) {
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
