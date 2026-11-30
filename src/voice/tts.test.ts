import { afterEach, describe, expect, it, vi } from 'vitest';
import { speak } from './tts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('speech output fallback', () => {
  const installBrowserSpeech = (voice: { lang: string; name: string }, speak: (utterance: { onerror: (() => void) | null; onend: (() => void) | null }) => void) => {
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        onerror: (() => void) | null = null;
        onend: (() => void) | null = null;
        voice: SpeechSynthesisVoice | null = null;
        lang = '';
        rate = 1;
        pitch = 1;
      },
    );
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [voice],
        addEventListener: vi.fn(),
        onvoiceschanged: null,
        resume: vi.fn(),
        speak,
        cancel: vi.fn(),
      },
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });
  };

  it('tries cloud audio when an installed desktop browser voice errors', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => ({ ok: false, status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    installBrowserSpeech(
      { lang: 'en-IN', name: 'Desktop voice' },
      (utterance) => utterance.onerror?.(),
    );

    const result = await speak('Hello there.', 'en');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/tts');
    expect(result).toEqual({ provider: 'text', silent: true });
  });

  it('uses a browser voice listed with the Odia `od-IN` locale', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => ({ ok: false, status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    installBrowserSpeech(
      { lang: 'od-IN', name: 'Odia voice' },
      (utterance) => utterance.onend?.(),
    );

    const result = await speak('ନମସ୍କାର', 'or');

    expect(result).toEqual({ provider: 'browser', silent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
