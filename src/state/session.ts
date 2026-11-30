import type { Lang } from '../i18n';
import { DEFAULT_LANG } from '../i18n';
import type { EventCode } from '../understand/lexicons';
import type { FactKey, Facts } from '../understand/facts';
import type { FamilyRow } from '../utils/storage';
import { rankResults } from '../rules/engine';
import type { Evaluation, Results } from '../rules/engine';

export type Screen =
  | 'LANG_SELECT'
  | 'EVENT_CAPTURE'
  | 'ASK_FACT'
  | 'CONFIRM'
  | 'CONFIRM_WRONG'
  | 'RESULTS'
  | 'DOCUMENTS'
  | 'CHECKLIST'
  | 'SWEEP'
  | 'REJECTION_FIX'
  | 'OUT_OF_SCOPE'
  | 'END'
  | 'TRACKER'
  | 'WALLET'
  | 'SCAN';

export interface Prompt {
  /** Increments every time new speech is due; the app plays each id once. */
  id: number;
  lines: string[];
  then: 'listen' | 'none';
  /** Which line is the headline on screen; defaults to the last. */
  emphasis?: number;
}

export interface PendingText {
  text: string;
  id: number;
  /** Recogniser alternatives, tried before giving up on a sentence. */
  alternatives?: string[];
}

export interface State {
  screen: Screen;
  lang: Lang;
  langChosen: boolean;

  facts: Facts;
  events: EventCode[];
  question: FactKey | null;
  attempts: Record<string, number>;
  tapOnly: Record<string, boolean>;
  /** Facts the person said they do not know; never asked again in this session. */
  skipped: Record<string, boolean>;
  weakGuess: { fact: FactKey; value: unknown; label: string } | null;

  clarifyCount: number;
  showEventChoices: boolean;

  docQueue: string[];
  docIndex: number;
  docStatus: Record<string, boolean | null>;

  prompt: Prompt;
  interim: string;
  finalTranscript: string;
  nonce: number;

  resultsLimit: number;
  showMore: boolean;

  langOffer: Lang | null;
  rejection: { code: string | null };
  /** Where to go back to after the rejection help or the helper tracker. */
  returnScreen: Screen;

  voiceDown: boolean;
  micBlocked: boolean;
  micBlockedOnce: boolean;
  silenceCount: number;
  networkRetries: number;

  pendingExtract: PendingText | null;
  pendingClassify: PendingText | null;

  helperMode: boolean;
  families: FamilyRow[];

  debug: boolean;
  offline: boolean;
}

export interface InitOptions {
  lang?: Lang | null;
  families?: FamilyRow[];
  debug?: boolean;
}

export function createInitialState(options: InitOptions = {}): State {
  return {
    screen: 'LANG_SELECT',
    lang: options.lang ?? DEFAULT_LANG,
    langChosen: false,
    facts: {},
    events: [],
    question: null,
    attempts: {},
    tapOnly: {},
    skipped: {},
    weakGuess: null,
    clarifyCount: 0,
    showEventChoices: false,
    docQueue: [],
    docIndex: 0,
    docStatus: {},
    prompt: { id: 0, lines: [], then: 'none' },
    interim: '',
    finalTranscript: '',
    nonce: 0,
    resultsLimit: 3,
    showMore: false,
    langOffer: null,
    rejection: { code: null },
    returnScreen: 'EVENT_CAPTURE',
    voiceDown: false,
    micBlocked: false,
    micBlockedOnce: false,
    silenceCount: 0,
    networkRetries: 0,
    pendingExtract: null,
    pendingClassify: null,
    helperMode: false,
    families: options.families ?? [],
    debug: options.debug ?? false,
    offline: false,
  };
}

/** Results for the current facts, limited by the "see more" state. */
export function resultsFor(state: State): Results {
  return rankResults(state.events, state.facts, state.showMore ? 10 : 3);
}

export function shownEvaluations(state: State): Evaluation[] {
  return resultsFor(state).all;
}

export function allEvaluations(state: State): Evaluation[] {
  return rankResults(state.events, state.facts, 10).all;
}

/** Voice can be unavailable for one reason or another; tap parity always stays. */
export function canListen(state: State): boolean {
  return !state.voiceDown;
}
