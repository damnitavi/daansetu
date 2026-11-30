import { execFile } from 'node:child_process';
import { unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { DISTRICTS } from '../../src/understand/districts.js';

const execFileAsync = promisify(execFile);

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
  lang: z.enum(['hi', 'or', 'en', 'bn']),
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
  lang: z.enum(['hi', 'or', 'en', 'bn']),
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

const LOCALE: Record<string, string> = { hi: 'hi-IN', or: 'or-IN', en: 'en-IN', bn: 'bn-IN' };
const SARVAM_LOCALE: Record<string, string> = { ...LOCALE, or: 'od-IN' };
const SHORT_LANG: Record<string, string> = { hi: 'hi', or: 'or', en: 'en', bn: 'bn' };

function speechConfig(env: Env): { provider: string; key: string } {
  // With no key, fall back to the keyless preview voice so audio still works.
  const provider = (env.SPEECH_PROVIDER ?? '').toLowerCase() || (env.SPEECH_API_KEY ? 'sarvam' : 'public');
  const key = env.SPEECH_API_KEY ?? '';
  return { provider, key };
}

/**
 * Keyless preview voice (Google Translate's public endpoint) so Hindi and
 * English are spoken on a machine with no speech key. Odia is not offered
 * there; it needs Sarvam, OpenAI or Google Cloud Speech. A configured key
 * always wins over this.
 */
async function publicTts(text: string, lang: string): Promise<string | null> {
  if (lang === 'or') return null;
  try {
    const response = await fetch(
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(text)}`,
      { headers: { 'user-agent': 'Mozilla/5.0', referer: 'https://translate.google.com/' } },
    );
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 500) return null;
    return bytes.toString('base64');
  } catch {
    return null;
  }
}

function audioBlob(base64: string, mimeType: string): Blob {
  const bytes = Buffer.from(base64, 'base64');
  return new Blob([bytes], { type: mimeType });
}

const DOMAIN_PHRASES = [
  'yes', 'no', 'yeah', 'nope', 'sure', 'okay', 'ok', 'correct', 'right', 'wrong',
  'yes i do', 'no i do not', 'i do not have', 'i have', 'haan', 'nahi', 'ji', 'haan ji', 'nahi hai',
  'i do not know', 'dont know', 'not sure', 'repeat', 'stop', 'continue', 'next', 'back', 'go back',
  'start again', 'restart', 'read aloud', 'print', 'share', 'whatsapp',
  'my husband passed away', 'husband passed away', 'husband died', 'widow', 'death in family',
  'my daughter is studying', 'daughter is studying', 'girl in school', 'she is studying', 'daughter in school',
  'someone has a disability', 'disability', 'illness', 'sick', 'medical', 'hospital',
  'something else', 'something else happened', 'my application was rejected', 'rejected',
  'i have a bank account', 'i do not have a bank account', 'bank account', 'no bank account',
  'disability certificate', 'aadhaar', 'ration card', 'death certificate', 'income certificate',
  'english', 'hindi', 'odia', 'change language',
  ...DISTRICTS.map((d) => d.en),
  ...Array.from({ length: 12 }, (_, i) => `class ${i + 1}`),
  ...Array.from({ length: 110 }, (_, i) => String(i + 1)),
];

/**
 * Local Python SpeechRecognition fallback when no cloud SPEECH_API_KEY is
 * configured. Supports en-IN, hi-IN, and or-IN with alternatives, and deletes
 * the temporary WAV file immediately.
 */
async function pythonSpeechRecognition(
  audioBase64: string,
  lang: string,
): Promise<{ text: string; confidence: number | null; alternatives: string[] } | null> {
  const wavPath = join(tmpdir(), `daansetu-py-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`);
  const locale = LOCALE[lang] ?? 'en-IN';
  const pyScript = [
    'import sys, json, speech_recognition as sr',
    'r = sr.Recognizer()',
    'with sr.AudioFile(sys.argv[1]) as src:',
    '    audio = r.record(src)',
    'try:',
    '    res = r.recognize_google(audio, language=sys.argv[2], show_all=True)',
    '    if isinstance(res, dict) and res.get("alternative"):',
    '        alts = [a.get("transcript", "").strip() for a in res["alternative"] if a.get("transcript", "").strip()]',
    '        conf = res["alternative"][0].get("confidence")',
    '        print(json.dumps({"text": alts[0] if alts else "", "confidence": conf, "alternatives": alts}, ensure_ascii=False))',
    '    else:',
    '        print(json.dumps({"text": "", "confidence": None, "alternatives": []}))',
    'except sr.UnknownValueError:',
    '    print(json.dumps({"text": "", "confidence": None, "alternatives": []}))',
  ].join('\n');

  try {
    await writeFile(wavPath, Buffer.from(audioBase64, 'base64'));
    const { stdout } = await execFileAsync(
      'python',
      ['-c', pyScript, wavPath, locale],
      { timeout: 10_000, windowsHide: true },
    );
    const trimmed = stdout.trim();
    if (!trimmed) return null;
    const parsed = JSON.parse(trimmed) as {
      text?: string;
      confidence?: number | null;
      alternatives?: string[];
    };
    const text = (parsed.text ?? '').trim();
    const alternatives = Array.isArray(parsed.alternatives)
      ? parsed.alternatives.map((a) => String(a).trim()).filter(Boolean)
      : text
        ? [text]
        : [];
    return {
      text,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
      alternatives,
    };
  } catch {
    return null;
  } finally {
    await unlink(wavPath).catch(() => undefined);
  }
}

/**
 * Local Windows Speech Recognition fallback when no cloud SPEECH_API_KEY is
 * configured and Python SpeechRecognition is unavailable (e.g. offline).
 */
async function windowsLocalAsr(
  audioBase64: string,
): Promise<{ text: string; confidence: number | null; alternatives: string[] } | null> {
  if (process.platform !== 'win32') return null;
  const wavPath = join(tmpdir(), `daansetu-asr-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`);
  try {
    await writeFile(wavPath, Buffer.from(audioBase64, 'base64'));
    const choicesLiteral = DOMAIN_PHRASES.map((p) => `'${p.replace(/'/g, "''")}'`).join(',');
    const script = [
      'Add-Type -AssemblyName System.Speech',
      "$rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine([System.Globalization.CultureInfo]::GetCultureInfo('en-US'))",
      `$choices = New-Object System.Speech.Recognition.Choices([string[]]@(${choicesLiteral}))`,
      '$gb = New-Object System.Speech.Recognition.GrammarBuilder($choices)',
      '$dom = New-Object System.Speech.Recognition.Grammar($gb)',
      '$rec.LoadGrammar($dom)',
      `$rec.SetInputToWaveFile('${wavPath.replace(/'/g, "''")}')`,
      '$res = $rec.Recognize()',
      'if (-not $res -or $res.Confidence -lt 0.35) {',
      '  $rec.UnloadAllGrammars()',
      '  $rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))',
      `  $rec.SetInputToWaveFile('${wavPath.replace(/'/g, "''")}')`,
      '  $dictRes = $rec.Recognize()',
      '  if ($dictRes -and (-not $res -or $dictRes.Confidence -gt $res.Confidence)) { $res = $dictRes }',
      '}',
      '$rec.Dispose()',
      'if ($res) {',
      '  $alts = @($res.Alternates | ForEach-Object { $_.Text } | Select-Object -Unique)',
      '  @{ text = $res.Text; confidence = [double]$res.Confidence; alternatives = $alts } | ConvertTo-Json -Compress',
      '} else {',
      "  '{\"text\":\"\",\"confidence\":null,\"alternatives\":[]}'",
      '}',
    ].join('; ');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 10_000, windowsHide: true },
    );
    const trimmed = stdout.trim();
    if (!trimmed) return { text: '', confidence: null, alternatives: [] };
    const parsed = JSON.parse(trimmed) as {
      text?: string;
      confidence?: number | null;
      alternatives?: string[] | string;
    };
    const text = (parsed.text ?? '').trim();
    const alts = Array.isArray(parsed.alternatives)
      ? parsed.alternatives.map((a) => String(a).trim()).filter(Boolean)
      : typeof parsed.alternatives === 'string' && parsed.alternatives.trim()
        ? [parsed.alternatives.trim()]
        : text
          ? [text]
          : [];
    return {
      text,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
      alternatives: alts,
    };
  } catch {
    return null;
  } finally {
    await unlink(wavPath).catch(() => undefined);
  }
}

const AsrInput = z.object({
  audioBase64: z.string().min(100),
  mimeType: z.string().default('audio/webm'),
  lang: z.enum(['hi', 'or', 'en', 'bn']),
});

export async function handleAsr(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = AsrInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  const { audioBase64, mimeType, lang } = parsed.data;
  if (decodedSize(audioBase64) > MAX_BODY_BYTES) return error(413, 'too_large');

  const { provider, key } = speechConfig(env);
  if (!key || provider === 'none') {
    if (mimeType.includes('wav')) {
      const py = await pythonSpeechRecognition(audioBase64, lang);
      if (py) return ok({ ...py, lang });
      const local = await windowsLocalAsr(audioBase64);
      if (local) return ok({ ...local, lang });
    }
    return error(503, 'speech_not_configured');
  }

  try {
    if (provider === 'sarvam') {
      const form = new FormData();
      const extension = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'mp4' : 'webm';
      form.append('file', audioBlob(audioBase64, mimeType), `audio.${extension}`);
      form.append('model', 'saaras:v4');
      form.append('language_code', SARVAM_LOCALE[lang] ?? 'hi-IN');
      form.append('mode', 'transcribe');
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
      const extension = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'mp4' : 'webm';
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
      const isWav = mimeType.includes('wav');
      const response = await fetch(
        `https://speech.googleapis.com/v1/speech:recognize?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            config: {
              encoding: isWav ? 'LINEAR16' : 'WEBM_OPUS',
              sampleRateHertz: isWav ? 16000 : 48000,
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
  lang: z.enum(['hi', 'or', 'en', 'bn']),
});

export async function handleTts(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = TtsInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  const { text, lang } = parsed.data;
  const { provider, key } = speechConfig(env);

  if (provider === 'public') {
    const audio = await publicTts(text, lang);
    if (audio) return ok({ audioBase64: audio, mimeType: 'audio/mpeg' });
    if (!key) return error(503, 'speech_not_configured');
  }
  if (!key || provider === 'none') return error(503, 'speech_not_configured');

  try {
    if (provider === 'sarvam' || provider === 'public') {
      const response = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'api-subscription-key': key,
        },
        body: JSON.stringify({
          text,
          language_code: SARVAM_LOCALE[lang] ?? 'hi-IN',
          speaker: 'ishita',
          model: 'bulbul:v3',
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
  lang: z.enum(['hi', 'or', 'en', 'bn']),
});

const DOC_TYPES = [
  'death_certificate',
  'aadhaar',
  'bank_passbook',
  'residence_proof',
  'ration_or_bpl_card',
  'age_proof',
  'school_enrolment_certificate',
  'disability_certificate',
  'income_certificate',
  'unknown',
] as const;

/**
 * Strict extraction schema. Anything the model adds that is not declared here
 * is stripped, so an ID number can never reach the browser, a log or a reply.
 */
const DocumentFields = z.object({
  document_type: z.enum(DOC_TYPES).default('unknown'),
  name: z.string().max(120).nullable().default(null),
  relative_name: z.string().max(120).nullable().default(null),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  issuing_office: z.string().max(160).nullable().default(null),
  has_seal: z.boolean().nullable().default(null),
  has_signature: z.boolean().nullable().default(null),
  expiry_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  age: z.number().int().min(1).max(120).nullable().default(null),
  district: z.string().max(60).nullable().default(null),
  readable: z.boolean().default(true),
  id_number_present: z.boolean().default(false),
});

export async function handleCheckDocument(body: unknown, env: Env): Promise<CoreResponse> {
  const parsed = DocumentInput.safeParse(body);
  if (!parsed.success) return error(400, 'bad_request');
  if (decodedSize(parsed.data.imageBase64) > MAX_BODY_BYTES) return error(413, 'too_large');

  const system = `You read ONE photo of an Indian government document. Report only what is clearly visible.
Return ONLY this JSON:
{"document_type":"one of: ${DOC_TYPES.join(', ')}","name":"holder's full name or null","relative_name":"father/husband name or null","date":"issue date as YYYY-MM-DD or null","issuing_office":"office name or null","has_seal":true|false|null,"has_signature":true|false|null,"expiry_date":"YYYY-MM-DD or null","age":number or null,"district":"district name as printed or null","readable":true|false,"id_number_present":true|false}
Rules that must be followed:
- NEVER transcribe, guess or repeat any ID number (Aadhaar number, account number, ration card number, registration number). Only set id_number_present.
- id_number_present is true if any such number is visible, and false otherwise.
- Set readable to false when the photo is blurry, dark, cut off, or not a document.
- Use null whenever a field is not clearly visible. Never invent a name, date, seal or district.
- Use "unknown" when the document type is not one of the listed values.
- No prose, no explanation, no markdown.`;

  try {
    const raw = await chatJSON(
      env,
      system,
      `The person expected a: ${parsed.data.docType}\nLanguage of the person: ${parsed.data.lang}`,
      {
        timeoutMs: 12000,
        images: [{ dataUrl: `data:${parsed.data.mimeType};base64,${parsed.data.imageBase64}` }],
      },
    );
    const result = DocumentFields.safeParse(raw);
    if (!result.success) return error(502, 'invalid_model_output');
    return ok({ fields: result.data });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message === 'llm_not_configured') return error(503, 'vision_not_configured');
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
