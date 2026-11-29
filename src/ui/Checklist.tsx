import type { Lang } from '../i18n';
import { t } from '../i18n';
import type { Evaluation } from '../rules/engine';
import { buildChecklist, checklistToText } from '../utils/checklist';
import { openWhatsApp, printChecklist, CSC_URL } from '../utils/share';
import { Icon } from './Icons';

export function Checklist({
  lang,
  evaluations,
  docStatus,
  helperMode,
  onSpeak,
  onNextFamily,
}: {
  lang: Lang;
  evaluations: Evaluation[];
  docStatus: Record<string, boolean | null>;
  helperMode: boolean;
  onSpeak: (text: string) => void;
  onNextFamily: () => void;
}) {
  const data = buildChecklist(evaluations, docStatus, lang);
  const text = checklistToText(data);

  return (
    <section className="checklist" aria-labelledby="checklist-title">
      <h2 id="checklist-title">{data.title}</h2>
      <p className="meta">
        {t(lang, 'ck_date')}: {data.date} · {t(lang, 'ck_lang')}: {data.language}
      </p>

      <h3>{t(lang, 'ck_schemes')}</h3>
      {data.schemes.length === 0 ? (
        <p>{t(lang, 'results_none')}</p>
      ) : (
        <ul>
          {data.schemes.map((scheme) => (
            <li key={scheme.name}>
              {scheme.line}
              <br />
              <span style={{ fontSize: 16, color: 'var(--ink-soft)' }}>
                {t(lang, 'ck_where')}: {scheme.where}
              </span>
            </li>
          ))}
        </ul>
      )}

      {data.ready.length > 0 ? (
        <>
          <h3>{t(lang, 'ck_ready')}</h3>
          <ul>
            {data.ready.map((doc) => (
              <li key={doc.id}>{doc.name}</li>
            ))}
          </ul>
        </>
      ) : null}

      {data.needed.length > 0 ? (
        <>
          <h3>{t(lang, 'ck_needed')}</h3>
          <ul>
            {data.needed.map((doc) => (
              <li key={doc.id}>
                {doc.name} — {doc.where}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="free">{data.freeLine}</p>
      <p style={{ fontSize: 15, color: 'var(--ink-soft)', marginTop: '0.6rem' }}>{data.idsLine}</p>

      <div className="no-print" style={{ display: 'grid', gap: '0.6rem', marginTop: '1rem' }}>
        <div className="tap-area two">
          <button type="button" className="btn" onClick={() => onSpeak(text)}>
            <Icon name="speaker" size={22} />
            {t(lang, 'ui_read_aloud')}
          </button>
          <button type="button" className="btn" onClick={() => openWhatsApp(text)}>
            <Icon name="share" size={22} />
            {t(lang, 'ui_share')}
          </button>
        </div>
        <div className="tap-area two">
          <button type="button" className="btn" onClick={printChecklist}>
            <Icon name="print" size={22} />
            {t(lang, 'ui_print')}
          </button>
          <a className="btn" href={CSC_URL} target="_blank" rel="noreferrer noopener">
            <Icon name="phone" size={22} />
            {t(lang, 'ui_csc')}
          </a>
        </div>
        {helperMode ? (
          <button type="button" className="btn btn-primary btn-block" onClick={onNextFamily}>
            <Icon name="plus" size={22} />
            {t(lang, 'ui_next_family')}
          </button>
        ) : null}
      </div>
    </section>
  );
}
