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
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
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
      let startTimer: number | undefined;
      let sawStart = false;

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
        if (startTimer) window.clearTimeout(startTimer);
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

      recognition.onstart = () => {
        sawStart = true;
      };
      recognition.onaudiostart = () => {
        sawStart = true;
      };
      recognition.onsoundstart = () => {
        sawStart = true;
      };
      recognition.onspeechstart = () => {
        sawStart = true;
      };

      recognition.onresult = (event) => {
        sawStart = true;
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
        sawStart = true;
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

      // Electron and some Chromium builds expose SpeechRecognition but never
      // start the engine: no event, no error, so the turn would sit still.
      startTimer = window.setTimeout(() => {
        if (sawStart) return;
        finish(null, new VoiceError('unavailable', 'recogniser never started'));
      }, 5000);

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

function downsampleTo16k(chunks: Float32Array[], inputRate: number): Int16Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const merged = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  let resampled: Float32Array;
  if (inputRate === targetRate) {
    resampled = merged;
  } else {
    const ratio = inputRate / targetRate;
    const outLength = Math.max(1, Math.floor(merged.length / ratio));
    resampled = new Float32Array(outLength);
    // Box-average over each input window to prevent high-frequency aliasing.
    for (let i = 0; i < outLength; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j += 1) {
        sum += merged[j];
        count += 1;
      }
      resampled[i] = count > 0 ? sum / count : merged[start] ?? 0;
    }
  }

  // Gentle auto-gain for quiet laptop mics so speech isn't lost in quantization.
  let peak = 0;
  for (let i = 0; i < resampled.length; i += 1) {
    const abs = Math.abs(resampled[i]);
    if (abs > peak) peak = abs;
  }
  const gain = peak > 0.015 && peak < 0.6 ? Math.min(8, 0.7 / peak) : 1;

  const out = new Int16Array(resampled.length);
  for (let i = 0; i < resampled.length; i += 1) {
    const s = Math.max(-1, Math.min(1, resampled[i] * gain));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function encodeWav16k(chunks: Float32Array[], inputRate: number): Blob {
  const pcm = downsampleTo16k(chunks, inputRate);
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 16000 * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i += 1) {
    view.setInt16(44 + i * 2, pcm[i], true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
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
  private stopRecording: (() => void) | null = null;
  private cancelled = false;
  private rejectCurrent: ((error: Error) => void) | null = null;

  supports(): boolean {
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    return (
      !cloudAsrDisabled &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      (Boolean(AudioCtx) || typeof MediaRecorder !== 'undefined')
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

      const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') {
        await audioContext.resume().catch(() => undefined);
      }
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      const pcmChunks: Float32Array[] = [];
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      const mute = audioContext.createGain();
      mute.gain.value = 0;
      source.connect(processor);
      processor.connect(mute);
      mute.connect(audioContext.destination);

      let resolveStopped: (() => void) | null = null;
      const stopped = new Promise<void>((resolve) => {
        resolveStopped = resolve;
      });
      let finished = false;
      const finishRecording = () => {
        if (finished) return;
        finished = true;
        processor.onaudioprocess = null;
        try {
          processor.disconnect();
          mute.disconnect();
          source.disconnect();
        } catch {
          /* ignore */
        }
        resolveStopped?.();
      };
      this.stopRecording = finishRecording;

      processor.onaudioprocess = (event) => {
        if (finished || this.cancelled) return;
        const input = event.inputBuffer.getChannelData(0);
        pcmChunks.push(new Float32Array(input));
      };

      const samples = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;
      const startedAt = performance.now();
      let sawSpeech = false;
      let quietSince = 0;
      const SILENCE_THRESHOLD = 0.012;
      const SILENCE_MS = 1200;
      const NO_SPEECH_MS = 6500;
      const MAX_MS = opts.timeoutMs ?? 15000;

      const tick = () => {
        if (this.cancelled || finished) return;
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length);
        const now = performance.now();
        const elapsed = now - startedAt;

        if (rms >= SILENCE_THRESHOLD) {
          sawSpeech = true;
          quietSince = 0;
        } else {
          if (!quietSince) quietSince = now;
          if (sawSpeech && now - quietSince > SILENCE_MS) {
            finishRecording();
            return;
          }
          if (!sawSpeech && elapsed > NO_SPEECH_MS) {
            finishRecording();
            return;
          }
        }
        if (elapsed > MAX_MS) {
          finishRecording();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);

      await stopped;
      const sampleRate = audioContext.sampleRate;
      this.stopTracks();
      if (this.cancelled) throw new VoiceError('aborted');
      if (!sawSpeech || pcmChunks.length === 0) throw new VoiceError('no-speech');

      const blob = encodeWav16k(pcmChunks, sampleRate);
      if (blob.size < 1600) throw new VoiceError('no-speech');

      return await this.transcribe(blob, 'audio/wav', lang, opts);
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
    this.stopRecording = null;
  }

  cancel(): void {
    this.cancelled = true;
    try {
      this.stopRecording?.();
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
