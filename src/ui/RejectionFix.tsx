import type { Lang } from '../i18n';
import { t } from '../i18n';
import { REJECTION_CODES, REJECTION_LABEL_KEY, rejectionEntry } from '../rules/rejection';
import type { RejectionCode } from '../rules/rejection';
import { Icon } from './Icons';

export function RejectionReasons({
  lang,
  onPick,
  active,
}: {
  lang: Lang;
  onPick: (code: RejectionCode) => void;
  active: string | null;
}) {
  return (
    <div className="reason-grid" role="group" aria-label={t(lang, 'ui_rejection_title')}>
      {REJECTION_CODES.map((code) => (
        <button
          key={code}
          type="button"
          className={`btn${active === code ? ' btn-primary' : ''}`}
          onClick={() => onPick(code)}
          aria-pressed={active === code}
        >
          <Icon name={code === 'OTHER' ? 'alert' : 'doc'} size={20} />
          {t(lang, REJECTION_LABEL_KEY[code])}
        </button>
      ))}
    </div>
  );
}

export function RejectionExplanation({
  lang,
  code,
  onClose,
  onSpeak,
}: {
  lang: Lang;
  code: string;
  onClose: () => void;
  onSpeak: (text: string) => void;
}) {
  const entry = rejectionEntry(code);
  const explain = entry.explain[lang] ?? entry.explain.en;
  const fix = entry.fix[lang] ?? entry.fix.en;

  return (
    <section className="scheme" style={{ borderLeftColor: 'var(--alert)' }} aria-labelledby="rejection-title">
      <h3 id="rejection-title">{t(lang, 'ui_rejection_title')}</h3>
      <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.5rem' }}>
        <p className="section-title" style={{ margin: 0 }}>
          {t(lang, 'ui_rejection_explain')}
        </p>
        <p style={{ color: 'var(--ink)' }}>{explain}</p>
        <p className="section-title" style={{ margin: 0 }}>
          {t(lang, 'ui_rejection_fix')}
        </p>
        <p style={{ color: 'var(--ink)' }}>{fix}</p>
      </div>
      <div className="no-print" style={{ display: 'grid', gap: '0.6rem', marginTop: '0.9rem' }}>
        <button type="button" className="btn" onClick={() => onSpeak(`${explain} ${fix}`)}>
          <Icon name="speaker" size={22} />
          {t(lang, 'ui_replay')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t(lang, 'ui_back')}
          <Icon name="arrowRight" size={22} />
        </button>
      </div>
    </section>
  );
}
