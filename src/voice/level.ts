/**
 * A small mic level meter for the waveform and the noise hint. It is best
 * effort: if a second getUserMedia stream cannot be opened while recognition is
 * running, the UI falls back to a CSS animation and nothing breaks.
 */
export interface LevelMeter {
  start(): Promise<boolean>;
  stop(): void;
  level(): number;
  /** Average level over the first moments of the stream, 0..1. */
  peak(): number;
}

export function createLevelMeter(): LevelMeter {
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let samples: Float32Array<ArrayBuffer> | null = null;
  let current = 0;
  let maxSeen = 0;
  let raf = 0;

  return {
    async start(): Promise<boolean> {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const AudioCtx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        context = new AudioCtx();
        if (context.state === 'suspended') {
          await context.resume().catch(() => undefined);
        }
        const source = context.createMediaStreamSource(stream);
        analyser = context.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        samples = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;
        maxSeen = 0;

        const tick = () => {
          if (!analyser || !samples) return;
          analyser.getFloatTimeDomainData(samples);
          let sum = 0;
          for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
          current = Math.min(1, Math.sqrt(sum / samples.length) * 6);
          if (current > maxSeen) maxSeen = current;
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return true;
      } catch {
        return false;
      }
    },
    stop(): void {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (context) void context.close().catch(() => undefined);
      context = null;
      analyser = null;
      samples = null;
      current = 0;
    },
    level(): number {
      return current;
    },
    peak(): number {
      return maxSeen;
    },
  };
}
