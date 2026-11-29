import { useMemo, useState } from 'react';
import { DISTRICTS } from '../understand/districts';
import { normalize } from '../understand/parsers';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import { Icon } from './Icons';

export function YesNo({
  lang,
  onAnswer,
  yesLabel,
  noLabel,
}: {
  lang: Lang;
  onAnswer: (value: boolean) => void;
  yesLabel?: string;
  noLabel?: string;
}) {
  return (
    <div className="tap-area two">
      <button type="button" className="btn btn-primary" onClick={() => onAnswer(true)}>
        <Icon name="check" size={22} />
        {yesLabel ?? t(lang, 'ui_yes')}
      </button>
      <button type="button" className="btn" onClick={() => onAnswer(false)}>
        <Icon name="close" size={22} />
        {noLabel ?? t(lang, 'ui_no')}
      </button>
    </div>
  );
}

export function NumberPad({
  lang,
  min,
  max,
  onSubmit,
}: {
  lang: Lang;
  min: number;
  max: number;
  onSubmit: (value: number) => void;
}) {
  const [digits, setDigits] = useState('');
  const value = digits ? Number(digits) : null;
  const valid = value !== null && value >= min && value <= max;

  const push = (digit: string) => {
    setDigits((current) => {
      const next = `${current}${digit}`.replace(/^0+(?=\d)/, '');
      return next.length > 3 ? current : next;
    });
  };

  return (
    <div className="tap-area" style={{ gap: '0.6rem' }}>
      <div className="numpad-out" aria-live="polite" aria-label={`${t(lang, 'fact_age')} ${digits || '—'}`}>
        <span>{digits || '—'}</span>
        {digits ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setDigits('')}
            aria-label={t(lang, 'ui_clear')}
            style={{ marginLeft: 'auto' }}
          >
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </div>
      <div className="numpad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button key={digit} type="button" className="btn" onClick={() => push(digit)}>
            {digit}
          </button>
        ))}
        <button
          type="button"
          className="btn"
          onClick={() => push('0')}
          aria-label="0"
        >
          0
        </button>
        <button type="button" className="btn btn-primary" disabled={!valid} onClick={() => value !== null && onSubmit(value)}>
          <Icon name="check" size={22} />
          {t(lang, 'ui_continue')}
        </button>
      </div>
    </div>
  );
}

export function DistrictList({ lang, onPick }: { lang: Lang; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const needle = normalize(query);

  const matches = useMemo(() => {
    const sorted = [...DISTRICTS].sort((a, b) => a.en.localeCompare(b.en));
    if (!needle) return sorted;
    return sorted.filter((district) => {
      const haystack = [district.en, district.hi, district.or, ...district.variants]
        .map((name) => normalize(name))
        .join(' ');
      return haystack.includes(needle);
    });
  }, [needle]);

  return (
    <div className="field">
      <label htmlFor="district-search">{t(lang, 'ask_district')}</label>
      <div style={{ position: 'relative' }}>
        <input
          id="district-search"
          className="input"
          style={{ paddingLeft: '2.4rem' }}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(lang, 'ui_search_placeholder')}
          autoComplete="off"
          inputMode="search"
        />
        <span
          aria-hidden="true"
          style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-soft)' }}
        >
          <Icon name="search" size={20} />
        </span>
      </div>
      <div className="district-list" role="listbox" aria-label={t(lang, 'ask_district')}>
        {matches.map((district) => (
          <button
            key={district.id}
            type="button"
            role="option"
            aria-selected={false}
            onClick={() => onPick(district.id)}
            lang={lang}
          >
            {district[lang] ?? district.en}
            <span style={{ color: 'var(--ink-soft)', fontSize: 15 }}> · {district.en}</span>
          </button>
        ))}
        {matches.length === 0 ? (
          <p style={{ padding: '0.6rem', fontSize: 17, color: 'var(--ink-soft)' }}>
            {t(lang, 'ui_no_match')}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function EventChoices({
  lang,
  onPick,
  onElse,
}: {
  lang: Lang;
  onPick: (event: 'DEATH_IN_FAMILY' | 'GIRL_IN_SCHOOL' | 'DISABILITY_ILLNESS') => void;
  onElse: () => void;
}) {
  return (
    <div className="tap-area">
      <p className="section-title" style={{ margin: '0 0 0.1rem' }}>
        {t(lang, 'ask_event_choose')}
      </p>
      <button type="button" className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => onPick('DEATH_IN_FAMILY')}>
        <Icon name="users" size={22} />
        {t(lang, 'event_death')}
      </button>
      <button type="button" className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => onPick('GIRL_IN_SCHOOL')}>
        <Icon name="doc" size={22} />
        {t(lang, 'event_girl')}
      </button>
      <button type="button" className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => onPick('DISABILITY_ILLNESS')}>
        <Icon name="shield" size={22} />
        {t(lang, 'event_disability')}
      </button>
      <button type="button" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={onElse}>
        <Icon name="arrowRight" size={22} />
        {t(lang, 'ui_something_else')}
      </button>
    </div>
  );
}

export function ContinueButton({ lang, onClick, label }: { lang: Lang; onClick: () => void; label?: string }) {
  return (
    <button type="button" className="btn btn-primary btn-block" onClick={onClick}>
      {label ?? t(lang, 'ui_continue')}
      <Icon name="arrowRight" size={22} />
    </button>
  );
}
