import type { Lang } from '../i18n';
import { CloudAsr, createAsr, VoiceError, WebSpeechAsr } from './asr';
import type { AsrProvider, AsrResult, ListenOptions, VoiceErrorCode } from './asr';
import { hasBrowserRecognition, setAsrOverride } from './config';
import { speak, stopSpeaking } from './tts';
import type { TtsProviderName } from './tts';

export type TurnStage = 'idle' | 'speaking' | 'listening' | 'thinking' | 'blocked';

export interface TurnEvents {
  onStage?: (stage: TurnStage) => void;
  onInterim?: (text: string) => void;
  onSpoken?: (provider: TtsProviderName) => void;
  onNotice?: (kind: 'no-audio' | 'mic-blocked' | 'network' | 'voice-unavailable') => void;
}

/** Failures that mean "this provider cannot serve us", not "you said nothing". */
const PROVIDER_FAILURES: VoiceErrorCode[] = [
  'unavailable',
  'network',
  'failed',
  'unsupported',
  // The browser's own recogniser can be permission-blocked even where plain
  // recording works, so the recorder-based provider gets a chance.
  'not-allowed',
  'service-not-allowed',
];

/** No listen call may run longer than this, whatever the provider does. */
const LISTEN_WATCHDOG_MS = 22000;

/**
 * Half-duplex turn-taking. The app never listens while it speaks: speak()
 * resolves first, then listen() runs. A tap on the mic stops speech and starts
 * listening immediately, which is the only way listening may pre-empt speech.
 */
export class TurnManager {
  private events: TurnEvents;
  private provider: AsrProvider | null = null;
  private stage: TurnStage = 'idle';
  private speechAbort: AbortController | null = null;
  private disposed = false;

  constructor(events: TurnEvents = {}) {
    this.events = events;
  }

  private setStage(stage: TurnStage) {
    this.stage = stage;
    this.events.onStage?.(stage);
  }

  getStage(): TurnStage {
    return this.stage;
  }

  async speak(lines: string[], lang: Lang): Promise<void> {
    if (this.disposed) return;
    this.setStage('speaking');
    const controller = new AbortController();
    this.speechAbort = controller;
    let silent = false;

    for (const line of lines) {
      if (controller.signal.aborted) break;
      const result = await speak(line, lang, {
        signal: controller.signal,
        onStart: () => this.setStage('speaking'),
      });
      this.events.onSpoken?.(result.provider);
      if (result.silent) silent = true;
    }

    this.speechAbort = null;
    if (silent && !controller.signal.aborted) this.events.onNotice?.('no-audio');
    if (!controller.signal.aborted) this.setStage('idle');
  }

  /** Tap-to-barge-in: stop speech immediately, then listen. */
  bargeIn(): void {
    this.cancelSpeech();
  }

  cancelSpeech(): void {
    this.speechAbort?.abort();
    this.speechAbort = null;
    stopSpeaking();
    if (this.stage === 'speaking') this.setStage('idle');
  }

  async listen(lang: Lang, opts: ListenOptions & { allowBargeIn?: boolean } = {}): Promise<AsrResult> {
    if (this.disposed) throw new VoiceError('aborted');
    if (this.stage === 'speaking') {
      if (opts.allowBargeIn) this.cancelSpeech();
      else throw new VoiceError('failed', 'half-duplex: cannot listen while speaking');
    }
    if (this.stage === 'listening') throw new VoiceError('failed', 'already listening');

    this.provider?.cancel();
    const primary = createAsr(lang);

    try {
      return await this.runProvider(lang, primary, opts);
    } catch (error) {
      const code = error instanceof VoiceError ? error.code : 'failed';

      // The browser cannot recognise this language: remember that and use the cloud.
      if (code === 'language-not-supported' && hasBrowserRecognition()) {
        const cloud = new CloudAsr();
        if (cloud.supports()) {
          try {
            const res = await this.runProvider(lang, cloud, opts);
            setAsrOverride(lang, 'cloud');
            return res;
          } catch (cloudError) {
            this.report(cloudError);
            throw cloudError;
          }
        }
      }

      // One provider could not serve us (no key, network, engine failure): try the other.
      if (PROVIDER_FAILURES.includes(code)) {
        const alternate = this.alternateProvider(primary);
        if (alternate) {
          try {
            const res = await this.runProvider(lang, alternate, opts);
            if (primary.name === 'webspeech' && alternate.name === 'cloud') {
              setAsrOverride(lang, 'cloud');
            }
            return res;
          } catch (alternateError) {
            this.report(alternateError);
            throw alternateError;
          }
        }
      }

      this.report(error);
      throw error;
    }
  }

  /** Run one provider under a hard watchdog so a silent engine cannot wedge the turn. */
  private async runProvider(
    lang: Lang,
    provider: AsrProvider,
    opts: ListenOptions & { allowBargeIn?: boolean },
  ): Promise<AsrResult> {
    this.provider = provider;
    this.setStage('listening');
    let timer: number | undefined;

    try {
      const result = await Promise.race([
        provider.listen(lang, {
          ...opts,
          timeoutMs: opts.timeoutMs ?? 14000,
          onInterim: (text) => {
            opts.onInterim?.(text);
            this.events.onInterim?.(text);
          },
        }),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => {
            try {
              provider.cancel();
            } catch {
              /* ignore */
            }
            reject(new VoiceError('timeout', 'listen watchdog'));
          }, LISTEN_WATCHDOG_MS);
        }),
      ]);
      this.setStage('idle');
      return result;
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  private alternateProvider(current: AsrProvider): AsrProvider | null {
    if (current.name === 'webspeech') {
      const cloud = new CloudAsr();
      return cloud.supports() ? cloud : null;
    }
    if (hasBrowserRecognition()) return new WebSpeechAsr();
    return null;
  }

  private report(error: unknown): void {
    const code = error instanceof VoiceError ? error.code : 'failed';
    if (code === 'not-allowed' || code === 'audio-capture') {
      this.setStage('blocked');
      this.events.onNotice?.('mic-blocked');
      return;
    }
    this.setStage('idle');
    if (code === 'network') this.events.onNotice?.('network');
    if (code === 'unavailable') this.events.onNotice?.('voice-unavailable');
  }

  /** Retry a language's provider choice once, used by the diagnostics page. */
  async probe(lang: Lang, kind: 'webspeech' | 'cloud', opts?: ListenOptions): Promise<AsrResult> {
    const provider: AsrProvider = kind === 'webspeech' ? new WebSpeechAsr() : new CloudAsr();
    this.provider?.cancel();
    this.provider = provider;
    this.setStage('listening');
    try {
      const result = await provider.listen(lang, opts);
      this.setStage('idle');
      return result;
    } catch (error) {
      this.setStage('idle');
      throw error;
    }
  }

  cancelListen(): void {
    this.provider?.cancel();
    this.provider = null;
    if (this.stage === 'listening') this.setStage('idle');
  }

  dispose(): void {
    this.disposed = true;
    this.cancelSpeech();
    this.provider?.cancel();
  }
}
