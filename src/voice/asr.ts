import type { Lang } from '../i18n';
import { hasBrowserRecognition, resolveAsrProvider, SPEECH_LOCALE } from './config';
import type { AsrProviderName } from './config';

export type VoiceErrorCode =
  | 'not-allowed'
  | 'audio-capture'
  | 'no-speech'
  | 'network'
  | 'aborted'
  | 'language-not-supported'
  | 'service-not-allowed'
  | 'timeout'
  | 'unsupported'
  /** The server has no speech provider configured (503). */
  | 'unavailable'
  | 'failed';

/** Set after a 503 so we stop re-recording audio nobody can transcribe. */
let cloudAsrDisabled = false;

export function cloudAsrUnavailable(): boolean {
  return cloudAsrDisabled;
}

export class VoiceError extends Error {
  code: VoiceErrorCode;
  constructor(code: VoiceErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = 'VoiceError';
  }
}

export interface AsrResult {
  text: string;
  alternatives: string[];
  /** null means "unknown", never "low": browsers report 0 when they do not know. */
  confidence: number | null;
  lang: Lang;
  provider: AsrProviderName;
}

export interface ListenOptions {
  onInterim?: (text: string) => void;
  /** Barge-in: stop anything that is still open before listening. */
  timeoutMs?: number;
}

export interface AsrProvider {
  name: AsrProviderName;
  supports(lang: Lang): boolean;
  listen(lang: Lang, opts?: ListenOptions): Promise<AsrResult>;
  cancel(): void;
}

/* -------------------------------------------------------------------------- */
/* Web Speech API                                                             */
/* -------------------------------------------------------------------------- */

interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface RecognitionResult {
  isFinal: boolean;
  0: RecognitionAlternative;
  length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionEventLike {
  resultIndex: number;
  results: { length: number; [index: number]: RecognitionResult };
}
interface RecognitionErrorLike {
  error: string;
  message?: string;
}
interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function mapRecognitionError(code: string): VoiceErrorCode {
  switch (code) {
    case 'not-allowed':
    case 'permission-denied':
      return 'not-allowed';
    case 'audio-capture':
      return 'audio-capture';
    case 'no-speech':
      return 'no-speech';
    case 'network':
      return 'network';
    case 'aborted':
      return 'aborted';
    case 'language-not-supported':
      return 'language-not-supported';
    case 'service-not-allowed':
      return 'service-not-allowed';
    default:
      return 'failed';
  }
}

export class WebSpeechAsr implements AsrProvider {
  name = 'webspeech' as const;
  private recognition: RecognitionLike | null = null;
  private settled = false;
  private rejectCurrent: ((error: Error) => void) | null = null;

  supports(lang: Lang): boolean {
    return hasBrowserRecognition() && Boolean(SPEECH_LOCALE[lang]);
  }

  listen(lang: Lang, opts: ListenOptions = {}): Promise<AsrResult> {
    return new Promise<AsrResult>((resolve, reject) => {
      const Ctor = recognitionCtor();
      if (!Ctor) {
        reject(new VoiceError('unsupported'));
        return;
      }

      this.settled = false;
      this.rejectCurrent = reject;

      let finalText = '';
      let alternatives: string[] = [];
      let confidence: number | null = null;
      let lastInterim = '';
      let timer: number | undefined;

      const recognition = new Ctor();
      this.recognition = recognition;
      recognition.lang = SPEECH_LOCALE[lang];
      // Never continuous on Android Chrome: it duplicates results.
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      const finish = (result: AsrResult | null, error?: VoiceError) => {
        if (this.settled) return;
        this.settled = true;
        if (timer) window.clearTimeout(timer);
        try {
          recognition.abort();
        } catch {
          /* already stopped */
        }
        this.recognition = null;
        this.rejectCurrent = null;
        if (error) reject(error);
        else if (result) resolve(result);
        else reject(new VoiceError('no-speech'));
      };

      recognition.onresult = (event) => {
        const collected: string[] = [];
        let finalConfidence: number | null = null;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const primary = result[0];
          const text = primary?.transcript?.trim() ?? '';
          if (text && !collected.includes(text)) collected.push(text);
          if (result.isFinal) {
            finalText = text || finalText;
            if (result.length > 1) {
              for (let a = 1; a < result.length; a += 1) {
                const alt = result[a]?.transcript?.trim();
                if (alt && !collected.includes(alt)) collected.push(alt);
              }
            }
            if (typeof primary?.confidence === 'number' && primary.confidence > 0) {
              finalConfidence = primary.confidence;
            }
          } else if (text) {
            lastInterim = text;
          }
        }
        alternatives = collected;
        if (finalConfidence !== null) confidence = finalConfidence;
        if (lastInterim) opts.onInterim?.(lastInterim);
      };

      recognition.onerror = (event) => {
        const code = mapRecognitionError(event.error);
        // A no-speech error with a usable interim transcript is still an answer.
        if (code === 'no-speech' && (finalText || lastInterim)) {
          finish({
            text: finalText || lastInterim,
            alternatives: alternatives.length ? alternatives : [finalText || lastInterim],
            confidence,
            lang,
            provider: this.name,
          });
          return;
        }
        finish(null, new VoiceError(code));
      };

      recognition.onend = () => {
        const text = finalText || lastInterim;
        if (!text) {
          finish(null, new VoiceError('no-speech'));
          return;
        }
        finish({
          text,
          alternatives: alternatives.length ? alternatives : [text],
          confidence,
          lang,
          provider: this.name,
        });
      };

      try {
        recognition.start();
      } catch {
        finish(null, new VoiceError('failed', 'could not start recognition'));
        return;
      }

      // Maximum utterance length, with one extra second for the engine to settle.
      timer = window.setTimeout(() => {
        try {
          recognition.stop();
        } catch {
          /* ignore */
        }
        window.setTimeout(() => {
          const text = finalText || lastInterim;
          if (!text) finish(null, new VoiceError('no-speech'));
          else
            finish({
              text,
              alternatives: alternatives.length ? alternatives : [text],
              confidence,
              lang,
              provider: this.name,
            });
        }, 700);
      }, opts.timeoutMs ?? 14000);
    });
  }

  cancel(): void {
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        /* ignore */
      }
    }
    if (!this.settled && this.rejectCurrent) {
      this.settled = true;
      this.rejectCurrent(new VoiceError('aborted'));
      this.rejectCurrent = null;
    }
    this.recognition = null;
  }
}

/* -------------------------------------------------------------------------- */
/* Cloud ASR with in-browser voice activity detection                         */
/* -------------------------------------------------------------------------- */

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < buffer.length; i += chunk) {
    binary += String.fromCharCode(...buffer.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export class CloudAsr implements AsrProvider {
  name = 'cloud' as const;
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private cancelled = false;
  private rejectCurrent: ((error: Error) => void) | null = null;

  supports(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined'
    );
  }

  async listen(lang: Lang, opts: ListenOptions = {}): Promise<AsrResult> {
    this.cancelled = false;
    let audioContext: AudioContext | null = null;
    let raf = 0;

    if (cloudAsrDisabled) throw new VoiceError('unavailable', 'no speech provider configured');

    try {
      // A permission prompt that is never answered must not wedge the app.
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        }),
        new Promise<never>((_, reject) => {
          window.setTimeout(() => reject(new VoiceError('not-allowed', 'microphone did not open')), 8000);
        }),
      ]);
      this.stream = stream;

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      this.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContext = new AudioCtx();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      await new Promise<void>((resolve) => {
        recorder.onstart = () => resolve();
        recorder.start(250);
      });

      const startedAt = performance.now();
      let quietSince = 0;
      const SILENCE_THRESHOLD = 0.012;
      const SILENCE_MS = 1500;
      const MAX_MS = 15000;
      const MIN_MS = 500;

      const tick = () => {
        if (this.cancelled) return;
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length);
        const now = performance.now();
        const elapsed = now - startedAt;
        if (rms < SILENCE_THRESHOLD) {
          if (!quietSince) quietSince = now;
          if (elapsed > MIN_MS && now - quietSince > SILENCE_MS) {
            try {
              recorder.stop();
            } catch {
              /* ignore */
            }
            return;
          }
        } else {
          quietSince = 0;
        }
        if (elapsed > MAX_MS) {
          try {
            recorder.stop();
          } catch {
            /* ignore */
          }
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);

      await stopped;
      this.stopTracks();
      if (this.cancelled) throw new VoiceError('aborted');

      const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
      if (blob.size < 800) throw new VoiceError('no-speech');

      return await this.transcribe(blob, mimeType || 'audio/webm', lang, opts);
    } catch (error) {
      this.stopTracks();
      if (error instanceof VoiceError) throw error;
      const name = (error as { name?: string })?.name ?? '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        throw new VoiceError('not-allowed');
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new VoiceError('audio-capture');
      }
      throw new VoiceError('failed');
    } finally {
      if (raf) cancelAnimationFrame(raf);
      if (audioContext) void audioContext.close().catch(() => undefined);
    }
  }

  private async transcribe(
    blob: Blob,
    mimeType: string,
    lang: Lang,
    opts: ListenOptions,
  ): Promise<AsrResult> {
    const audioBase64 = await blobToBase64(blob);
    let lastError: VoiceError = new VoiceError('failed');

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const response = await fetch('/api/asr', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ audioBase64, mimeType, lang }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          if (response.status === 503) {
            cloudAsrDisabled = true;
            throw new VoiceError('unavailable', body.error ?? 'speech_not_configured');
          }
          if (response.status === 429) throw new VoiceError('failed', 'rate limited');
          throw new VoiceError('network', body.error ?? `http ${response.status}`);
        }
        const data = (await response.json()) as {
          text?: string;
          confidence?: number | null;
          alternatives?: string[];
        };
        const text = (data.text ?? '').trim();
        if (!text) {
          opts.onInterim?.('');
          throw new VoiceError('no-speech');
        }
        return {
          text,
          alternatives: data.alternatives?.length ? data.alternatives : [text],
          confidence: typeof data.confidence === 'number' ? data.confidence : null,
          lang,
          provider: 'cloud',
        };
      } catch (error) {
        lastError = error instanceof VoiceError ? error : new VoiceError('network');
        if (
          lastError.code === 'no-speech' ||
          lastError.code === 'aborted' ||
          lastError.code === 'unavailable'
        ) {
          throw lastError;
        }
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
    throw lastError;
  }

  private stopTracks(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.recorder = null;
  }

  cancel(): void {
    this.cancelled = true;
    try {
      this.recorder?.stop();
    } catch {
      /* ignore */
    }
    this.stopTracks();
    if (this.rejectCurrent) {
      this.rejectCurrent(new VoiceError('aborted'));
      this.rejectCurrent = null;
    }
  }
}

/**
 * Pick a provider for the language. If the browser has no recognition at all,
 * every language uses the cloud, and if the chosen provider says the language is
 * unsupported we try the other one once.
 */
export function createAsr(lang: Lang): AsrProvider {
  const wanted = resolveAsrProvider(lang);
  if (!hasBrowserRecognition()) return new CloudAsr();
  if (wanted === 'cloud') return new CloudAsr();
  return new WebSpeechAsr();
}
