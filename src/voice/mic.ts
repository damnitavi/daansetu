import { isSecureForMic } from './config';

/**
 * Ask for the microphone for real and let go of it immediately.
 *
 * The Permissions API is not trustworthy here: Chromium in an embedded app
 * reports `denied` while `getUserMedia` succeeds, and some builds report
 * `denied` before the person has ever been asked. Only an actual failed
 * getUserMedia call means the microphone cannot be used.
 */
export type MicProbe = 'granted' | 'denied' | 'no-device' | 'unsupported' | 'insecure';

const PROBE_TIMEOUT_MS = 8000;

export async function probeMicrophone(): Promise<MicProbe> {
  if (typeof window === 'undefined') return 'unsupported';
  if (!isSecureForMic()) return 'insecure';
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';

  let timer: number | undefined;
  try {
    const stream = await Promise.race([
      navigator.mediaDevices.getUserMedia({ audio: true }),
      new Promise<null>((resolve) => {
        // An unanswered prompt must not freeze the app; assume it is pending.
        timer = window.setTimeout(() => resolve(null), PROBE_TIMEOUT_MS);
      }),
    ]);
    if (timer) window.clearTimeout(timer);
    if (!stream) return 'granted'; // prompt pending: not a refusal
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (error) {
    if (timer) window.clearTimeout(timer);
    const name = (error as { name?: string })?.name ?? '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      return 'denied';
    }
    if (
      name === 'NotFoundError' ||
      name === 'DevicesNotFoundError' ||
      name === 'NotReadableError' ||
      name === 'OverconstrainedError'
    ) {
      return 'no-device';
    }
    return 'unsupported';
  }
}
