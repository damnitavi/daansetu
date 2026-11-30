import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleCheckDocument } from './handlers.js';

const env = {
  LLM_API_KEY: 'test-key',
  LLM_MODEL: 'gpt-4o-mini',
  LLM_BASE_URL: 'https://example.test/v1',
};

const photo = {
  imageBase64: 'a'.repeat(200),
  mimeType: 'image/jpeg',
  docType: 'Income certificate',
  lang: 'en' as const,
};

const fields = {
  document_type: 'income_certificate',
  name: 'Sunita Behera',
  relative_name: null,
  date: '2026-10-01',
  issuing_office: 'Tahasil Office Khordha',
  has_seal: true,
  has_signature: true,
  expiry_date: null,
  age: null,
  district: 'Khordha',
  readable: true,
  id_number_present: true,
};

function replyWith(content: unknown) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/check-document', () => {
  it('sends the photo as an image_url part and returns the strict fields', async () => {
    const fetchMock = replyWith(fields);

    const result = await handleCheckDocument(photo, env);

    expect(result.status).toBe(200);
    const body = result.json as { fields: Record<string, unknown> };
    expect(body.fields).toMatchObject({
      document_type: 'income_certificate',
      date: '2026-10-01',
      district: 'Khordha',
      readable: true,
    });

    expect(fetchMock.mock.calls[0][0]).toBe('https://example.test/v1/chat/completions');
    const sent = JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as {
      model: string;
      messages: { role: string; content: unknown }[];
    };
    expect(sent.model).toBe('gpt-4o-mini');
    const parts = sent.messages[1].content as { type: string; image_url?: { url: string } }[];
    const image = parts.find((part) => part.type === 'image_url');
    expect(image?.image_url?.url.startsWith('data:image/jpeg;base64,')).toBe(true);
  });

  it('strips any ID number the model volunteers', async () => {
    replyWith({ ...fields, aadhaar_number: '1234 5678 9012', account_number: '0099123456' });

    const result = await handleCheckDocument(photo, env);

    expect(result.status).toBe(200);
    const body = result.json as { fields: Record<string, unknown> };
    expect(body.fields).not.toHaveProperty('aadhaar_number');
    expect(body.fields).not.toHaveProperty('account_number');
    expect(body.fields.id_number_present).toBe(true);
    expect(JSON.stringify(result.json)).not.toContain('1234 5678 9012');
    expect(JSON.stringify(result.json)).not.toContain('0099123456');
  });

  it('answers 503 with a setup code when no vision key is configured', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleCheckDocument(photo, {});

    expect(result.status).toBe(503);
    expect(result.json).toEqual({ error: 'vision_not_configured' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an empty body before calling any provider', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleCheckDocument({ ...photo, imageBase64: '' }, env);

    expect(result.status).toBe(400);
    expect(result.json).toEqual({ error: 'bad_request' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 502 when the model returns something outside the schema', async () => {
    replyWith({ document_type: 'shop_receipt', readable: 'maybe' });

    const result = await handleCheckDocument(photo, env);

    expect(result.status).toBe(502);
    expect(result.json).toEqual({ error: 'invalid_model_output' });
  });

  it('retries once, then answers 502 when the provider errors', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleCheckDocument(photo, env);

    expect(result.status).toBe(502);
    expect(result.json).toEqual({ error: 'vision_failed' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
