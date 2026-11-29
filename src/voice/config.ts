import type { Lang } from '../i18n';

export type AsrProviderName = 'webspeech' | 'cloud';

/** Speech locales used by both recognition and synthesis. */
export const SPEECH_LOCALE: Record<Lang, string> = {
  hi: 'hi-IN',
  or: 'or-IN',
  bn: 'bn-IN',
  en: 'en-IN',
};

/**
 * Default provider per language. Browser recognition has no Odia, so Odia goes
 * to the cloud. `/diagnostics` can override this for the session after a real
 * device test, and the override is remembered on this device only.
 */
export const ASR_PROVIDER_BY_LANG: Record<Lang, AsrProviderName> = {
  hi: 'webspeech',
  en: 'webspeech',
  bn: 'webspeech',
  or: 'cloud',
};

const OVERRIDE_KEY = 'daansetu.asr-override';

function readOverrides(): Partial<Record<Lang, AsrProviderName>> {
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<Lang, AsrProviderName>>;
    return parsed ?? {};
  } catch {
    return {};
  }
}

export function setAsrOverride(lang: Lang, provider: AsrProviderName): void {
  try {
    const next = { ...readOverrides(), [lang]: provider };
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(next));
  } catch {
    /* private mode: the session default still applies */
  }
}

export function resolveAsrProvider(lang: Lang): AsrProviderName {
  return readOverrides()[lang] ?? ASR_PROVIDER_BY_LANG[lang];
}

/** True when the browser has no SpeechRecognition at all (for example iOS Safari). */
export function hasBrowserRecognition(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** The microphone needs a secure context. */
export function isSecureForMic(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}
