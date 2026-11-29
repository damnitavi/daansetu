import { z } from 'zod';
import { DISTRICTS } from '../../src/understand/districts';

/**
 * All server logic lives here as plain functions so the browser never sees a
 * key and the same code runs under Vercel and under `vite dev`.
 *
 * Nothing in this file writes a request body to a log, stores audio, or stores
 * a photo: every input is used once and discarded.
 */

export type Env = Record<string, string | undefined>;

export interface CoreResponse {
  status: number;
  json?: unknown;
  contentType?: string;
}

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

const buckets = new Map<string, { count: number; resetAt: number }>();

export function allow(ip: string, endpoint: string): boolean {
  const key = `${ip}|${endpoint}`;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT) return false;
  bucket.count += 1;
  return true;
}

export function decodedSize(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function ok(json: unknown): CoreResponse {
  return { status: 200, json };
}

const error = (status: number, code: string): CoreResponse => ({ status, json: { error: code } });

/* -------------------------------------------------------------------------- */
/* LLM                                                                        */
/* -------------------------------------------------------------------------- */

interface ChatOptions {
  timeoutMs: number;
  images?: { dataUrl: string }[];
}

function llmConfig(env: Env): { key: string; model: string; base: string } | null {
  const key = env.LLM_API_KEY ?? '';
  if (!key) return null;
  return {
    key,
    model: env.LLM_MODEL ?? 'gpt-4o-mini',
    base: (env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
  };
}

function stripFences(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) return trimmed.slice(first, last + 1);
  return trimmed;
}

async function chatJSON(
  env: Env,
  system: string,
  user: string,
  options: ChatOptions,
): Promise<unknown> {
  const config = llmConfig(env);
  if (!config) throw new Error('llm_not_configured');

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const content: unknown[] = [{ type: 'text', text: user }];
      for (const image of options.images ?? []) {
        content.push({ type: 'image_url', image_url: { url: image.dataUrl } });
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), options.timeoutMs);
      const response = await fetch(`${config.base}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.key}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) {
        lastError = new Error(`llm_http_${response.status}`);
        continue;
      }
      const data = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      return JSON.parse(stripFences(text));
    } catch (cause) {
      lastError = cause;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('llm_failed');
}

/* -------------------------------------------------------------------------- */
/* /api/extract                                                               */
/* -------------------------------------------------------------------------- */

const ExtractInput = z.object({
  text: z.string().min(1).max(2000),
  lang: z.enum(['hi', 'or', 'en']),
  known: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

const DistrictName = z.string().nullable().optional();

const ExtractOutput = z.object({
  events: z.array(z.enum(['DEATH_IN_FAMILY', 'GIRL_IN_SCHOOL', 'DISABILITY_ILLNESS'])).default([]),
  facts: z
    .object({
      age: z.number().int().min(1).max(120).nullable().optional(),
      district: DistrictName,
      has_bank_account: z.boolean().nullable().optional(),
      daughter_in_school: z.boolean().nullable().optional(),
      daughter_class: z.number().int().min(1).max(12).nullable().optional(),
      has_disability_cert: z.boolean().nullable().optional(),
    })
    .default({}),
  confidence: z.number().min(0).max(1).default(0),
  needs_clarification: z.boolean().default(false),
});

const DISTRICT_LIST = DISTRICTS.map((d) => `${d.id} (${d.variants.slice(0, 3).join(', ')})`).join('; ');

const EXTRACT_SYSTEM = `You extract structured facts from what a person said about their family situation.
The text may be Hindi, Odia, English or a mix, written in any script or romanized,
and may contain speech recognition errors.
Return ONLY a JSON object that matches the schema. No prose, no code fences.
Events (use only these): DEATH_IN_FAMILY (a husband or earning family member died,
the speaker is a widow), GIRL_IN_SCHOOL (a daughter is studying), DISABILITY_ILLNESS
(a family member has a disability or serious illness). Several events may apply.
Facts: only include a fact if the speaker clearly stated it, otherwise use null.
Never guess an age or district. "district" must be one of the allowed list or null.
Set needs_clarification to true if you cannot find any event.
Allowed districts: ${DISTRICT_LIST}
JSON shape: {"events":[],"facts":{"age":null,"district":null,"has_bank_account":null,"daughter_in_school":null,"daughter_class":null,"has_disability_cert":null},"confidence":0.0,"needs_clarification":false}`;

function resolveDistrict(value: string | null | undefined): string | null {
  if (!value) return null;
  const needle = value.trim().toLowerCase();
  for (const district of DISTRICTS) {
    const names = [district.id, district.en, ...district.variants].map((n) => n.toLowerCase());
    if (names.includes(needle)) return district.id;
  }
  return DISTRICTS.some((d) => d.id.toLowerCase() === needle) ? value : null;
}

export async function handleExtract(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = ExtractInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  const { text, lang } = parsed.data;

  try {
    const raw = await chatJSON(
      env,
      EXTRACT_SYSTEM,
      `Language: ${lang}\nKnown facts (do not contradict): ${JSON.stringify(parsed.data.known ?? {})}\nWhat the person said: ${text}`,
      { timeoutMs: 6000 },
    );
    const result = ExtractOutput.safeParse(raw);
    if (!result.success) return error(502, 'invalid_model_output');
    const facts = result.data.facts;
    return ok({
      ...result.data,
      facts: {
        ...facts,
        district: resolveDistrict(facts.district),
        age: facts.age && facts.age >= 18 && facts.age <= 110 ? facts.age : null,
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'llm_failed';
    if (message === 'llm_not_configured') return error(503, 'llm_not_configured');
    return error(502, 'llm_failed');
  }
}

/* -------------------------------------------------------------------------- */
/* /api/classify-rejection                                                    */
/* -------------------------------------------------------------------------- */

const ClassifyInput = z.object({
  text: z.string().min(1).max(2000),
  lang: z.enum(['hi', 'or', 'en']),
});

const CODES = [
  'MISSING_DOCUMENT',
  'NAME_MISMATCH',
  'AGE_PROOF_MISSING',
  'BANK_NOT_LINKED',
  'INCOMPLETE_FORM',
  'WRONG_OFFICE',
  'OTHER',
] as const;

const CLASSIFY_SYSTEM = `You classify why a government benefit application was rejected.
Read what the person said (Hindi, Odia, English, mixed, or speech-recognised text).
Return ONLY JSON: {"code":"ONE_OF_THE_CODES"}.
Codes: MISSING_DOCUMENT, NAME_MISMATCH, AGE_PROOF_MISSING, BANK_NOT_LINKED,
INCOMPLETE_FORM, WRONG_OFFICE, OTHER. Use OTHER when unsure. Never explain.`;

export async function handleClassifyRejection(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = ClassifyInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  try {
    const raw = await chatJSON(env, CLASSIFY_SYSTEM, parsed.data.text, { timeoutMs: 5000 });
    const schema = z.object({ code: z.string() });
    const result = schema.safeParse(raw);
    if (!result.success) return ok({ code: 'OTHER' });
    const upper = result.data.code.toUpperCase();
    return ok({ code: (CODES as readonly string[]).includes(upper) ? upper : 'OTHER' });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message === 'llm_not_configured') return error(503, 'llm_not_configured');
    return ok({ code: 'OTHER' });
  }
}

/* -------------------------------------------------------------------------- */
/* Speech                                                                     */
/* -------------------------------------------------------------------------- */

const LOCALE: Record<string, string> = { hi: 'hi-IN', or: 'or-IN', en: 'en-IN' };
const SHORT_LANG: Record<string, string> = { hi: 'hi', or: 'or', en: 'en' };

function speechConfig(env: Env): { provider: string; key: string } {
  const provider = (env.SPEECH_PROVIDER ?? 'none').toLowerCase();
  const key = env.SPEECH_API_KEY ?? '';
  return { provider, key };
}

function audioBlob(base64: string, mimeType: string): Blob {
  const bytes = Buffer.from(base64, 'base64');
  return new Blob([bytes], { type: mimeType });
}

const AsrInput = z.object({
  audioBase64: z.string().min(100),
  mimeType: z.string().default('audio/webm'),
  lang: z.enum(['hi', 'or', 'en']),
});

export async function handleAsr(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = AsrInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  const { audioBase64, mimeType, lang } = parsed.data;
  if (decodedSize(audioBase64) > MAX_BODY_BYTES) return error(413, 'too_large');

  const { provider, key } = speechConfig(env);
  if (!key || provider === 'none') return error(503, 'speech_not_configured');

  try {
    if (provider === 'sarvam') {
      const form = new FormData();
      const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
      form.append('file', audioBlob(audioBase64, mimeType), `audio.${extension}`);
      form.append('model', 'saarika:v2');
      form.append('language_code', LOCALE[lang] ?? 'hi-IN');
      const response = await fetch('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        headers: { 'api-subscription-key': key },
        body: form,
      });
      if (!response.ok) return error(502, 'asr_failed');
      const data = (await response.json()) as { transcript?: string; language_code?: string };
      return ok({ text: data.transcript ?? '', confidence: null, lang, alternatives: [data.transcript ?? ''] });
    }

    if (provider === 'openai') {
      const base = (env.SPEECH_BASE_URL ?? env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
      const form = new FormData();
      const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
      form.append('file', audioBlob(audioBase64, mimeType), `audio.${extension}`);
      form.append('model', 'whisper-1');
      form.append('language', SHORT_LANG[lang] ?? 'hi');
      const response = await fetch(`${base}/audio/transcriptions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}` },
        body: form,
      });
      if (!response.ok) return error(502, 'asr_failed');
      const data = (await response.json()) as { text?: string };
      return ok({ text: data.text ?? '', confidence: null, lang, alternatives: [data.text ?? ''] });
    }

    if (provider === 'google') {
      const response = await fetch(
        `https://speech.googleapis.com/v1/speech:recognize?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            config: {
              encoding: 'WEBM_OPUS',
              sampleRateHertz: 48000,
              languageCode: LOCALE[lang] ?? 'hi-IN',
              enableAutomaticPunctuation: false,
              model: 'latest_long',
            },
            audio: { content: audioBase64 },
          }),
        },
      );
      if (!response.ok) return error(502, 'asr_failed');
      const data = (await response.json()) as {
        results?: { alternatives?: { transcript?: string; confidence?: number }[] }[];
      };
      const alternatives = (data.results?.[0]?.alternatives ?? [])
        .map((a) => a.transcript ?? '')
        .filter(Boolean);
      return ok({
        text: alternatives[0] ?? '',
        confidence: data.results?.[0]?.alternatives?.[0]?.confidence ?? null,
        lang,
        alternatives: alternatives.length ? alternatives : [''],
      });
    }

    return error(503, 'speech_provider_unknown');
  } catch {
    return error(502, 'asr_failed');
  }
}

const TtsInput = z.object({
  text: z.string().min(1).max(600),
  lang: z.enum(['hi', 'or', 'en']),
});

export async function handleTts(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = TtsInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  const { text, lang } = parsed.data;
  const { provider, key } = speechConfig(env);
  if (!key || provider === 'none') return error(503, 'speech_not_configured');

  try {
    if (provider === 'sarvam') {
      const response = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'api-subscription-key': key,
        },
        body: JSON.stringify({
          inputs: [text],
          target_language_code: LOCALE[lang] ?? 'hi-IN',
          speaker: 'meera',
          model: 'bulbul:v2',
          pace: 0.9,
          speech_sample_rate: 22050,
        }),
      });
      if (!response.ok) return error(502, 'tts_failed');
      const data = (await response.json()) as { audios?: string[] };
      const audio = data.audios?.[0];
      if (!audio) return error(502, 'tts_failed');
      return ok({ audioBase64: audio, mimeType: 'audio/wav' });
    }

    if (provider === 'openai') {
      const base = (env.SPEECH_BASE_URL ?? env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
      const response = await fetch(`${base}/audio/speech`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: 'tts-1',
          input: text,
          voice: 'alloy',
          response_format: 'mp3',
          speed: 0.9,
        }),
      });
      if (!response.ok) return error(502, 'tts_failed');
      const buffer = Buffer.from(await response.arrayBuffer());
      return ok({ audioBase64: buffer.toString('base64'), mimeType: 'audio/mpeg' });
    }

    if (provider === 'google') {
      const response = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            input: { text },
            voice: { languageCode: LOCALE[lang] ?? 'hi-IN', ssmlGender: 'FEMALE' },
            audioConfig: { audioEncoding: 'MP3', speakingRate: 0.9 },
          }),
        },
      );
      if (!response.ok) return error(502, 'tts_failed');
      const data = (await response.json()) as { audioContent?: string };
      if (!data.audioContent) return error(502, 'tts_failed');
      return ok({ audioBase64: data.audioContent, mimeType: 'audio/mpeg' });
    }

    return error(503, 'speech_provider_unknown');
  } catch {
    return error(502, 'tts_failed');
  }
}

/* -------------------------------------------------------------------------- */
/* /api/check-document (P1)                                                   */
/* -------------------------------------------------------------------------- */

const DocumentInput = z.object({
  imageBase64: z.string().min(100),
  mimeType: z.string().default('image/jpeg'),
  docType: z.string().max(60),
  lang: z.enum(['hi', 'or', 'en']),
});

const DocumentOutput = z.object({
  looks_like: z.enum(['match', 'mismatch', 'unclear']),
  name_on_document: z.string().nullable().default(null),
  note: z.string().default(''),
});

export async function handleCheckDocument(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = DocumentInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  if (decodedSize(parsed.data.imageBase64) > MAX_BODY_BYTES) return error(413, 'too_large');

  const system = `You check a photo of one Indian government document.
Say whether it looks like the document the user expected. Read the name only if it is clearly visible.
Return ONLY JSON: {"looks_like":"match|mismatch|unclear","name_on_document":"string or null","note":"one short sentence in ${parsed.data.lang}"}
Never invent a name. If the photo is blurry, dark or not a document, use "unclear".`;

  try {
    const raw = await chatJSON(
      env,
      system,
      `Expected document: ${parsed.data.docType}`,
      {
        timeoutMs: 10000,
        images: [{ dataUrl: `data:${parsed.data.mimeType};base64,${parsed.data.imageBase64}` }],
      },
    );
    const result = DocumentOutput.safeParse(raw);
    if (!result.success) {
      return ok({ looks_like: 'unclear', name_on_document: null, note: '' });
    }
    return ok(result.data);
  } catch {
    return error(502, 'vision_failed');
  }
}

/* -------------------------------------------------------------------------- */
/* Dispatch                                                                   */
/* -------------------------------------------------------------------------- */

export const ENDPOINTS = [
  'extract',
  'asr',
  'tts',
  'classify-rejection',
  'check-document',
] as const;

export type EndpointName = (typeof ENDPOINTS)[number];

export function isEndpoint(name: string): name is EndpointName {
  return (ENDPOINTS as readonly string[]).includes(name);
}

export async function dispatch(
  name: EndpointName,
  body: unknown,
  ip: string,
  env: Env,
): Promise<CoreResponse> {
  if (!allow(ip, name)) return error(429, 'rate_limited');
  switch (name) {
    case 'extract':
      return handleExtract(body, env);
    case 'asr':
      return handleAsr(body, env);
    case 'tts':
      return handleTts(body, env);
    case 'classify-rejection':
      return handleClassifyRejection(body, env);
    case 'check-document':
      return handleCheckDocument(body, env);
    default:
      return error(404, 'not_found');
  }
}
