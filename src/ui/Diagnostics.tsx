import { useEffect, useState } from 'react';
import { LANGUAGES, t } from '../i18n';
import type { Lang } from '../i18n';
import { hasBrowserRecognition, resolveAsrProvider, setAsrOverride, isSecureForMic } from '../voice/config';
import type { AsrProviderName } from '../voice/config';
import { TurnManager } from '../voice/turn';
import { speak, installedVoices, cloudVoiceDisabled } from '../voice/tts';
import { cloudAsrUnavailable } from '../voice/asr';
import { Icon } from './Icons';

type Status = 'idle' | 'pass' | 'fail';

interface AsrCheck {
  status: Status;
  provider: string;
  text: string;
  alternatives: string[];
  confidence: number | null;
  error?: string;
}

interface Check {
  mic: Status;
  asr: AsrCheck;
  tts: { status: Status; provider: string };
}

const EMPTY: Check = {
  mic: 'idle',
  asr: { status: 'idle', provider: '', text: '', alternatives: [], confidence: null },
  tts: { status: 'idle', provider: '' },
};

function Pill({ status, lang }: { status: Status; lang: Lang }) {
  if (status === 'pass') {
    return (
      <span className="pill pass">
        <Icon name="check" size={13} />
        {t(lang, 'diag_pass')}
      </span>
    );
  }
  if (status === 'fail') {
    return (
      <span className="pill fail">
        <Icon name="close" size={13} />
        {t(lang, 'diag_fail')}
      </span>
    );
  }
  return <span className="pill idle">{t(lang, 'diag_idle')}</span>;
}

function DiagCard({
  lang,
  native,
  check,
  onChange,
}: {
  lang: Lang;
  native: string;
  check: Check;
  onChange: (next: Check) => void;
}) {
  const [force, setForce] = useState<'auto' | AsrProviderName>('auto');
  const [busy, setBusy] = useState<'asr' | 'tts' | null>(null);

  const checkMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      onChange({ ...check, mic: 'pass' });
    } catch {
      onChange({ ...check, mic: 'fail' });
    }
  };

  const runAsr = async () => {
    const chosen: AsrProviderName =
      force === 'auto'
        ? hasBrowserRecognition() && resolveAsrProvider(lang) === 'webspeech'
          ? 'webspeech'
          : 'cloud'
        : force;
    if (chosen === 'webspeech' && !hasBrowserRecognition()) {
      onChange({
        ...check,
        asr: { status: 'fail', provider: 'webspeech', text: '', alternatives: [], confidence: null, error: 'unsupported' },
      });
      return;
    }
    setBusy('asr');
    const turn = new TurnManager();
    try {
      const result = await turn.probe(lang, chosen);
      onChange({
        ...check,
        mic: 'pass',
        asr: {
          status: 'pass',
          provider: result.provider,
          text: result.text,
          alternatives: result.alternatives,
          confidence: result.confidence,
        },
      });
      setAsrOverride(lang, result.provider);
    } catch (error) {
      onChange({
        ...check,
        asr: {
          status: 'fail',
          provider: chosen,
          text: '',
          alternatives: [],
          confidence: null,
          error: error instanceof Error && 'code' in error ? String((error as { code: string }).code) : 'failed',
        },
      });
    } finally {
      turn.dispose();
      setBusy(null);
    }
  };

  const runTts = async () => {
    setBusy('tts');
    const result = await speak(t(lang, 'greeting'), lang);
    onChange({
      ...check,
      tts: { status: result.silent ? 'fail' : 'pass', provider: result.provider },
    });
    setBusy(null);
  };

  return (
    <section className="diag-card" aria-labelledby={`diag-${lang}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        <h2 id={`diag-${lang}`} lang={lang}>
          {native}
        </h2>
        <span style={{ color: 'var(--ink-soft)', fontSize: 14 }}>{lang}</span>
      </div>

      <div style={{ display: 'grid', gap: '0.4rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 17 }}>{t(lang, 'diag_mic')}</strong>
          <button type="button" className="btn btn-sm" onClick={checkMic}>
            {t(lang, 'diag_check')}
          </button>
          <span style={{ marginLeft: 'auto' }}>
            <Pill status={check.mic} lang={lang} />
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 17 }}>{t(lang, 'diag_asr')}</strong>
          <button type="button" className="btn btn-sm" onClick={runAsr} disabled={busy !== null}>
            {busy === 'asr' ? t(lang, 'ui_thinking') : t(lang, 'diag_say')}
          </button>
          <label style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', fontSize: 15 }}>
            <span className="sr-only">{t(lang, 'diag_provider')}</span>
            <select
              className="input"
              style={{ minHeight: 44, fontSize: 16, padding: '0 0.5rem' }}
              value={force}
              onChange={(event) => setForce(event.target.value as 'auto' | AsrProviderName)}
            >
              <option value="auto">auto</option>
              <option value="webspeech">browser</option>
              <option value="cloud">cloud</option>
            </select>
          </label>
          <span style={{ marginLeft: 'auto' }}>
            <Pill status={check.asr.status} lang={lang} />
          </span>
        </div>

        {check.asr.status !== 'idle' ? (
          <div className="mono">
            <div>
              {t(lang, 'diag_raw')}: {check.asr.text || '—'}
            </div>
            <div>
              {t(lang, 'diag_alts')}: {check.asr.alternatives.filter(Boolean).join(' | ') || '—'}
            </div>
            <div>
              {t(lang, 'diag_conf')}:{' '}
              {check.asr.confidence === null ? 'unknown' : check.asr.confidence.toFixed(2)} ·{' '}
              {t(lang, 'diag_provider')}: {check.asr.provider || '—'}
            </div>
            {check.asr.error ? <div>error: {check.asr.error}</div> : null}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 17 }}>{t(lang, 'diag_tts')}</strong>
          <button type="button" className="btn btn-sm" onClick={runTts} disabled={busy !== null}>
            {busy === 'tts' ? t(lang, 'ui_speaking') : t(lang, 'diag_play')}
          </button>
          {check.tts.status !== 'idle' ? (
            <span className="mono">
              {t(lang, 'diag_provider')}: {check.tts.provider || t(lang, 'diag_no_provider')}
            </span>
          ) : null}
          <span style={{ marginLeft: 'auto' }}>
            <Pill status={check.tts.status} lang={lang} />
          </span>
        </div>
      </div>
    </section>
  );
}

export default function Diagnostics() {
  const [checks, setChecks] = useState<Record<Lang, Check>>({
    hi: EMPTY,
    or: EMPTY,
    en: EMPTY,
  });
  const [env, setEnv] = useState<{
    permission: string;
    recognition: boolean;
    voices: { lang: string; name: string }[];
  }>({ permission: 'checking', recognition: false, voices: [] });

  useEffect(() => {
    document.documentElement.lang = 'en';
    let alive = true;
    const run = async () => {
      let permission = 'unknown';
      try {
        const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        permission = status.state;
      } catch {
        permission = 'not reportable';
      }
      if (!alive) return;
      setEnv({ permission, recognition: hasBrowserRecognition(), voices: installedVoices() });
    };
    void run();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="page">
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brandmark">
            <span className="dot" aria-hidden="true">
              <Icon name="speaker" size={19} />
            </span>
            <span>
              <span className="name">{t('en', 'diag_title')}</span>
              <span className="tag">DaanSetu</span>
            </span>
          </div>
          <a className="chip" href="/">
            <Icon name="back" size={17} />
            {t('en', 'diag_back')}
          </a>
        </div>
      </header>

      <main className="shell stage">
        <div>
          <h1 style={{ fontSize: 28, margin: '0 0 0.3rem', letterSpacing: '-0.02em' }}>
            {t('en', 'diag_title')}
          </h1>
          <p style={{ fontSize: 18, color: 'var(--ink-soft)', margin: 0 }}>{t('en', 'diag_intro')}</p>
          {!isSecureForMic() ? (
            <p className="notice alert" style={{ marginTop: '0.75rem' }}>
              <Icon name="lock" size={18} />
              {t('en', 'diag_https')}
            </p>
          ) : null}
        </div>

        <section className="diag-card" aria-labelledby="diag-browser">
          <h2 id="diag-browser">This browser</h2>
          <ul className="mono" style={{ margin: 0, paddingLeft: '1.1rem', lineHeight: 1.9 }}>
            <li>microphone permission: {env.permission}</li>
            <li>
              browser speech recognition:{' '}
              {env.recognition ? 'available' : 'not available in this browser'}
            </li>
            <li>
              installed voices:{' '}
              {env.voices.length
                ? [...new Set(env.voices.map((voice) => voice.lang))].join(', ')
                : 'none'}
            </li>
            <li>
              cloud speech (needs a key in .env):{' '}
              {cloudAsrUnavailable() || cloudVoiceDisabled() ? 'not configured' : 'unknown until first use'}
            </li>
          </ul>
          <p className="tap-hint" style={{ marginTop: '0.5rem' }}>
            If the microphone says <strong>denied</strong> or the voice list has no{' '}
            <strong>hi</strong>/<strong>or</strong> entry, voice cannot work here. Allow the
            microphone in the address bar and reload, or set speech keys in <code>.env</code>.
          </p>
        </section>

        {LANGUAGES.map((language) => (
          <DiagCard
            key={language.code}
            lang={language.code}
            native={language.native}
            check={checks[language.code]}
            onChange={(next) => setChecks((current) => ({ ...current, [language.code]: next }))}
          />
        ))}

        <section aria-labelledby="diag-table">
          <h2 className="section-title" id="diag-table">
            {t('en', 'diag_rec')}
          </h2>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Language</th>
                <th scope="col">{t('en', 'diag_mic')}</th>
                <th scope="col">{t('en', 'diag_asr')}</th>
                <th scope="col">{t('en', 'diag_tts')}</th>
                <th scope="col">{t('en', 'diag_provider')}</th>
              </tr>
            </thead>
            <tbody>
              {LANGUAGES.map((language) => {
                const check = checks[language.code];
                const recommended =
                  check.asr.status === 'pass'
                    ? check.asr.provider
                    : resolveAsrProvider(language.code);
                return (
                  <tr key={language.code}>
                    <td lang={language.code}>{language.native}</td>
                    <td>
                      <Pill status={check.mic} lang="en" />
                    </td>
                    <td>
                      <Pill status={check.asr.status} lang="en" />
                    </td>
                    <td>
                      <Pill status={check.tts.status} lang="en" />
                    </td>
                    <td>{recommended}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <p className="tap-hint">
          <Icon name="shield" size={18} />
          {t('en', 'ui_consent')}
        </p>
      </main>
    </div>
  );
}
