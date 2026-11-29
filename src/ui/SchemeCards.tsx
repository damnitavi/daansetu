import type { Lang } from '../i18n';
import { t } from '../i18n';
import type { Evaluation } from '../rules/engine';
import { noteFor } from '../rules/reasons';
import { docName } from '../utils/checklist';
import { schemeReason } from '../utils/checklist';
import { Icon } from './Icons';

export function SchemeCards({
  evaluations,
  lang,
}: {
  evaluations: Evaluation[];
  lang: Lang;
}) {
  if (evaluations.length === 0) {
    return (
      <div className="notice alert">
        <Icon name="alert" size={20} />
        <span>{t(lang, 'results_none')}</span>
      </div>
    );
  }

  return (
    <section aria-labelledby="results-title">
      <h2 className="section-title" id="results-title">
        {t(lang, 'ui_results')}
      </h2>
      <div className="scheme-list">
        {evaluations.map((evaluation) => {
          const name = evaluation.rule.names[lang] ?? evaluation.rule.names.en;
          const reason = schemeReason(evaluation, lang);
          const unsure = evaluation.verdict !== 'eligible' || !reason;
          const sourceUrl = evaluation.rule.source_url;
          const docs = evaluation.rule.documents ?? [];
          return (
            <article key={evaluation.rule.id} className={`scheme${unsure ? ' unsure' : ''}`}>
              <span className={`badge${unsure ? ' doubt' : ''}`}>
                <Icon name={unsure ? 'alert' : 'check'} size={13} />
                {unsure ? t(lang, 'badge_confirm') : t(lang, 'badge_may_qualify')}
              </span>
              <h3>{name}</h3>
              <p>
                {unsure
                  ? t(lang, 'scheme_unsure', { scheme: name })
                  : t(lang, 'scheme_eligible', { scheme: name, reason })}
              </p>
              {evaluation.notes.map((condition) => (
                <p key={condition.fact} style={{ marginTop: '0.35rem' }}>
                  {noteFor(condition, lang)}
                </p>
              ))}
              <p className="where">
                <Icon name="doc" size={17} />
                <span>
                  {t(lang, 'ck_where')}: {evaluation.rule.where_to_apply[lang] ?? evaluation.rule.where_to_apply.en}
                </span>
              </p>
              {docs.length > 0 && (
                <p className="scheme-docs" style={{ marginTop: '0.4rem', fontSize: 14, color: 'var(--ink-soft)' }}>
                  <strong>{t(lang, 'ui_required_docs')}:</strong>{' '}
                  {docs.map((id) => docName(id, lang)).join(', ')}
                </p>
              )}
              {sourceUrl ? (
                <p className="scheme-link" style={{ marginTop: '0.4rem' }}>
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    🔗 {t(lang, 'ui_official_link')}
                  </a>
                </p>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
