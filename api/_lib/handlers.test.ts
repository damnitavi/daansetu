import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleAsr, handleTts } from './handlers.js';

const env = { SPEECH_PROVIDER: 'sarvam', SPEECH_API_KEY: 'test-key' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Sarvam speech requests', () => {
  it('uses the current Saaras model and Odia language code for ASR', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      json: async () => ({ transcript: 'ନମସ୍କାର' }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleAsr(
      { audioBase64: 'a'.repeat(100), mimeType: 'audio/wav', lang: 'or' },
      env,
    );

    expect(result.status).toBe(200);
    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(form.get('model')).toBe('saaras:v4');
    expect(form.get('language_code')).toBe('od-IN');
    expect(form.get('mode')).toBe('transcribe');
  });

  it('uses the current Bulbul contract and Bengali code for TTS', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({
      ok: true,
      json: async () => ({ audios: ['audio-data'] }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleTts({ text: 'বাংলা', lang: 'bn' }, env);

    expect(result.status).toBe(200);
    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      text: 'বাংলা',
      language_code: 'bn-IN',
      model: 'bulbul:v3',
      speaker: 'ishita',
    });
    expect(body).not.toHaveProperty('inputs');
    expect(body).not.toHaveProperty('target_language_code');
  });

  it('uses the Sarvam-specific Odia code for TTS', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      json: async () => ({ audios: ['audio-data'] }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleTts({ text: 'ନମସ୍କାର', lang: 'or' }, env);

    expect(result.status).toBe(200);
    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as Record<string, unknown>;
    expect(body.language_code).toBe('od-IN');
  });

  it('falls back to keyed Sarvam TTS for Odia when the public provider has no Odia voice', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      json: async () => ({ audios: ['audio-data'] }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleTts(
      { text: 'ନମସ୍କାର', lang: 'or' },
      { SPEECH_PROVIDER: 'public', SPEECH_API_KEY: 'test-key' },
    );

    expect(result.status).toBe(200);
    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as Record<string, unknown>;
    expect(body.language_code).toBe('od-IN');
  });
});
