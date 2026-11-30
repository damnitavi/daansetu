import type { Lang } from '../i18n';
import { t } from '../i18n';
import { factSpec, FACT_REGISTRY, isKnown } from '../understand/facts';
import type { FactKey, Facts } from '../understand/facts';
import type { EventCode } from '../understand/lexicons';
import { FACT_KEYWORDS } from '../understand/lexicons';
import { districtById } from '../understand/districts';
import {
  normalize,
  parseDistrict,
  parseNumber,
  parseYesNo,
  shouldOfferLanguageSwitch,
} from '../understand/parsers';
import type { YesNo } from '../understand/parsers';
import { RULES, documentsFor, factsForEvents, rankResults } from '../rules/engine';
import type { Evaluation } from '../rules/engine';
import { noteFor } from '../rules/reasons';
import { rejectionEntry, normalizeCode } from '../rules/rejection';
import type { RejectionCode } from '../rules/rejection';
import { docName, docWhere, schemeReason } from '../utils/checklist';
import type { FamilyRow } from '../utils/storage';
import { createInitialState } from './session';
import type { Prompt, Screen, State } from './session';

/* -------------------------------------------------------------------------- */
/* Actions                                                                    */
/* -------------------------------------------------------------------------- */

export type Action =
  | { type: 'PICK_LANG'; lang: Lang }
  | { type: 'SET_LANG'; lang: Lang }
  | { type: 'HEARD'; text: string; alternatives: string[]; confidence: number | null }
  | { type: 'INTERIM'; text: string }
  | { type: 'VOICE_PROBLEM'; code: string }
  | {
      type: 'EVENTS_DETECTED';
      events: EventCode[];
      facts: Facts;
      confidence: number;
      needsClarification: boolean;
      source: 'llm' | 'keyword';
    }
  | { type: 'CLASSIFIED'; code: string }
  | { type: 'ANSWER'; value: boolean }
  | { type: 'TAP_NUMBER'; value: number }
  | { type: 'TAP_DISTRICT'; id: string }
  | { type: 'TAP_EVENT'; event: EventCode }
  | { type: 'TAP_SOMETHING_ELSE' }
  | { type: 'SKIP_FACT' }
  | { type: 'TAP_REJECTION'; code: string }
  | { type: 'TAP_CONTINUE' }
  | { type: 'TAP_WRONG'; fact: 'age' | 'district' | 'events' }
  | { type: 'MORE_SCHEMES' }
  | { type: 'OPEN_REJECTION' }
  | { type: 'CLOSE_REJECTION' }
  | { type: 'TOGGLE_HELPER' }
  | { type: 'NEXT_FAMILY' }
  | { type: 'CLEAR_FAMILIES' }
  | { type: 'OPEN_TRACKER' }
  | { type: 'CLOSE_TRACKER' }
  | { type: 'OPEN_WALLET' }
  | { type: 'CLOSE_WALLET' }
  | { type: 'OPEN_SCAN' }
  | { type: 'CLOSE_SCAN' }
  | { type: 'RESTART' }
  | { type: 'RETRY_LISTEN' }
  | { type: 'SET_OFFLINE'; offline: boolean }
  | { type: 'SET_MIC_BLOCKED'; blocked: boolean }
  | { type: 'TAP_ONLY' };

/* -------------------------------------------------------------------------- */
/* Small helpers                                                              */
/* -------------------------------------------------------------------------- */

function withPrompt(
  state: State,
  lines: string[],
  then: 'listen' | 'none',
  emphasis?: number,
): State {
  const prompt: Prompt = {
    id: state.prompt.id + 1,
    lines,
    then,
    emphasis: emphasis ?? Math.max(0, lines.length - 1),
  };
  return { ...state, prompt };
}

function speechOff(state: State): State {
  return withPrompt(state, [], 'none');
}

const EVENT_TEXT_KEY: Record<EventCode, string> = {
  DEATH_IN_FAMILY: 'event_short_death',
  GIRL_IN_SCHOOL: 'event_short_girl',
  DISABILITY_ILLNESS: 'event_short_disability',
};

export function eventText(state: State): string {
  const parts = state.events.map((event) => t(state.lang, EVENT_TEXT_KEY[event]));
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} ${t(state.lang, 'and_word')} ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} ${t(state.lang, 'and_word')} ${parts[parts.length - 1]}`;
}

function districtLabel(state: State, value: unknown): string {
  const district = districtById(typeof value === 'string' ? value : null);
  if (!district) return '—';
  return district[state.lang] ?? district.en;
}

function factFrequency(events: EventCode[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const rule of RULES) {
    if (!events.includes(rule.event)) continue;
    for (const condition of rule.conditions) {
      counts[condition.fact] = (counts[condition.fact] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * The union of facts the selected events need, minus what is known, filtered by
 * askWhen, capped at four questions: the ones used by the most rules.
 */
export function pendingFacts(state: State): FactKey[] {
  const candidates = factsForEvents(state.events).filter((key) => {
    if (isKnown(state.facts, key)) return false;
    if (state.skipped[key]) return false;
    const spec = factSpec(key);
    if (spec.askWhen && !spec.askWhen(state.facts)) return false;
    return true;
  });
  if (candidates.length <= 4) return candidates;
  const counts = factFrequency(state.events);
  const order = FACT_REGISTRY.map((f) => f.key);
  const chosen = [...candidates]
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
    .slice(0, 4);
  return chosen.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

function questionPrompt(state: State, extra: string[] = []): State {
  const key = state.question;
  if (!key) return advanceQuestion(state);
  const attempts = state.attempts[key] ?? 0;
  const lines = [t(state.lang, factSpec(key).questionKey), ...(attempts > 0 ? [t(state.lang, 'tap_hint')] : []), ...extra];
  const tapOnly = state.tapOnly[key] === true;
  return withPrompt(
    { ...state, screen: 'ASK_FACT' as Screen, silenceCount: 0, networkRetries: 0 },
    lines,
    tapOnly ? 'none' : 'listen',
  );
}

function advanceQuestion(state: State): State {
  const pending = pendingFacts(state);
  if (pending.length === 0) return enterConfirm(state);
  const question = pending[0];
  return questionPrompt({ ...state, question, weakGuess: null });
}

function answerFact(state: State, key: FactKey, value: unknown): State {
  const facts: Facts = { ...state.facts, [key]: value as Facts[FactKey] };
  if (key === 'daughter_in_school' && value === false) delete facts.daughter_class;
  const attempts = { ...state.attempts, [key]: 0 };
  return advanceQuestion({
    ...state,
    facts,
    attempts,
    weakGuess: null,
    silenceCount: 0,
    networkRetries: 0,
  });
}

/* -------------------------------------------------------------------------- */
/* Entrances                                                                  */
/* -------------------------------------------------------------------------- */

export function startConversation(state: State, lang: Lang): State {
  const base: State = { ...state, lang, langChosen: true, screen: 'EVENT_CAPTURE' };
  // The consent line is spoken once, after the greeting and before the first
  // microphone use. The greeting stays the headline on screen.
  return withPrompt(base, [t(lang, 'greeting'), t(lang, 'ui_consent_short')], 'listen', 0);
}

function enterConfirm(state: State): State {
  const lang = state.lang;
  const age = isKnown(state.facts, 'age') ? String(state.facts.age) : '—';
  const district = districtLabel(state, state.facts.district);
  const lines = [t(lang, 'confirm_intro', { age, district, event_text: eventText(state) })];

  if (isKnown(state.facts, 'has_bank_account')) {
    lines.push(
      t(lang, 'confirm_fact_line', {
        label: t(lang, 'fact_bank'),
        value: state.facts.has_bank_account ? t(lang, 'ui_yes') : t(lang, 'ui_no'),
      }),
    );
  }
  if (isKnown(state.facts, 'daughter_class')) {
    lines.push(
      t(lang, 'confirm_fact_line', {
        label: t(lang, 'fact_daughter_class'),
        value: String(state.facts.daughter_class),
      }),
    );
  }
  if (isKnown(state.facts, 'has_disability_cert')) {
    lines.push(
      t(lang, 'confirm_fact_line', {
        label: t(lang, 'fact_disability_cert'),
        value: state.facts.has_disability_cert ? t(lang, 'ui_yes') : t(lang, 'ui_no'),
      }),
    );
  }
  lines.push(t(lang, 'confirm_question'));

  return withPrompt(
    { ...state, screen: 'CONFIRM', question: null, silenceCount: 0, networkRetries: 0 },
    lines,
    'listen',
  );
}

function resultsSpeech(state: State, evaluations: Evaluation[]): string[] {
  const lang = state.lang;
  if (evaluations.length === 0) return [t(lang, 'results_none')];
  const lines = [t(lang, 'results_intro')];
  const notes = new Set<string>();
  for (const evaluation of evaluations) {
    const name = evaluation.rule.names[lang] ?? evaluation.rule.names.en;
    const reason = schemeReason(evaluation, lang);
    if (evaluation.verdict === 'eligible' && reason) {
      lines.push(t(lang, 'scheme_eligible', { scheme: name, reason }));
    } else {
      lines.push(t(lang, 'scheme_unsure', { scheme: name }));
    }
    for (const note of evaluation.notes) {
      notes.add(noteFor(note, lang));
    }
  }
  lines.push(...notes);
  return lines;
}

function enterResults(state: State): State {
  const results = rankResults(state.events, state.facts, state.showMore ? 10 : 3);
  const lines = resultsSpeech(state, results.all);
  return withPrompt(
    {
      ...state,
      screen: 'RESULTS',
      question: null,
      resultsLimit: state.showMore ? 10 : 3,
      silenceCount: 0,
      networkRetries: 0,
    },
    lines,
    'listen',
  );
}

function docPrompt(state: State, extra?: string): State {
  const lang = state.lang;
  const id = state.docQueue[state.docIndex];
  if (!id) return enterChecklist(state);
  const lines = [t(lang, 'doc_ask_have', { doc: docName(id, lang) })];
  if (extra) lines.unshift(extra);
  return withPrompt(
    { ...state, screen: 'DOCUMENTS', question: null, silenceCount: 0, networkRetries: 0 },
    lines,
    'listen',
  );
}

function enterDocuments(state: State): State {
  const evaluations = rankResults(state.events, state.facts, 10).all;
  const queue = documentsFor(evaluations, 6);
  if (queue.length === 0) return enterChecklist({ ...state, docQueue: [], docIndex: 0 });
  const next: State = { ...state, docQueue: queue, docIndex: 0, docStatus: { ...state.docStatus } };
  const lang = state.lang;
  const first = queue[0];
  return withPrompt(
    { ...next, screen: 'DOCUMENTS', question: null },
    [t(lang, 'docs_intro', { count: queue.length }), t(lang, 'doc_ask_have', { doc: docName(first, lang) })],
    'listen',
  );
}

function answerDocument(state: State, has: boolean): State {
  const id = state.docQueue[state.docIndex];
  if (!id) return enterChecklist(state);
  const lang = state.lang;
  const docStatus = { ...state.docStatus, [id]: has };
  const next: State = { ...state, docStatus, docIndex: state.docIndex + 1 };
  const where = has
    ? undefined
    : t(lang, 'doc_where_to_get', { doc: docName(id, lang), where: docWhere(id, lang) });
  return docPrompt(next, where);
}

function enterChecklist(state: State): State {
  return withPrompt(
    { ...state, screen: 'CHECKLIST', question: null, silenceCount: 0, networkRetries: 0 },
    [t(state.lang, 'free_warning')],
    'none',
  );
}

function enterSweep(state: State): State {
  return withPrompt(
    { ...state, screen: 'SWEEP', question: null, silenceCount: 0, networkRetries: 0 },
    [t(state.lang, 'sweep_ask')],
    'listen',
  );
}

function enterEnd(state: State): State {
  return withPrompt({ ...state, screen: 'END', question: null }, [t(state.lang, 'goodbye')], 'none');
}

function enterOutOfScope(state: State): State {
  return withPrompt(
    { ...state, screen: 'OUT_OF_SCOPE', question: null, silenceCount: 0 },
    [t(state.lang, 'out_of_scope')],
    'none',
  );
}

function wrongPrompt(state: State): State {
  return withPrompt(
    { ...state, screen: 'CONFIRM_WRONG', question: null, silenceCount: 0 },
    [t(state.lang, 'confirm_wrong_which')],
    'listen',
  );
}

function enterEventCapture(state: State): State {
  return withPrompt(
    {
      ...state,
      screen: 'EVENT_CAPTURE',
      question: null,
      clarifyCount: 0,
      showEventChoices: false,
      silenceCount: 0,
      networkRetries: 0,
    },
    [t(state.lang, 'ask_event')],
    'listen',
  );
}

function showRejection(state: State, code: RejectionCode): State {
  const lang = state.lang;
  const entry = rejectionEntry(code);
  const language: Lang = entry.explain?.[lang] ? lang : 'en';
  const lines = [entry.explain[language], entry.fix[language], t(lang, 'unsure_confirm_office')];
  return withPrompt({ ...state, screen: 'REJECTION_FIX', rejection: { code } }, lines, 'none');
}

function openRejection(state: State): State {
  if (!state.langChosen) return state;
  const returnScreen = state.screen === 'REJECTION_FIX' ? state.returnScreen : state.screen;
  return withPrompt(
    {
      ...state,
      screen: 'REJECTION_FIX',
      rejection: { code: null },
      returnScreen,
      question: null,
      silenceCount: 0,
    },
    [t(state.lang, 'rejection_ask')],
    'listen',
  );
}

function closeRejection(state: State): State {
  return restate({ ...state, screen: state.returnScreen, rejection: { code: null } });
}

function openWalletScreen(state: State): State {
  if (!state.langChosen) return state;
  const returnScreen = state.screen === 'WALLET' ? state.returnScreen : state.screen;
  return withPrompt(
    { ...state, screen: 'WALLET', returnScreen, question: null, silenceCount: 0 },
    [t(state.lang, 'ui_wallet'), t(state.lang, 'wallet_privacy')],
    'none',
  );
}

function closeWalletScreen(state: State): State {
  if (state.screen !== 'WALLET') return state;
  return restate({ ...state, screen: state.returnScreen });
}

/** Standalone scan: choose a paper, then photograph it. Works without the flow. */
function openScanScreen(state: State): State {
  const returnScreen = ['SCAN', 'WALLET'].includes(state.screen)
    ? state.returnScreen
    : state.screen;
  return withPrompt(
    { ...state, screen: 'SCAN', returnScreen, question: null, silenceCount: 0 },
    [t(state.lang, 'scan_intro')],
    'none',
  );
}

/** Rebuild the current screen's prompt, used after a language change. */
export function restate(state: State): State {
  const s = { ...state, langOffer: null };
  switch (s.screen) {
    case 'LANG_SELECT':
      return withPrompt(s, [], 'none');
    case 'EVENT_CAPTURE': {
      if (s.showEventChoices) {
        return withPrompt(s, [t(s.lang, 'ask_event_choose')], 'listen');
      }
      return withPrompt(s, [t(s.lang, 'ask_event')], 'listen');
    }
    case 'ASK_FACT':
      return s.question ? questionPrompt(s) : advanceQuestion(s);
    case 'CONFIRM':
      return enterConfirm(s);
    case 'CONFIRM_WRONG':
      return wrongPrompt(s);
    case 'RESULTS':
      return enterResults(s);
    case 'DOCUMENTS':
      return docPrompt(s);
    case 'CHECKLIST':
      return enterChecklist(s);
    case 'SWEEP':
      return enterSweep(s);
    case 'REJECTION_FIX':
      return s.rejection.code
        ? showRejection(s, normalizeCode(s.rejection.code))
        : withPrompt(s, [t(s.lang, 'rejection_ask')], 'listen');
    case 'OUT_OF_SCOPE':
      return enterOutOfScope(s);
    case 'END':
      return enterEnd(s);
    case 'TRACKER':
      return speechOff(s);
    case 'WALLET':
      return withPrompt(s, [t(s.lang, 'ui_wallet'), t(s.lang, 'wallet_privacy')], 'none');
    case 'SCAN':
      return withPrompt(s, [t(s.lang, 'scan_intro')], 'none');
    default:
      return s;
  }
}

/* -------------------------------------------------------------------------- */
/* Parsing answers                                                            */
/* -------------------------------------------------------------------------- */

interface ParsedFact {
  value: unknown;
  weak: boolean;
  label?: string;
}

function parseFactAnswer(state: State, text: string): ParsedFact | null {
  const key = state.question;
  if (!key) return null;
  const spec = factSpec(key);
  if (spec.type === 'number') {
    const value = parseNumber(text, spec.min ?? 0, spec.max ?? 999);
    return value === null ? null : { value, weak: false };
  }
  if (spec.type === 'boolean') {
    const yn = parseYesNo(text);
    return yn === null ? null : { value: yn === 'yes', weak: false };
  }
  const match = parseDistrict(text);
  if (!match) return null;
  return {
    value: match.district.id,
    weak: match.weak,
    label: match.district[state.lang] ?? match.district.en,
  };
}

function mapWrongFact(text: string): 'age' | 'district' | 'events' | null {
  const norm = normalize(text);
  for (const kind of ['age', 'district', 'events'] as const) {
    const hit = FACT_KEYWORDS[kind].some((keyword) => {
      const needle = normalize(keyword);
      return needle.length > 1 && norm.includes(needle);
    });
    if (hit) return kind;
  }
  return null;
}

/** The first candidate that parses wins: recogniser alternatives are tried too. */
function firstYesNo(candidates: string[]): YesNo {
  for (const candidate of candidates) {
    const value = parseYesNo(candidate);
    if (value !== null) return value;
  }
  return null;
}

function firstFact(
  state: State,
  candidates: string[],
): { text: string; parsed: ParsedFact } | null {
  for (const candidate of candidates) {
    const parsed = parseFactAnswer(state, candidate);
    if (parsed) return { text: candidate, parsed };
  }
  return null;
}

function failQuestion(state: State, key: FactKey): State {
  const attempts = (state.attempts[key] ?? 0) + 1;
  const next: State = { ...state, attempts: { ...state.attempts, [key]: attempts } };
  if (attempts >= 3) {
    return withPrompt(
      { ...next, tapOnly: { ...next.tapOnly, [key]: true } },
      [t(state.lang, 'retry_not_understood'), t(state.lang, 'ui_tap_only')],
      'none',
    );
  }
  const spec = factSpec(key);
  const firstLine =
    spec.type === 'number' && attempts === 1
      ? t(state.lang, 'retry_say_number')
      : t(state.lang, 'retry_not_understood');
  return withPrompt(next, [firstLine, t(state.lang, 'tap_hint')], 'listen');
}

/* -------------------------------------------------------------------------- */
/* Event detection result                                                     */
/* -------------------------------------------------------------------------- */

function applyEventsDetected(
  state: State,
  action: Extract<Action, { type: 'EVENTS_DETECTED' }>,
): State {
  const mergedEvents =
    state.screen === 'SWEEP'
      ? Array.from(new Set(action.events))
      : Array.from(new Set([...state.events, ...action.events]));
  const facts: Facts = { ...state.facts };
  for (const [key, value] of Object.entries(action.facts)) {
    if (value === null || value === undefined) continue;
    if (!isKnown(facts, key as FactKey)) facts[key as FactKey] = value as Facts[FactKey];
  }

  if (mergedEvents.length === 0) {
    if (state.screen === 'SWEEP') return enterEnd(state);
    if (state.clarifyCount === 0) {
      return withPrompt(
        { ...state, clarifyCount: 1, silenceCount: 0 },
        [t(state.lang, 'ask_event_more')],
        'listen',
      );
    }
    if (!state.showEventChoices) {
      return withPrompt(
        { ...state, showEventChoices: true, silenceCount: 0 },
        [t(state.lang, 'ask_event_choose')],
        'listen',
      );
    }
    return enterOutOfScope(state);
  }

  const next: State = {
    ...state,
    events: mergedEvents,
    facts,
    clarifyCount: 0,
    showEventChoices: false,
    silenceCount: 0,
    networkRetries: 0,
  };

  return advanceQuestion(next);
}

/* -------------------------------------------------------------------------- */
/* Reducer                                                                    */
/* -------------------------------------------------------------------------- */

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'PICK_LANG':
    case 'SET_LANG': {
      if (action.lang === state.lang && state.langChosen) {
        return restate(state);
      }
      if (!state.langChosen) return startConversation(state, action.lang);
      return restate({ ...state, lang: action.lang, langChosen: true });
    }

    case 'INTERIM':
      return { ...state, interim: action.text };

    case 'HEARD': {
      const text = action.text.trim();
      if (!text) return state;

      // A pending language-switch question owns this turn.
      if (state.langOffer) {
        const yn = parseYesNo(text);
        if (yn === 'yes') {
          const offer = state.langOffer;
          return restate({ ...state, lang: offer, langOffer: null, finalTranscript: text, interim: '' });
        }
        if (yn === 'no') {
          return restate({ ...state, langOffer: null, finalTranscript: text, interim: '' });
        }
        return withPrompt(
          state,
          [t(state.lang, 'switch_language_offer', { language: t(state.lang, state.langOffer) })],
          'listen',
        );
      }

      const detected = shouldOfferLanguageSwitch(text, state.lang);
      if (detected && detected !== state.lang && (detected === 'hi' || detected === 'or' || detected === 'bn')) {
        return withPrompt(
          { ...state, langOffer: detected, interim: '', finalTranscript: text },
          [
            t(state.lang, 'switch_language_offer', {
              language: districtLabelLanguage(state, detected),
            }),
          ],
          'listen',
        );
      }

      const base: State = { ...state, finalTranscript: text, interim: '', silenceCount: 0 };
      const candidates = Array.from(
        new Set([text, ...(action.alternatives ?? [])].map((value) => value.trim()).filter(Boolean)),
      );

      switch (state.screen) {
        case 'EVENT_CAPTURE': {
          if (text.length < 3) {
            return withPrompt(base, [t(state.lang, 'retry_short')], 'listen');
          }
          return speechOff({
            ...base,
            pendingExtract: { text, id: state.prompt.id + 1, alternatives: candidates },
          });
        }

        case 'ASK_FACT': {
          if (state.weakGuess) {
            const yn = firstYesNo(candidates);
            if (yn === 'yes') {
              return answerFact(state, state.weakGuess.fact, state.weakGuess.value);
            }
            if (yn === 'no') {
              const attempts = (state.attempts[state.weakGuess.fact] ?? 0) + 1;
              return withPrompt(
                { ...state, weakGuess: null, attempts: { ...state.attempts, [state.weakGuess.fact]: attempts } },
                [t(state.lang, 'retry_not_understood'), t(state.lang, 'tap_hint')],
                'listen',
              );
            }
            return withPrompt(state, [t(state.lang, 'ui_did_you_say', { value: state.weakGuess.label })], 'listen');
          }
          const key = state.question;
          if (!key) return advanceQuestion(base);
          const match = firstFact(state, candidates);
          if (!match) return failQuestion(base, key);
          if (match.parsed.weak && match.parsed.label) {
            return withPrompt(
              { ...base, weakGuess: { fact: key, value: match.parsed.value, label: match.parsed.label } },
              [t(state.lang, 'ui_did_you_say', { value: match.parsed.label }), t(state.lang, 'confirm_question')],
              'listen',
            );
          }
          return answerFact(base, key, match.parsed.value);
        }

        case 'CONFIRM': {
          const yn = firstYesNo(candidates);
          if (yn === 'yes') return enterResults(base);
          if (yn === 'no') return wrongPrompt(base);
          return withPrompt(base, [t(state.lang, 'retry_not_understood'), t(state.lang, 'tap_hint')], 'listen');
        }

        case 'CONFIRM_WRONG': {
          let kind: ReturnType<typeof mapWrongFact> = null;
          for (const candidate of candidates) {
            kind = mapWrongFact(candidate);
            if (kind) break;
          }
          if (!kind) {
            return withPrompt(base, [t(state.lang, 'confirm_wrong_which'), t(state.lang, 'tap_hint')], 'listen');
          }
          return applyWrongFact(base, kind);
        }

        case 'DOCUMENTS': {
          const yn = firstYesNo(candidates);
          if (yn === null) {
            return withPrompt(base, [t(state.lang, 'retry_not_understood'), t(state.lang, 'tap_hint')], 'listen');
          }
          return answerDocument(base, yn === 'yes');
        }

        case 'SWEEP': {
          const yn = firstYesNo(candidates);
          if (yn === 'yes') return enterEventCapture(base);
          if (yn === 'no') return enterEnd(base);
          // "meri beti class 8 mein hai" at the sweep: treat it as new detail.
          return speechOff({
            ...base,
            pendingExtract: { text, id: state.prompt.id + 1, alternatives: candidates },
          });
        }

        case 'REJECTION_FIX':
          return speechOff({
            ...base,
            pendingClassify: { text, id: state.prompt.id + 1, alternatives: candidates },
          });

        case 'RESULTS': {
          const yn = parseYesNo(text);
          if (yn === 'yes') return enterDocuments(base);
          return state;
        }

        case 'CHECKLIST': {
          const yn = parseYesNo(text);
          if (yn === 'yes') return enterSweep(base);
          return state;
        }

        default:
          return base;
      }
    }

    case 'VOICE_PROBLEM': {
      const code = action.code;
      if (state.screen === 'RESULTS' || state.screen === 'CHECKLIST') return state;

      if (code === 'not-allowed' || code === 'audio-capture') {
        // Set both voiceDown and micBlocked. The auto-listen loop stops safely here.
        // retryMic() will dispatch SET_MIC_BLOCKED: false + RETRY_LISTEN to clear
        // voiceDown and re-engage the conversation flow once permission is granted.
        return withPrompt(
          { ...state, voiceDown: true, micBlocked: true },
          [t(state.lang, 'mic_blocked')],
          'none',
        );
      }
      if (code === 'network') {
        const retries = state.networkRetries + 1;
        if (retries >= 3) {
          return withPrompt(
            { ...state, networkRetries: retries, voiceDown: true },
            [t(state.lang, 'ui_voice_broken')],
            'none',
          );
        }
        return withPrompt({ ...state, networkRetries: retries }, [t(state.lang, 'network_problem')], 'listen');
      }
      if (code === 'no-speech' || code === 'aborted') {
        if (code === 'aborted') return state;
        const silences = state.silenceCount + 1;
        if (silences >= 2) {
          return withPrompt(
            { ...state, silenceCount: 0 },
            [t(state.lang, 'idle_waiting')],
            'none',
          );
        }
        return withPrompt(
          { ...state, silenceCount: silences },
          [t(state.lang, 'retry_not_heard'), t(state.lang, 'tap_hint')],
          'listen',
        );
      }
      if (code === 'language-not-supported' || code === 'unavailable' || code === 'unsupported') {
        // No engine can serve this language here: say so once, keep the screen usable.
        return withPrompt({ ...state, voiceDown: true }, [t(state.lang, 'ui_voice_broken')], 'none');
      }
      if (code === 'timeout') {
        return withPrompt(
          { ...state, silenceCount: state.silenceCount + 1 },
          [t(state.lang, 'retry_not_heard'), t(state.lang, 'tap_hint')],
          'listen',
        );
      }
      // Unclear or noisy: same recovery as silence, but count it on the question.
      if (state.screen === 'ASK_FACT' && state.question) {
        return failQuestion(state, state.question);
      }
      return withPrompt(state, [t(state.lang, 'retry_not_heard'), t(state.lang, 'tap_hint')], 'listen');
    }

    case 'EVENTS_DETECTED':
      return applyEventsDetected({ ...state, pendingExtract: null }, action);

    case 'CLASSIFIED': {
      const code = normalizeCode(action.code);
      return showRejection({ ...state, pendingClassify: null }, code);
    }

    case 'ANSWER': {
      const yes = action.value;
      if (state.langOffer) {
        return yes
          ? restate({ ...state, lang: state.langOffer, langOffer: null })
          : restate({ ...state, langOffer: null });
      }
      switch (state.screen) {
        case 'ASK_FACT': {
          if (state.weakGuess) {
            return yes
              ? answerFact(state, state.weakGuess.fact, state.weakGuess.value)
              : withPrompt(
                  { ...state, weakGuess: null },
                  [t(state.lang, 'retry_not_understood'), t(state.lang, 'tap_hint')],
                  'listen',
                );
          }
          const key = state.question;
          if (!key) return state;
          const spec = factSpec(key);
          if (spec.type === 'boolean') return answerFact(state, key, yes);
          return state;
        }
        case 'CONFIRM':
          return yes ? enterResults(state) : wrongPrompt(state);
        case 'DOCUMENTS':
          return answerDocument(state, yes);
        case 'SWEEP':
          return yes ? enterEventCapture(state) : enterEnd(state);
        case 'RESULTS':
          return yes ? enterDocuments(state) : state;
        case 'CHECKLIST':
          return yes ? enterSweep(state) : state;
        default:
          return state;
      }
    }

    case 'TAP_NUMBER': {
      if (state.screen !== 'ASK_FACT' || !state.question) return state;
      const spec = factSpec(state.question);
      if (spec.type !== 'number') return state;
      const min = spec.min ?? 0;
      const max = spec.max ?? 999;
      if (action.value < min || action.value > max) {
        return questionPrompt({ ...state, attempts: { ...state.attempts, [state.question]: 1 } });
      }
      return answerFact(state, state.question, action.value);
    }

    case 'TAP_DISTRICT': {
      if (state.screen !== 'ASK_FACT' || state.question !== 'district') return state;
      return answerFact(state, 'district', action.id);
    }

    case 'TAP_EVENT': {
      if (state.screen !== 'EVENT_CAPTURE' && state.screen !== 'SWEEP') return state;
      const events = Array.from(new Set([...state.events, action.event]));
      return advanceQuestion({
        ...state,
        events,
        showEventChoices: false,
        clarifyCount: 0,
        screen: 'ASK_FACT',
      });
    }

    case 'TAP_SOMETHING_ELSE':
      if (state.screen !== 'EVENT_CAPTURE') return state;
      return enterOutOfScope(state);

    case 'SKIP_FACT': {
      const key = state.question;
      if (state.screen !== 'ASK_FACT' || !key) return state;
      return advanceQuestion({
        ...state,
        skipped: { ...state.skipped, [key]: true },
        weakGuess: null,
        attempts: { ...state.attempts, [key]: 0 },
      });
    }

    case 'TAP_WRONG':
      return applyWrongFact({ ...state, screen: 'CONFIRM_WRONG' }, action.fact);

    case 'TAP_CONTINUE':
      switch (state.screen) {
        case 'RESULTS':
          return enterDocuments(state);
        case 'CHECKLIST':
          return enterSweep(state);
        case 'REJECTION_FIX':
          return closeRejection(state);
        case 'END':
        case 'OUT_OF_SCOPE':
          return restartSession(state);
        default:
          return state;
      }

    case 'MORE_SCHEMES':
      return enterResults({ ...state, showMore: true, resultsLimit: 10 });

    case 'TAP_REJECTION':
      return showRejection(state, normalizeCode(action.code));

    case 'OPEN_REJECTION':
      return openRejection(state);

    case 'CLOSE_REJECTION':
      return closeRejection(state);

    case 'TOGGLE_HELPER':
      return { ...state, helperMode: !state.helperMode };

    case 'NEXT_FAMILY': {
      const pending = state.docQueue.filter((id) => state.docStatus[id] !== true).length;
      const row: FamilyRow = {
        id:
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `family-${Date.now()}`,
        createdAt: new Date().toISOString(),
        language: state.lang,
        schemesFound: rankResults(state.events, state.facts, 10).all.length,
        documentsPending: pending,
      };
      return restartSession({ ...state, families: [row, ...state.families], helperMode: true });
    }

    case 'CLEAR_FAMILIES':
      return { ...state, families: [] };

    case 'OPEN_TRACKER':
      return withPrompt(
        {
          ...state,
          screen: 'TRACKER',
          question: null,
          returnScreen: state.screen === 'TRACKER' ? state.returnScreen : state.screen,
        },
        [t(state.lang, 'ui_tracker'), t(state.lang, 'ui_helper_note')],
        'none',
      );

    case 'CLOSE_TRACKER':
      return restate({ ...state, screen: state.returnScreen });

    case 'OPEN_WALLET':
      return openWalletScreen(state);

    case 'CLOSE_WALLET':
      return closeWalletScreen(state);

    case 'OPEN_SCAN':
      if (!state.langChosen) return state;
      return openScanScreen(state);

    case 'CLOSE_SCAN':
      if (state.screen !== 'SCAN') return state;
      return restate({ ...state, screen: state.returnScreen });

    case 'RESTART':
      return restartSession(state);

    case 'RETRY_LISTEN':
      // Clear voice-down flags without re-speaking the prompt; retryMic() opens
      // the microphone immediately after this state update lands.
      return { ...state, voiceDown: false, micBlocked: false, silenceCount: 0, networkRetries: 0 };

    case 'SET_OFFLINE':
      return { ...state, offline: action.offline };

    case 'SET_MIC_BLOCKED':
      return {
        ...state,
        micBlocked: action.blocked,
        voiceDown: action.blocked,
        micBlockedOnce: action.blocked ? true : state.micBlockedOnce,
      };

    case 'TAP_ONLY':
      return { ...state, voiceDown: true };

    default:
      return state;
  }
}

function applyWrongFact(state: State, kind: 'age' | 'district' | 'events'): State {
  if (kind === 'events') {
    return enterEventCapture({ ...state, events: [], showEventChoices: false, clarifyCount: 0 });
  }
  const facts: Facts = { ...state.facts };
  delete facts[kind];
  return advanceQuestion({ ...state, facts, weakGuess: null });
}

const LANGUAGE_LABEL: Record<Lang, string> = {
  hi: 'हिन्दी',
  or: 'ଓଡ଼ିଆ',
  bn: 'বাংলা',
  en: 'English',
};

function districtLabelLanguage(_state: State, lang: Lang): string {
  return LANGUAGE_LABEL[lang];
}

function restartSession(state: State): State {
  const fresh = createInitialState({
    lang: state.lang,
    families: state.families,
    debug: state.debug,
  });
  return startConversation({ ...fresh, helperMode: state.helperMode }, state.lang);
}

export { enterEventCapture, enterResults, enterDocuments, enterChecklist, enterSweep };
