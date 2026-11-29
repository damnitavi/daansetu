import { describe, expect, it } from 'vitest';
import { pendingFacts, reducer } from './machine';
import { createInitialState, resultsFor } from './session';

/**
 * The tap-only path must complete the whole widow scenario with no microphone:
 * every spoken question has a button that moves the flow forward.
 */
describe('tap-only widow scenario', () => {
  it('runs from language pick to goodbye', () => {
    let state = createInitialState({ lang: null });

    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    expect(state.screen).toBe('EVENT_CAPTURE');
    expect(state.prompt.then).toBe('listen');

    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    expect(state.screen).toBe('ASK_FACT');
    expect(state.question).toBe('age');

    state = reducer(state, { type: 'TAP_NUMBER', value: 45 });
    expect(state.question).toBe('district');

    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Khordha' });
    expect(state.question).toBe('has_bank_account');

    state = reducer(state, { type: 'ANSWER', value: true });
    expect(state.screen).toBe('CONFIRM');

    state = reducer(state, { type: 'ANSWER', value: true });
    expect(state.screen).toBe('RESULTS');
    expect(resultsFor(state).all.length).toBe(3);
    expect(resultsFor(state).all[0].verdict).toBe('eligible');

    state = reducer(state, { type: 'TAP_CONTINUE' });
    expect(state.screen).toBe('DOCUMENTS');
    expect(state.docQueue.length).toBeGreaterThan(0);

    let guard = 0;
    while (state.screen === 'DOCUMENTS' && guard < 10) {
      state = reducer(state, { type: 'ANSWER', value: true });
      guard += 1;
    }
    expect(state.screen).toBe('CHECKLIST');
    expect(Object.values(state.docStatus).every((value) => value === true)).toBe(true);

    state = reducer(state, { type: 'TAP_CONTINUE' });
    expect(state.screen).toBe('SWEEP');

    state = reducer(state, { type: 'ANSWER', value: false });
    expect(state.screen).toBe('END');
  });

  it('re-asks only the fact that is wrong', () => {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    state = reducer(state, { type: 'TAP_NUMBER', value: 45 });
    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Khordha' });
    state = reducer(state, { type: 'ANSWER', value: true });
    expect(state.screen).toBe('CONFIRM');

    state = reducer(state, { type: 'ANSWER', value: false });
    expect(state.screen).toBe('CONFIRM_WRONG');

    state = reducer(state, { type: 'TAP_WRONG', fact: 'age' });
    expect(state.screen).toBe('ASK_FACT');
    expect(state.question).toBe('age');
    expect(state.facts.district).toBe('Khordha');
    expect(state.facts.has_bank_account).toBe(true);
  });

  it('offers the switch when Odia is spoken in Hindi mode, and keeps facts', () => {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    state = reducer(state, {
      type: 'HEARD',
      text: 'ମୋ ସ୍ୱାମୀ ଚାଲିଗଲେ ଏବଂ ମୋ ବୟସ 45',
      alternatives: [],
      confidence: null,
    });
    expect(state.langOffer).toBe('or');

    state = reducer(state, { type: 'ANSWER', value: true });
    expect(state.lang).toBe('or');
    expect(state.langOffer).toBeNull();
  });

  it('takes the first recogniser alternative that parses', () => {
    let state = createInitialState({ lang: 'en' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'en' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    state = reducer(state, { type: 'TAP_NUMBER', value: 45 });
    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Khordha' });
    expect(state.question).toBe('has_bank_account');

    state = reducer(state, {
      type: 'HEARD',
      text: 'mm hmm',
      alternatives: ['mm hmm', 'yes I have'],
      confidence: 0.4,
    });
    expect(state.facts.has_bank_account).toBe(true);
    expect(state.screen).toBe('CONFIRM');
  });

  it('lets someone skip a fact they do not know instead of asking again', () => {
    let state = createInitialState({ lang: 'en' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'en' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    state = reducer(state, { type: 'TAP_NUMBER', value: 45 });
    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Khordha' });
    const asked = state.question;
    expect(asked).toBeTruthy();

    state = reducer(state, { type: 'SKIP_FACT' });
    expect(state.skipped[asked as string]).toBe(true);
    expect(pendingFacts(state)).not.toContain(asked);
    expect(state.question).not.toBe(asked);
  });

  it('leaves the supported path when the problem is something else', () => {
    let state = createInitialState({ lang: 'en' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'en' });
    state = reducer(state, { type: 'TAP_SOMETHING_ELSE' });
    expect(state.screen).toBe('OUT_OF_SCOPE');
  });

  it('stops asking for the daughter class when there is no daughter in school', () => {
    let state = createInitialState({ lang: 'en' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'en' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'GIRL_IN_SCHOOL' });
    expect(state.question).toBe('district');
    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Khordha' });
    expect(state.question).toBe('daughter_in_school');
    state = reducer(state, { type: 'ANSWER', value: false });
    expect(state.question).toBe('has_bank_account');
    expect(pendingFacts(state)).not.toContain('daughter_class');
  });

  it('explains a rejection and returns to where it was opened', () => {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });

    state = reducer(state, { type: 'OPEN_REJECTION' });
    expect(state.screen).toBe('REJECTION_FIX');
    expect(state.returnScreen).toBe('ASK_FACT');

    state = reducer(state, { type: 'TAP_REJECTION', code: 'NAME_MISMATCH' });
    expect(state.rejection.code).toBe('NAME_MISMATCH');
    expect(state.prompt.lines[0].length).toBeGreaterThan(10);

    state = reducer(state, { type: 'CLOSE_REJECTION' });
    expect(state.screen).toBe('ASK_FACT');
    expect(state.question).toBe('age');
  });

  it('recovers from silence with one re-prompt then idles', () => {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });

    state = reducer(state, { type: 'VOICE_PROBLEM', code: 'no-speech' });
    expect(state.prompt.then).toBe('listen');

    state = reducer(state, { type: 'VOICE_PROBLEM', code: 'no-speech' });
    expect(state.prompt.then).toBe('none');
    expect(state.prompt.lines[0]).toContain('तैयार');
  });

  it('falls back to tap-only when the microphone is blocked', () => {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    state = reducer(state, { type: 'VOICE_PROBLEM', code: 'not-allowed' });
    expect(state.voiceDown).toBe(true);
    expect(state.micBlocked).toBe(true);
    expect(state.prompt.then).toBe('none');

    // The buttons still complete the flow.
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    expect(state.screen).toBe('ASK_FACT');
  });

  it('records a family for the helper tracker, with no personal data', () => {
    let state = createInitialState({ lang: 'hi' });
    state = reducer(state, { type: 'PICK_LANG', lang: 'hi' });
    state = reducer(state, { type: 'TAP_EVENT', event: 'DEATH_IN_FAMILY' });
    state = reducer(state, { type: 'TAP_NUMBER', value: 50 });
    state = reducer(state, { type: 'TAP_DISTRICT', id: 'Puri' });
    state = reducer(state, { type: 'ANSWER', value: false });
    state = reducer(state, { type: 'ANSWER', value: true });
    state = reducer(state, { type: 'TAP_CONTINUE' });
    while (state.screen === 'DOCUMENTS') {
      state = reducer(state, { type: 'ANSWER', value: true });
    }
    state = reducer(state, { type: 'NEXT_FAMILY' });

    expect(state.families).toHaveLength(1);
    const row = state.families[0];
    expect(Object.keys(row).sort()).toEqual([
      'createdAt',
      'documentsPending',
      'id',
      'language',
      'schemesFound',
    ]);
    expect(state.screen).toBe('EVENT_CAPTURE');
    expect(state.lang).toBe('hi');
  });
});
