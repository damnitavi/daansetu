import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, t } from '../i18n';
import type { Lang } from '../i18n';
import { matchLanguageName } from '../voice/commands';
import { VoiceError } from '../voice/asr';
import { TurnManager } from '../voice/turn';
import { Icon } from './Icons';

/**
 * The first screen. Each button speaks its own greeting when tapped, which is
 * also what unlocks audio playback on mobile. Nothing speaks before that tap.
 * A tap on the mic lets someone say the language instead of reading it.
 */
export function LanguagePicker({
  lang,
  suggested,
  onPick,
}: {
  lang: Lang;
  suggested: Lang | null;
  onPick: (lang: Lang) => void;
}) {
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [warn, setWarn] = useState(false);
  /** No speech engine can run in this window: say so quietly, once. */
  const [voiceOff, setVoiceOff] = useState(false);
  const turnRef = useRef<TurnManager | null>(null);
  const busyRef = useRef(false);
  const clearTimer = useRef<number | null>(null);

  /** A calm hint that fades by itself; only a blocked mic is a warning. */
  const say = (text: string, isWarning = false) => {
    setMessage(text);
    setWarn(isWarning);
    if (clearTimer.current) window.clearTimeout(clearTimer.current);
    clearTimer.current = window.setTimeout(() => setMessage(null), 9000);
  };

  useEffect(() => {
    return () => {
      if (clearTimer.current) window.clearTimeout(clearTimer.current);
      turnRef.current?.dispose();
      turnRef.current = null;
    };
  }, []);

  const pickFromSpeech = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setListening(true);
    setMessage(null);
    const turn = turnRef.current ?? new TurnManager();
    turnRef.current = turn;

    const findLanguage = (result: { text: string; alternatives: string[] }): Lang | null => {
      for (const candidate of [result.text, ...result.alternatives]) {
        const found = matchLanguageName(candidate);
        if (found) return found;
      }
      return null;
    };

    /* Did the person actually say something? Silence is not an error. */
    let heard = false;
    const markHeard = () => {
      heard = true;
    };

    try {
      const first = await turn.listen('hi', { onInterim: markHeard });
      let found = findLanguage(first);
      if (!found && heard) {
        // Odia names are heard better by the Odia recogniser. Skip this when
        // nothing was said, so nobody waits through a second empty listen.
        found = findLanguage(await turn.listen('or', { onInterim: markHeard }));
      }
      if (found) {
        onPick(found);
        return;
      }
      if (!heard) {
        say(t(lang, 'ui_heard_nothing'));
        return;
      }
      say(t(lang, 'ui_language_not_heard'));
    } catch (error) {
      const code = error instanceof VoiceError ? error.code : 'failed';
      if (code === 'audio-capture') {
        say(t(lang, 'mic_blocked'), true);
      } else if (
        code === 'unavailable' ||
        code === 'unsupported' ||
        code === 'network' ||
        code === 'not-allowed' ||
        code === 'service-not-allowed'
      ) {
        // Not the person's mistake, and not worth an error on every tap.
        setVoiceOff(true);
        setMessage(null);
      } else if (!heard) {
        say(t(lang, 'ui_heard_nothing'));
      } else {
        say(t(lang, 'ui_language_not_heard'));
      }
    } finally {
      busyRef.current = false;
      setListening(false);
    }
  };

  return (
    <section className="picker" aria-labelledby="lang-heading">
      <p className="eyebrow" lang="hi">
        भाषा चुनें · ଭାଷା ବାଛନ୍ତୁ · Choose your language
      </p>
      <h1 className="display" id="lang-heading" lang={lang}>
        {t(lang, 'ui_language_choose')}
      </h1>
      <p className="lede" lang={lang}>
        {t(lang, 'ui_language_prompt')}
      </p>

      <ul className="lang-list">
        {LANGUAGES.map((language) => {
          const isSuggested = suggested === language.code;
          return (
            <li key={language.code}>
              <button
                type="button"
                className="lang-btn"
                onClick={() => onPick(language.code)}
                lang={language.code}
                aria-label={`${language.native} — ${language.latin}`}
                style={isSuggested ? { borderColor: 'var(--brand)' } : undefined}
              >
                <span className="lang-swatch" aria-hidden="true">
                  {language.mark}
                </span>
                <span className="grow">
                  <span className="native">{language.native}</span>
                  <span className="latin">{language.latin}</span>
                </span>
                {isSuggested ? (
                  <span className="badge" style={{ margin: 0 }}>
                    <Icon name="check" size={14} />
                    {t(language.code, 'diag_rec')}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      {voiceOff ? (
        <p className="tap-hint" lang={lang}>
          <Icon name="mic" size={18} />
          {t(lang, 'ui_voice_off_here')}
        </p>
      ) : (
        <button
          type="button"
          className="btn btn-block"
          onClick={() => void pickFromSpeech()}
          disabled={listening}
          lang={lang}
        >
          <Icon name="mic" size={22} />
          {listening ? t(lang, 'ui_listening') : t(lang, 'ui_speak_language')}
        </button>
      )}

      {message ? (
        <div className={warn ? 'notice alert' : 'notice'} role="status" style={{ marginTop: '0.6rem' }}>
          <Icon name={warn ? 'alert' : 'mic'} size={20} />
          <span>{message}</span>
        </div>
      ) : null}

      <p className="picker-note" lang={lang}>
        <Icon name="shield" size={20} />
        <span>{t(lang, 'ui_consent')}</span>
      </p>
      <p className="tap-hint" style={{ marginTop: '0.75rem' }} lang={lang}>
        {t(lang, 'ui_language_hint')}
      </p>
      <p className="tap-hint" style={{ marginTop: '0.4rem' }} lang={lang}>
        <Icon name="mic" size={18} />
        {t(lang, 'ui_voice_commands')}
      </p>
    </section>
  );
}
