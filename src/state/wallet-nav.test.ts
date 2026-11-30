import { describe, expect, it } from 'vitest';
import { reducer } from './machine';
import { createInitialState } from './session';

/** The wallet and the scanner are reachable at any point, and leave the flow where they found it. */
describe('wallet navigation', () => {
  function results() {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    state = reducer(state, { type: 'TAP_NUMBER', value: 45 });
    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Khordha' });
    state = reducer(state, { type: 'ANSWER', value: true });
    state = reducer(state, { type: 'ANSWER', value: true });
    return state;
  }

  it('opens from the results screen and goes back to it', () => {
    let state = results();
    expect(state.screen).toBe('RESULTS');

    state = reducer(state, { type: 'OPEN_WALLET' });
    expect(state.screen).toBe('WALLET');
    expect(state.returnScreen).toBe('RESULTS');
    expect(state.prompt.then).toBe('none');

    state = reducer(state, { type: 'CLOSE_WALLET' });
    expect(state.screen).toBe('RESULTS');
  });

  it('does nothing before a language is chosen', () => {
    const state = createInitialState({ lang: null });
    expect(reducer(state, { type: 'OPEN_WALLET' }).screen).toBe('LANG_SELECT');
  });

  it('keeps the document queue when opened from the scan screen', () => {
    let state = results();
    state = reducer(state, { type: 'TAP_CONTINUE' });
    const queue = state.docQueue;
    state = reducer(state, { type: 'OPEN_WALLET' });
    expect(state.returnScreen).toBe('DOCUMENTS');
    state = reducer(state, { type: 'CLOSE_WALLET' });
    expect(state.screen).toBe('DOCUMENTS');
    expect(state.docQueue).toEqual(queue);
  });

  it('scans from anywhere, even with no scheme flow running', () => {
    let state = createInitialState({ lang: 'en' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'en' });
    state = reducer(state, { type: 'OPEN_WALLET' });
    state = reducer(state, { type: 'OPEN_SCAN' });
    expect(state.screen).toBe('SCAN');
    expect(state.prompt.then).toBe('none');

    state = reducer(state, { type: 'CLOSE_SCAN' });
    expect(state.screen).toBe('EVENT_CAPTURE');
  });
});
