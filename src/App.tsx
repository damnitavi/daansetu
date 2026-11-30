import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { LANGUAGES, languageMeta, t } from './i18n';
import type { Lang } from './i18n';
import { reducer, pendingFacts } from './state/machine';
import { createInitialState, resultsFor, allEvaluations } from './state/session';
import type { Screen } from './state/session';
import { factSpec } from './understand/facts';
import { factsForEvents } from './rules/engine';
import { classifyRejection, extractFromSpeech } from './understand/extract';
import { matchRejectionCode } from './rules/rejection';
import type { RejectionCode } from './rules/rejection';
import { isSecureForMic } from './voice/config';
import { probeMicrophone } from './voice/mic';
import { VoiceError } from './voice/asr';
import { TurnManager } from './voice/turn';
import type { TurnStage } from './voice/turn';
import { createLevelMeter } from './voice/level';
import { matchCommand } from './voice/commands';
import type { CommandMatch } from './voice/commands';
import { hasSpeechOutput } from './voice/tts';
import { buildChecklist, checklistToText } from './utils/checklist';
import { CSC_URL, openWhatsApp, printChecklist } from './utils/share';
import { loadFamilies, loadLanguage, saveFamilies, saveLanguage } from './utils/storage';
import { LanguagePicker } from './ui/LanguagePicker';
import { MicButton } from './ui/MicButton';
import { ContinueButton, DistrictList, EventChoices, NumberPad, YesNo } from './ui/TapInputs';
import { SchemeCards } from './ui/SchemeCards';
import { DocumentList } from './ui/DocumentList';
import { Checklist } from './ui/Checklist';
import { RejectionExplanation, RejectionReasons } from './ui/RejectionFix';
import { HelperTracker } from './ui/HelperTracker';
import { DocumentPhoto } from './ui/DocumentPhoto';
import { DocumentWallet } from './ui/DocumentWallet';
import { DocumentScan } from './ui/DocumentScan';
import { DebugBox } from './ui/DebugBox';
import { TextInput } from './ui/TextInput';
import { Icon } from './ui/Icons';

const VOICE_SCREENS: Screen[] = [
  'EVENT_CAPTURE',
  'ASK_FACT',
  'CONFIRM',
  'CONFIRM_WRONG',
  'DOCUMENTS',
  'SWEEP',
  'REJECTION_FIX',
  'RESULTS',
  'WALLET',
  'SCAN',
];

type MicState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported' | 'insecure';

const SECTION_LABEL: Partial<Record<Screen, string>> = {
  RESULTS: 'ui_results',
  DOCUMENTS: 'ui_documents',
  CHECKLIST: 'ui_checklist',
  REJECTION_FIX: 'ui_rejection_title',
  TRACKER: 'ui_tracker',
  WALLET: 'ui_wallet',
  SCAN: 'ui_scan',
  END: 'ck_title',
};

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    createInitialState({
      lang: loadLanguage(),
      families: loadFamilies(),
      debug:
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('debug') === '1',
    }),
  );

  const stateRef = useRef(state);
  stateRef.current = state;

  const [stage, setStage] = useState<TurnStage>('idle');
  const [busy, setBusy] = useState(false);
  const [interim, setInterim] = useState('');
  const interimRef = useRef('');
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [noAudio, setNoAudio] = useState(false);
  const [langMenu, setLangMenu] = useState(false);
  /** Bumped when a paper is saved, so the wallet list reloads. */
  const [walletVersion, setWalletVersion] = useState(0);
  /** The save button of the scan currently on screen, for the spoken command. */
  const saveDocRef = useRef<(() => void) | null>(null);
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [micState, setMicState] = useState<MicState>('unknown');
  /** Mirror for callbacks that must not depend on a render. */
  const micStateRef = useRef<MicState>('unknown');
  micStateRef.current = micState;
  /** null = not known yet; false means this device has no voice for the language. */
  const [deviceVoice, setDeviceVoice] = useState<boolean | null>(null);
  const handleTranscriptRef = useRef<(text: string, alternatives?: string[], confidence?: number | null) => void>(() => undefined);

  const turnRef = useRef<TurnManager | null>(null);
  const playedRef = useRef(0);
  const listeningRef = useRef(false);
  const noiseCheckedRef = useRef(false);
  /** "Stop" must not be undone by the speech promise that is still pending. */
  const suppressListenRef = useRef(false);

  const lang = state.lang;

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 9000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  /* The microphone is one shared resource: one turn manager per app. */
  useEffect(() => {
    const turn = new TurnManager({
      onStage: (next) => setStage(next),
      onInterim: (text) => {
        interimRef.current = text;
        setInterim(text);
      },
      onSpoken: (provider) => {
        if (provider === 'text') setNoAudio(true);
      },
      onNotice: (kind) => {
        if (kind === 'no-audio') setNoAudio(true);
        if (kind === 'mic-blocked') dispatch({ type: 'SET_MIC_BLOCKED', blocked: true });
        if (kind === 'voice-unavailable') {
          // Speech input is unavailable; audio output may still work.
          showNotice(t(stateRef.current.lang, 'ui_voice_broken'));
        }
      },
    });
    turnRef.current = turn;
    return () => {
      turn.dispose();
      turnRef.current = null;
    };
  }, []);

  /**
   * Ask for the microphone for real. Chromium in an embedded app reports the
   * permission as `denied` while getUserMedia still succeeds, so the
   * Permissions API alone must never switch voice off.
   */
  useEffect(() => {
    let alive = true;
    void probeMicrophone().then((result) => {
      if (!alive) return;
      const next: MicState =
        result === 'granted'
          ? 'granted'
          : result === 'denied'
            ? 'denied'
            : result === 'insecure'
              ? 'insecure'
              : 'unsupported';
      setMicState(next);
      micStateRef.current = next;
      dispatch({ type: 'SET_MIC_BLOCKED', blocked: next !== 'granted' });
    });
    return () => {
      alive = false;
    };
  }, []);

  /* Can this device speak the chosen language at all (device voice or cloud)? */
  useEffect(() => {
    let alive = true;
    setDeviceVoice(null);
    void hasSpeechOutput(lang).then((how) => {
      if (alive) setDeviceVoice(how !== null);
    });
    return () => {
      alive = false;
    };
  }, [lang]);

  const listenNow = useCallback(async (force = false) => {
    const turn = turnRef.current;
    const current = stateRef.current;
    if (!turn || listeningRef.current) return;
    if (current.voiceDown && !force) return;

    // Never open a refused microphone: it would sit on "listening" forever.
    if (
      micStateRef.current === 'denied' ||
      micStateRef.current === 'unsupported' ||
      micStateRef.current === 'insecure'
    ) {
      dispatch({ type: 'SET_MIC_BLOCKED', blocked: true });
      return;
    }

    if (!isSecureForMic()) {
      showNotice(t(current.lang, 'diag_https'));
      dispatch({ type: 'SET_MIC_BLOCKED', blocked: true });
      return;
    }

    listeningRef.current = true;
    setInterim('');
    interimRef.current = '';
    const promptAtStart = stateRef.current.prompt.id;
    try {
      // P1 noise check, once per session, before the first listen.
      if (!noiseCheckedRef.current) {
        noiseCheckedRef.current = true;
        const meter = createLevelMeter();
        const started = meter.start();
        // Never let an unanswered permission prompt delay listening.
        const ready = await Promise.race([
          started,
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 900)),
        ]);
        if (ready) {
          await new Promise((resolve) => setTimeout(resolve, 450));
          const peak = meter.peak();
          meter.stop();
          // Give the browser a moment to fully release the stream before we open
          // the main listen stream — some mobile browsers serialise getUserMedia.
          await new Promise((resolve) => setTimeout(resolve, 150));
          if (peak > 0.55) showNotice(t(stateRef.current.lang, 'ui_noise'));
        } else {
          // The meter stream may not have opened yet; stop it whenever it does.
          void started.then((opened) => {
            if (opened) meter.stop();
          });
          // Wait a tick so the pending getUserMedia either resolves or we move on.
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }

      const result = await turn.listen(current.lang, { allowBargeIn: true });
      handleTranscriptRef.current(result.text, result.alternatives, result.confidence);
    } catch (error) {
      // If a tap already answered this question, the conversation has moved on.
      // A late recogniser failure belongs to the old question, so drop it
      // instead of re-asking over the screen the tap just produced.
      const movedOn = stateRef.current.prompt.id !== promptAtStart;
      if (error instanceof VoiceError && error.code !== 'aborted' && !movedOn) {
        dispatch({ type: 'VOICE_PROBLEM', code: error.code });
      }
    } finally {
      listeningRef.current = false;
      setInterim('');
      interimRef.current = '';
    }
  }, [showNotice]);

  /* Speak each new prompt exactly once, then listen if the turn asks for it. */
  const promptId = state.prompt.id;
  useEffect(() => {
    const turn = turnRef.current;
    const prompt = stateRef.current.prompt;
    if (!turn || prompt.lines.length === 0) return;
    if (playedRef.current === prompt.id) return;
    playedRef.current = prompt.id;
    suppressListenRef.current = false;
    turn.cancelSpeech();

    let cancelled = false;
    const run = async () => {
      await turn.speak(prompt.lines, stateRef.current.lang);
      if (cancelled) return;
      if (
        prompt.then === 'listen' &&
        !stateRef.current.voiceDown &&
        !suppressListenRef.current
      ) {
        await listenNow();
      }
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [promptId, listenNow]);

  /* Free speech goes to the same extraction whether typed or spoken. */
  const extractId = state.pendingExtract?.id ?? 0;
  useEffect(() => {
    if (!extractId) return;
    const pending = stateRef.current.pendingExtract;
    if (!pending) return;
    let cancelled = false;
    setBusy(true);
    void extractFromSpeech(
      pending.text,
      stateRef.current.lang,
      stateRef.current.facts,
      pending.alternatives ?? [],
    )
      .then((extraction) => {
        if (cancelled) return;
        dispatch({
          type: 'EVENTS_DETECTED',
          events: extraction.events,
          facts: extraction.facts,
          confidence: extraction.confidence,
          needsClarification: extraction.needs_clarification,
          source: extraction.source,
        });
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [extractId]);

  const classifyId = state.pendingClassify?.id ?? 0;
  useEffect(() => {
    if (!classifyId) return;
    const pending = stateRef.current.pendingClassify;
    if (!pending) return;
    let cancelled = false;
    setBusy(true);
    const localMatch = (pending.alternatives ?? []).reduce<string | null>(
      (found, candidate) => found ?? matchRejectionCode(candidate),
      matchRejectionCode(pending.text),
    );
    void classifyRejection(pending.text, stateRef.current.lang, localMatch)
      .then((code) => {
        if (!cancelled) dispatch({ type: 'CLASSIFIED', code });
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [classifyId]);

  useEffect(() => {
    saveLanguage(state.lang);
    // Screen readers must hear the language the page is written in.
    document.documentElement.lang = state.lang;
  }, [state.lang]);

  useEffect(() => {
    saveFamilies(state.families);
  }, [state.families]);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => {
      setOnline(false);
      showNotice(t(stateRef.current.lang, 'ui_offline'));
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [showNotice]);

  const onMicTap = () => {
    const turn = turnRef.current;
    if (!turn) return;
    const current = stateRef.current;
    if (current.voiceDown || current.micBlocked) {
      void retryMic();
      return;
    }

    if (turn.getStage() === 'speaking') {
      // Tap-to-barge-in: stop speech and listen straight away.
      turn.cancelSpeech();
      void listenNow();
      return;
    }
    if (turn.getStage() === 'listening') {
      const partial = interimRef.current.trim();
      turn.cancelListen();
      listeningRef.current = false;
      if (partial) {
        handleTranscriptRef.current(partial, [partial], null);
      }
      return;
    }
    void listenNow();
  };

  const replay = () => {
    const lines = stateRef.current.prompt.lines;
    if (lines.length && turnRef.current) {
      void turnRef.current.speak(lines, stateRef.current.lang);
    }
  };

  const speakText = (text: string) => {
    void turnRef.current?.speak([text], stateRef.current.lang);
  };

  const registerSaveDoc = useCallback((fn: (() => void) | null) => {
    saveDocRef.current = fn;
  }, []);

  const paperSaved = useCallback(() => {
    setWalletVersion((value) => value + 1);
  }, []);

  const changeLanguage = (next: Lang) => {
    setLangMenu(false);
    dispatch({ type: 'SET_LANG', lang: next });
  };

  const checklistText = () => {
    const current = stateRef.current;
    return checklistToText(buildChecklist(allEvaluations(current), current.docStatus, current.lang));
  };

  const cannotDo = () => {
    speakText(t(stateRef.current.lang, 'ui_cannot_do'));
    return true;
  };

  /** Voice parity for every action on the page, in the same three languages. */
  const applyCommand = (command: CommandMatch): boolean => {
    const current = stateRef.current;

    switch (command.action) {
      case 'stop':
        suppressListenRef.current = true;
        listeningRef.current = false;
        turnRef.current?.cancelSpeech();
        turnRef.current?.cancelListen();
        return true;
      case 'repeat':
        replay();
        return true;
      case 'read':
        if (current.screen === 'CHECKLIST') {
          speakText(checklistText());
          return true;
        }
        replay();
        return true;
      case 'share':
        if (current.screen !== 'CHECKLIST') return cannotDo();
        openWhatsApp(checklistText());
        return true;
      case 'print':
        if (current.screen !== 'CHECKLIST') return cannotDo();
        printChecklist();
        return true;
      case 'continue':
        if (!['RESULTS', 'CHECKLIST', 'REJECTION_FIX', 'END', 'OUT_OF_SCOPE'].includes(current.screen)) {
          return cannotDo();
        }
        dispatch({ type: 'TAP_CONTINUE' });
        return true;
      case 'back':
        if (current.screen === 'REJECTION_FIX') {
          dispatch({ type: 'CLOSE_REJECTION' });
          return true;
        }
        if (current.screen === 'TRACKER') {
          dispatch({ type: 'CLOSE_TRACKER' });
          return true;
        }
        if (current.screen === 'WALLET') {
          dispatch({ type: 'CLOSE_WALLET' });
          return true;
        }
        if (current.screen === 'SCAN') {
          dispatch({ type: 'CLOSE_SCAN' });
          return true;
        }
        return cannotDo();
      case 'next_family':
        if (current.helperMode && current.screen === 'CHECKLIST') {
          dispatch({ type: 'NEXT_FAMILY' });
          return true;
        }
        return cannotDo();
      case 'restart':
        dispatch({ type: 'RESTART' });
        return true;
      case 'rejection':
        dispatch({ type: 'OPEN_REJECTION' });
        return true;
      case 'tracker':
        dispatch({ type: 'OPEN_TRACKER' });
        return true;
      case 'wallet':
        dispatch({ type: 'OPEN_WALLET' });
        return true;
      case 'save_doc':
        if (current.screen !== 'DOCUMENTS' || !saveDocRef.current) return cannotDo();
        saveDocRef.current();
        return true;
      case 'scan':
        dispatch({ type: 'OPEN_SCAN' });
        return true;
      case 'helper':
        dispatch({ type: 'TOGGLE_HELPER' });
        speakText(t(current.lang, 'ui_helper'));
        return true;
      case 'language':
        if (command.lang) {
          setLangMenu(false);
          dispatch({ type: 'SET_LANG', lang: command.lang });
          return true;
        }
        setLangMenu(true);
        speakText(t(current.lang, 'ui_speak_language'));
        return true;
      case 'dont_know':
        if (current.screen === 'ASK_FACT') {
          dispatch({ type: 'SKIP_FACT' });
          return true;
        }
        return cannotDo();
      case 'something_else':
        if (current.screen === 'EVENT_CAPTURE') {
          dispatch({ type: 'TAP_SOMETHING_ELSE' });
          return true;
        }
        return cannotDo();
      case 'diagnostics':
        speakText(t(current.lang, 'diag_title'));
        window.location.href = '/diagnostics';
        return true;
      default:
        return false;
    }
  };

  /** Every transcript passes here first: commands win, answers follow. */
  const handleTranscript = (
    text: string,
    alternatives: string[] = [],
    confidence: number | null = null,
  ) => {
    const candidates = Array.from(
      new Set([text, ...alternatives].map((value) => value.trim()).filter(Boolean)),
    );
    const command = candidates.map((candidate) => matchCommand(candidate)).find(Boolean) ?? null;
    if (command && applyCommand(command)) return;
    dispatch({ type: 'HEARD', text, alternatives: candidates, confidence });
  };
  handleTranscriptRef.current = handleTranscript;

  /** Mic is blocked or unavailable: ask the browser again, then listen. */
  const retryMic = async () => {
    const result = await probeMicrophone();
    const next: MicState =
      result === 'granted'
        ? 'granted'
        : result === 'denied'
          ? 'denied'
          : result === 'insecure'
            ? 'insecure'
            : 'unsupported';
    setMicState(next);
    micStateRef.current = next;
    if (next !== 'granted') {
      showNotice(
        t(stateRef.current.lang, next === 'denied' ? 'ui_mic_help' : 'ui_voice_unavailable'),
      );
      return;
    }
    suppressListenRef.current = false;
    // Clear both micBlocked and voiceDown so the listen loop can resume.
    dispatch({ type: 'SET_MIC_BLOCKED', blocked: false });
    dispatch({ type: 'RETRY_LISTEN' });
    // Let the reducer state land before the provider opens the microphone.
    window.setTimeout(() => {
      void listenNow(true);
    }, 80);
  };

  const screen = state.screen;
  const showsSchemes = screen === 'RESULTS' || screen === 'DOCUMENTS' || screen === 'CHECKLIST';
  const currentDoc = state.docQueue[state.docIndex];
  const evaluations = resultsFor(state).all;
  const pending = pendingFacts(state);
  const totalQuestions = Math.min(4, factsForEvents(state.events).length);
  const stepNumber = Math.max(1, totalQuestions - pending.length + 1);

  const labels = {
    listen: t(lang, 'ui_listen'),
    listening: t(lang, 'ui_listening'),
    thinking: t(lang, 'ui_thinking'),
    speaking: t(lang, 'ui_speaking'),
    blocked: state.micBlocked ? t(lang, 'mic_blocked') : t(lang, 'ui_voice_broken'),
  };

  const renderTapArea = () => {
    switch (screen) {
      case 'EVENT_CAPTURE':
        return (
          <EventChoices
            lang={lang}
            onPick={(event) => dispatch({ type: 'TAP_EVENT', event })}
            onElse={() => dispatch({ type: 'TAP_SOMETHING_ELSE' })}
          />
        );

      case 'ASK_FACT': {
        if (state.weakGuess) {
          return <YesNo lang={lang} onAnswer={(value) => dispatch({ type: 'ANSWER', value })} />;
        }
        if (!state.question) return null;
        const spec = factSpec(state.question);
        const input =
          spec.type === 'boolean' ? (
            <YesNo lang={lang} onAnswer={(value) => dispatch({ type: 'ANSWER', value })} />
          ) : state.question === 'district' ? (
            <DistrictList lang={lang} onPick={(id) => dispatch({ type: 'TAP_DISTRICT', id })} />
          ) : (
            <NumberPad
              key={state.question}
              lang={lang}
              min={spec.min ?? 1}
              max={spec.max ?? 12}
              onSubmit={(value) => dispatch({ type: 'TAP_NUMBER', value })}
            />
          );
        return (
          <>
            {input}
            {/* Not knowing a fact must never trap someone in a loop. */}
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => dispatch({ type: 'SKIP_FACT' })}
            >
              <Icon name="arrowRight" size={20} />
              {t(lang, 'ui_dont_know')}
            </button>
          </>
        );
      }

      case 'CONFIRM':
        return <YesNo lang={lang} onAnswer={(value) => dispatch({ type: 'ANSWER', value })} />;

      case 'CONFIRM_WRONG':
        return (
          <div className="tap-area">
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'TAP_WRONG', fact: 'age' })}
            >
              <Icon name="doc" size={20} />
              {t(lang, 'fact_age')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'TAP_WRONG', fact: 'district' })}
            >
              <Icon name="globe" size={20} />
              {t(lang, 'fact_district')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'TAP_WRONG', fact: 'events' })}
            >
              <Icon name="users" size={20} />
              {t(lang, 'event_death')}
            </button>
          </div>
        );

      case 'DOCUMENTS':
        return <YesNo lang={lang} onAnswer={(value) => dispatch({ type: 'ANSWER', value })} />;

      case 'SWEEP':
        return <YesNo lang={lang} onAnswer={(value) => dispatch({ type: 'ANSWER', value })} />;

      case 'RESULTS': {
        const hidden = resultsFor(state).hiddenCount;
        return (
          <div className="tap-area">
            <ContinueButton lang={lang} onClick={() => dispatch({ type: 'TAP_CONTINUE' })} />
            {hidden > 0 ? (
              <button
                type="button"
                className="btn"
                onClick={() => dispatch({ type: 'MORE_SCHEMES' })}
              >
                <Icon name="plus" size={20} />
                {t(lang, 'results_more')} ({hidden})
              </button>
            ) : null}
          </div>
        );
      }

      case 'CHECKLIST':
        return (
          <div className="tap-area">
            <ContinueButton lang={lang} onClick={() => dispatch({ type: 'TAP_CONTINUE' })} />
          </div>
        );

      case 'REJECTION_FIX':
        return (
          <div className="tap-area">
            <RejectionReasons
              lang={lang}
              active={state.rejection.code}
              onPick={(code: RejectionCode) => dispatch({ type: 'TAP_REJECTION', code })}
            />
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => dispatch({ type: 'CLOSE_REJECTION' })}
            >
              <Icon name="back" size={20} />
              {t(lang, 'ui_back')}
            </button>
          </div>
        );

      case 'END':
      case 'OUT_OF_SCOPE':
        return (
          <div className="tap-area">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => dispatch({ type: 'RESTART' })}
            >
              <Icon name="refresh" size={20} />
              {t(lang, 'ui_restart')}
            </button>
            <a className="btn" href={CSC_URL} target="_blank" rel="noreferrer noopener">
              <Icon name="phone" size={20} />
              {t(lang, 'ui_csc')}
            </a>
          </div>
        );

      case 'TRACKER':
        return null;

      default:
        return null;
    }
  };

  const renderContent = () => {
    switch (screen) {
      case 'RESULTS':
        return <SchemeCards evaluations={evaluations} lang={lang} />;

      case 'DOCUMENTS':
        return (
          <div style={{ display: 'grid', gap: '0.9rem' }}>
            <DocumentList lang={lang} docIds={state.docQueue} status={state.docStatus} />
            {currentDoc ? (
              <DocumentPhoto
                key={currentDoc}
                lang={lang}
                docId={currentDoc}
                known={{
                  age: typeof state.facts.age === 'number' ? state.facts.age : null,
                  district: typeof state.facts.district === 'string' ? state.facts.district : null,
                }}
                onSpeak={speakText}
                onSaved={paperSaved}
                onOpenWallet={() => dispatch({ type: 'OPEN_WALLET' })}
                registerSave={registerSaveDoc}
              />
            ) : null}
          </div>
        );

      case 'SCAN':
        return (
          <DocumentScan
            lang={lang}
            known={{
              age: typeof state.facts.age === 'number' ? state.facts.age : null,
              district: typeof state.facts.district === 'string' ? state.facts.district : null,
            }}
            onSpeak={speakText}
            onSaved={paperSaved}
            onOpenWallet={() => dispatch({ type: 'OPEN_WALLET' })}
            registerSave={registerSaveDoc}
          />
        );

      case 'WALLET':
        return (
          <DocumentWallet
            lang={lang}
            known={{
              age: typeof state.facts.age === 'number' ? state.facts.age : null,
              district: typeof state.facts.district === 'string' ? state.facts.district : null,
            }}
            refreshKey={walletVersion}
            onSpeak={speakText}
            onScan={() => dispatch({ type: 'OPEN_SCAN' })}
            onClose={() => dispatch({ type: 'CLOSE_WALLET' })}
          />
        );

      case 'CHECKLIST':
        return (
          <Checklist
            lang={lang}
            evaluations={allEvaluations(state)}
            docStatus={state.docStatus}
            helperMode={state.helperMode}
            onSpeak={speakText}
            onNextFamily={() => dispatch({ type: 'NEXT_FAMILY' })}
          />
        );

      case 'REJECTION_FIX':
        return state.rejection.code ? (
          <RejectionExplanation
            lang={lang}
            code={state.rejection.code}
            onClose={() => dispatch({ type: 'CLOSE_REJECTION' })}
            onSpeak={speakText}
          />
        ) : null;

      case 'TRACKER':
        return (
          <HelperTracker
            lang={lang}
            families={state.families}
            onClear={() => dispatch({ type: 'CLEAR_FAMILIES' })}
            onClose={() => dispatch({ type: 'CLOSE_TRACKER' })}
          />
        );

      case 'OUT_OF_SCOPE':
        return (
          <div className="notice brand">
            <Icon name="phone" size={20} />
            <span>{t(lang, 'out_of_scope')}</span>
          </div>
        );

      case 'END':
        return (
          <div className="notice brand">
            <Icon name="check" size={20} />
            <span>{t(lang, 'free_warning')}</span>
          </div>
        );

      default:
        return null;
    }
  };

  const sectionLabel =
    screen === 'ASK_FACT'
      ? t(lang, 'ui_step', { n: stepNumber, total: Math.max(stepNumber, totalQuestions) })
      : SECTION_LABEL[screen]
        ? t(lang, SECTION_LABEL[screen] as string)
        : '';

  return (
    <div className="page">
      <a className="skip-link" href="#main">
        {t(lang, 'ui_skip')}
      </a>

      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brandmark">
            <span className="dot" aria-hidden="true">
              <Icon name="globe" size={19} />
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="name">DaanSetu</span>
              <span className="tag">{t(lang, 'ui_tagline')}</span>
            </span>
          </div>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="chip"
              aria-expanded={langMenu}
              aria-haspopup="listbox"
              onClick={() => setLangMenu((open) => !open)}
            >
              <Icon name="globe" size={17} />
              <span lang={lang}>{languageMeta(lang).native}</span>
            </button>
            {langMenu ? (
              <div className="lang-menu" role="listbox" aria-label={t(lang, 'ui_change_language')}>
                {LANGUAGES.map((language) => (
                  <button
                    key={language.code}
                    type="button"
                    role="option"
                    aria-selected={state.lang === language.code}
                    className="lang-menu-item"
                    lang={language.code}
                    onClick={() => changeLanguage(language.code)}
                  >
                    <span>{language.native}</span>
                    <span style={{ fontSize: 14, color: 'var(--ink-soft)' }}>{language.latin}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="chip"
            aria-pressed={state.helperMode}
            onClick={() => dispatch({ type: 'TOGGLE_HELPER' })}
            title={t(lang, 'ui_helper')}
          >
            <Icon name="users" size={17} />
            <span className="helper-label">{t(lang, 'ui_helper')}</span>
          </button>

          {state.langChosen ? (
            <button
              type="button"
              className="chip"
              aria-pressed={screen === 'WALLET'}
              onClick={() =>
                dispatch({ type: screen === 'WALLET' ? 'CLOSE_WALLET' : 'OPEN_WALLET' })
              }
              title={t(lang, 'ui_wallet')}
            >
              <Icon name="doc" size={17} />
              <span className="helper-label">{t(lang, 'ui_wallet')}</span>
            </button>
          ) : null}

          {state.helperMode ? (
            <button
              type="button"
              className="chip"
              onClick={() => dispatch({ type: 'OPEN_TRACKER' })}
            >
              <Icon name="download" size={17} />
              {state.families.length}
            </button>
          ) : null}
        </div>
      </header>

      {showsSchemes ? (
        <div className="demo-banner">
          <div className="shell" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Icon name="alert" size={18} />
            <span>{t(lang, 'demo_banner')}</span>
          </div>
        </div>
      ) : null}

      <main id="main" className="shell stage">
        {voiceNotice()}
        {screen === 'LANG_SELECT' ? (
          <LanguagePicker
            lang={lang}
            suggested={loadLanguage()}
            onPick={(next) => dispatch({ type: 'PICK_LANG', lang: next })}
          />
        ) : (
          <>
            <section className="prompt-card" aria-label={sectionLabel || t(lang, 'ui_listen')}>
              <div className="prompt-top">
                {sectionLabel ? <span className="step-label">{sectionLabel}</span> : null}
                <button
                  type="button"
                  className="icon-btn"
                  onClick={replay}
                  aria-label={t(lang, 'ui_replay')}
                >
                  <Icon name="speaker" size={22} />
                </button>
              </div>
              <div className="prompt-lines" aria-live="polite">
                {state.prompt.lines.length === 0 ? (
                  <p className="prompt-line sub">{t(lang, busy ? 'ui_thinking' : 'ui_listening')}</p>
                ) : (
                  state.prompt.lines.map((line, index) => (
                    <p
                      key={`${index}-${line.slice(0, 12)}`}
                      className={`prompt-line${
                        index === (state.prompt.emphasis ?? state.prompt.lines.length - 1)
                          ? ''
                          : ' sub'
                      }`}
                    >
                      {line}
                    </p>
                  ))
                )}
              </div>
              {noAudio ? <p className="tap-hint">{t(lang, 'ui_no_audio')}</p> : null}
            </section>

            <p className={`transcript${interim ? ' live' : state.finalTranscript ? ' solid' : ''}`}>
              {interim || state.finalTranscript || '\u00A0'}
            </p>

            {VOICE_SCREENS.includes(screen) ? (
              <MicButton
                stage={busy ? 'thinking' : stage}
                blocked={
                  state.micBlocked ||
                  micState === 'denied' ||
                  micState === 'unsupported' ||
                  micState === 'insecure'
                }
                voiceDown={state.voiceDown && !state.micBlocked}
                labels={labels}
                onTap={onMicTap}
              />
            ) : null}

            {notice ? (
              <div className="notice alert" role="status">
                <Icon name="alert" size={20} />
                <span>{notice}</span>
              </div>
            ) : null}

            {!online ? (
              <div className="notice" role="status">
                <Icon name="alert" size={20} />
                <span>{t(lang, 'ui_offline')}</span>
              </div>
            ) : null}

            <div
              className={`tap-area-wrap${
                (state.attempts[state.question ?? ''] ?? 0) >= 2 ? ' nudge' : ''
              }`}
            >
              {renderTapArea()}
            </div>

            {screen === 'EVENT_CAPTURE' ? (
              <p className="tap-hint">
                <Icon name="mic" size={18} />
                {t(lang, 'ui_voice_commands')}
              </p>
            ) : null}

            {state.voiceDown && !state.micBlocked ? (
              <p className="tap-hint">
                <Icon name="alert" size={18} />
                {t(lang, 'ui_tap_only')}
              </p>
            ) : null}

            {renderContent()}

            {langOfferBanner()}

            {state.langChosen && !['REJECTION_FIX', 'TRACKER'].includes(screen) ? (
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => dispatch({ type: 'OPEN_REJECTION' })}
              >
                <Icon name="doc" size={20} />
                {t(lang, 'ui_rejected')}
              </button>
            ) : null}

            <TextInput
              lang={lang}
              onSend={(text) => handleTranscript(text, [text], null)}
            />

            {state.debug ? (
              <DebugBox
                lang={lang}
                onSend={(text) => handleTranscript(text, [text], null)}
              />
            ) : null}
          </>
        )}
      </main>

      <footer className="footer shell">
        <p className="footer-note">
          <Icon name="shield" size={18} />
          <span>{t(lang, 'privacy_footer')}</span>
        </p>
        <div className="footer-links">
          <a href="/diagnostics">{t(lang, 'diag_title')}</a>
          <a href={CSC_URL} target="_blank" rel="noreferrer noopener">
            {t(lang, 'ui_csc')}
          </a>
          {screen !== 'LANG_SELECT' ? (
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESTART' })}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                font: 'inherit',
                color: 'var(--brand)',
                cursor: 'pointer',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
              }}
            >
              {t(lang, 'ui_restart')}
            </button>
          ) : null}
        </div>
      </footer>
    </div>
  );

  function voiceNotice() {
    const blocked =
      micState === 'denied' ||
      micState === 'insecure' ||
      micState === 'unsupported' ||
      state.micBlocked;

    if (blocked || state.voiceDown) {
      return (
        <div className="notice alert" role="status">
          <Icon name="lock" size={20} />
          <span style={{ display: 'grid', gap: '0.5rem' }}>
            <span>{t(lang, blocked ? 'ui_voice_unavailable' : 'ui_voice_broken')}</span>
            {blocked ? <span>{t(lang, 'ui_mic_help')}</span> : null}
            <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => void retryMic()}>
                <Icon name="refresh" size={16} />
                {t(lang, 'ui_voice_retry')}
              </button>
              <a className="btn btn-sm" href="/diagnostics">
                {t(lang, 'diag_title')}
              </a>
            </span>
          </span>
        </div>
      );
    }

    if (deviceVoice === false) {
      return (
        <div className="notice" role="status">
          <Icon name="alert" size={20} />
          <span>{t(lang, 'ui_voice_no_audio', { language: languageMeta(lang).native })}</span>
        </div>
      );
    }

    return null;
  }

  function langOfferBanner() {
    if (!state.langOffer) return null;
    const offerLang = state.langOffer;
    return (
      <div className="notice brand" role="group" aria-label={t(lang, 'switch_language_offer', { language: languageMeta(offerLang).native })}>
        <Icon name="globe" size={20} />
        <span style={{ display: 'grid', gap: '0.5rem' }}>
          <span>{t(lang, 'switch_language_offer', { language: languageMeta(offerLang).native })}</span>
          <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => dispatch({ type: 'ANSWER', value: true })}
            >
              {t(lang, 'ui_switch_yes')}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => dispatch({ type: 'ANSWER', value: false })}
            >
              {t(lang, 'ui_switch_no', { language: languageMeta(lang).native })}
            </button>
          </span>
        </span>
      </div>
    );
  }
}
