import { afterEach, describe, expect, it, vi } from 'vitest';
import { CloudAsr } from './asr';
import { TurnManager } from './turn';

describe('TurnManager diagnostics probe', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('times out a cloud probe that never settles', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });
    vi.spyOn(CloudAsr.prototype, 'listen').mockImplementation(
      () => new Promise<never>(() => undefined),
    );

    const turn = new TurnManager();
    const result = turn.probe('hi', 'cloud');
    const assertion = expect(result).rejects.toMatchObject({ code: 'timeout' });

    await vi.advanceTimersByTimeAsync(22_000);
    await assertion;
    expect(turn.getStage()).toBe('idle');
    turn.dispose();
  });
});
