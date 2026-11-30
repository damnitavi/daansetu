import type { Lang } from '../i18n';
import { t } from '../i18n';
import { SPEECH_LOCALE } from './config';

export type TtsProviderName = 'clip' | 'browser' | 'cloud' | 'text';

export interface SpeakResult {
  provider: TtsProviderName;
  /** True when nothing could be played and the text must be read on screen. */
  silent: boolean;
}

export interface SpeakOptions {
  signal?: AbortSignal;
  /** Optional pre-rendered clip key in public/audio/{lang}/{key}.mp3 */
  clipKey?: string;
  onStart?: () => void;
}

/** Split into short utterances: one sentence at a time, 15 words or fewer. */
export function splitSentences(text: string): string[] {
  const rough = text
    .split(/(?<=[।.!?])\s+/u)
    .map((part) => part.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const sentence of rough.length ? rough : [text.trim()]) {
    const words = sentence.split(/\s+/);
    if (words.length <= 15) {
      out.push(sentence);
      continue;
    }
    // Long sentence: split on commas, then hard-wrap at 15 words.
    const pieces = sentence.split(/(?<=[,;:])\s+/u);
    let buffer: string[] = [];
    const flush = () => {
      if (buffer.length) out.push(buffer.join(' '));
      buffer = [];
    };
    for (const piece of pieces) {
      const pieceWords = piece.split(/\s+/);
      if (buffer.length + pieceWords.length > 15) flush();
      if (pieceWords.length > 15) {
        for (let i = 0; i < pieceWords.length; i += 15) {
          out.push(pieceWords.slice(i, i + 15).join(' '));
        }
      } else {
        buffer.push(piece);
      }
    }
    flush();
  }
  return out.filter(Boolean);
}

const clipCache = new Set<string>();
const audioCache = new Map<string, string>();
const MAX_CACHED_CLIPS = 40;
/** Set when the server says it has no speech provider, so we do not ask again. */
let cloudTtsDisabled = false;

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenersBound = false;

/** Voices load asynchronously (and can arrive after the first call). */
function bindVoiceUpdates(): void {
  if (voicesListenersBound || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  voicesListenersBound = true;
  const update = () => {
    const list = window.speechSynthesis.getVoices();
    if (list.length) cachedVoices = list;
  };
  window.speechSynthesis.addEventListener?.('voiceschanged', update);
  window.speechSynthesis.onvoiceschanged = update;
}

function waitForVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }
    bindVoiceUpdates();
    const existing = window.speechSynthesis.getVoices();
    if (existing.length) {
      cachedVoices = existing;
      resolve(existing);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const list = window.speechSynthesis.getVoices();
      if (list.length) cachedVoices = list;
      resolve(list.length ? list : cachedVoices);
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish, { once: true });
    window.speechSynthesis.onvoiceschanged = finish;
    // Some browsers take several seconds; never hang the first sentence forever.
    window.setTimeout(finish, 4000);
  });
}

/** True when this device can speak the language without the cloud. */
export async function hasBrowserVoice(lang: Lang): Promise<boolean> {
  return (await browserVoice(lang)) !== null;
}

/** Names and locales of installed voices, for the diagnostics page. */
export function installedVoices(): { lang: string; name: string }[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  bindVoiceUpdates();
  const list = window.speechSynthesis.getVoices();
  if (list.length) cachedVoices = list;
  return (list.length ? list : cachedVoices).map((voice) => ({ lang: voice.lang, name: voice.name }));
}

/** Is the server allowed to accept a cloud voice request at all? */
export function cloudVoiceDisabled(): boolean {
  return cloudTtsDisabled;
}

async function browserVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = await waitForVoices();
  // Some browser voice catalogs use the three-letter Odia code (`od`) rather
  // than the ISO 639-1 code (`or`) used by the app and Web Speech API.
  const locales = [SPEECH_LOCALE[lang], ...(lang === 'or' ? ['od-IN', 'od'] : [])].map((value) =>
    value.toLowerCase(),
  );
  const voiceLocales = voices.map((voice) => voice.lang.toLowerCase().replace(/_/g, '-'));
  return (
    voices.find((_, index) => locales.includes(voiceLocales[index])) ??
    voices.find((_, index) =>
      locales.some((locale) => voiceLocales[index].startsWith(`${locale.split('-')[0]}-`)),
    ) ??
    null
  );
}

function speakWithBrowser(text: string, voice: SpeechSynthesisVoice, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9;
    utterance.pitch = 1;
    let settled = false;
    const finish = (played: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safety);
      signal?.removeEventListener('abort', onAbort);
      resolve(played);
    };
    const onAbort = () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
      finish(false);
    };
    const safety = window.setTimeout(() => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
      finish(false);
    }, 20000);
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(false);
    }
  });
}

async function tryClip(lang: Lang, key: string, signal?: AbortSignal): Promise<boolean> {
  const url = `/audio/${lang}/${key}.mp3`;
  if (!clipCache.has(url)) {
    try {
      const head = await fetch(url, { method: 'HEAD' });
      if (!head.ok) return false;
      clipCache.add(url);
    } catch {
      return false;
    }
  }
  return playAudio(url, signal);
}

function playAudio(url: string, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const audio = new Audio(url);
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safety);
      signal?.removeEventListener('abort', onAbort);
      if (!ok) audio.pause();
      resolve(ok);
    };
    const onAbort = () => {
      audio.pause();
      finish(false);
    };
    const safety = window.setTimeout(() => finish(true), 20000);
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    signal?.addEventListener('abort', onAbort, { once: true });
    audio.play().catch(() => finish(false));
  });
}

async function cloudAudio(text: string, lang: Lang, signal?: AbortSignal): Promise<boolean> {
  if (cloudTtsDisabled) return false;
  const cacheKey = `${lang}|${text}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return playAudio(cached, signal);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    if (!response.ok) {
      if (response.status === 503) cloudTtsDisabled = true;
      return false;
    }
    const data = (await response.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64) return false;
    const binary = atob(data.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: data.mimeType ?? 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    if (audioCache.size > MAX_CACHED_CLIPS) {
      const oldest = audioCache.keys().next().value;
      if (oldest) {
        const oldUrl = audioCache.get(oldest);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        audioCache.delete(oldest);
      }
    }
    audioCache.set(cacheKey, url);
    return playAudio(url, signal);
  } catch {
    return false;
  }
}

/**
 * Speak text with the first provider that works: optional pre-rendered clip,
 * browser voice, cloud voice, then text only. Never throws and never blocks the
 * flow, because the tap path must keep working.
 */
export async function speak(
  text: string,
  lang: Lang,
  options: SpeakOptions = {},
): Promise<SpeakResult> {
  const clean = text.trim();
  if (!clean) return { provider: 'text', silent: false };

  if (options.clipKey && (await tryClip(lang, options.clipKey, options.signal))) {
    return { provider: 'clip', silent: false };
  }
  if (options.signal?.aborted) return { provider: 'text', silent: true };

  const voice = await browserVoice(lang);
  if (voice) {
    options.onStart?.();
    const sentences = splitSentences(clean);
    for (let i = 0; i < sentences.length; i += 1) {
      if (options.signal?.aborted) break;
      if (await speakWithBrowser(sentences[i], voice, options.signal)) continue;
      if (options.signal?.aborted) return { provider: 'text', silent: true };

      // Some desktop engines expose voices but fail to play them. Try the
      // server voice for this and remaining sentences instead of claiming success.
      for (const remaining of sentences.slice(i)) {
        if (!(await cloudAudio(remaining, lang, options.signal))) {
          return { provider: 'text', silent: true };
        }
      }
      return { provider: 'cloud', silent: false };
    }
    return { provider: 'browser', silent: false };
  }

  if (!options.signal?.aborted) {
    options.onStart?.();
    if (await cloudAudio(clean, lang, options.signal)) {
      return { provider: 'cloud', silent: false };
    }
  }

  return { provider: 'text', silent: true };
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}

/** True only if the device has any way to speak this language. */
export async function hasSpeechOutput(lang: Lang): Promise<'browser' | 'cloud' | null> {
  const voice = await browserVoice(lang);
  if (voice) return 'browser';
  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: t(lang, 'greeting'), lang }),
    });
    return response.ok ? 'cloud' : null;
  } catch {
    return null;
  }
}
