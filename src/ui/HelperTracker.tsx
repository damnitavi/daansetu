import type { Lang } from '../i18n';
import { languageMeta, t } from '../i18n';
import type { FamilyRow } from '../utils/storage';
import { downloadCsv } from '../utils/share';
import { Icon } from './Icons';

export function HelperTracker({
  lang,
  families,
  onClear,
  onClose,
}: {
  lang: Lang;
  families: FamilyRow[];
  onClear: () => void;
  onClose: () => void;
}) {
  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ['family', 'date', 'language', 'schemes', 'papers_pending'],
      ...families.map((row, index) => [
        `Family ${families.length - index}`,
        new Date(row.createdAt).toLocaleDateString('en-IN'),
        row.language,
        row.schemesFound,
        row.documentsPending,
      ]),
    ];
    downloadCsv('daansetu-families.csv', rows);
  };

  return (
    <section aria-labelledby="tracker-title">
      <h2 className="section-title" id="tracker-title">
        {t(lang, 'ui_tracker')}
      </h2>
      <div className="notice" style={{ marginBottom: '0.75rem' }}>
        <Icon name="shield" size={20} />
        <span>{t(lang, 'ui_helper_note')}</span>
      </div>

      {families.length === 0 ? (
        <p style={{ fontSize: 18, color: 'var(--ink-soft)' }}>{t(lang, 'ui_tracker_empty')}</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t(lang, 'ui_family', { n: '' }).trim() || '#'}</th>
              <th scope="col">{t(lang, 'ui_schemes')}</th>
              <th scope="col">{t(lang, 'ui_pending')}</th>
            </tr>
          </thead>
          <tbody>
            {families.map((row, index) => (
              <tr key={row.id}>
                <td>
                  {index + 1} · {languageMeta(row.language).mark}
                </td>
                <td>{row.schemesFound}</td>
                <td>{row.documentsPending}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="tap-area" style={{ marginTop: '0.9rem' }}>
        <button type="button" className="btn" onClick={exportCsv} disabled={families.length === 0}>
          <Icon name="download" size={22} />
          {t(lang, 'ui_export')}
        </button>
        <button type="button" className="btn" onClick={onClear} disabled={families.length === 0}>
          <Icon name="close" size={22} />
          {t(lang, 'ui_clear')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t(lang, 'ui_back')}
        </button>
      </div>
    </section>
  );
}
