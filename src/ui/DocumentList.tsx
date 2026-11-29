import type { Lang } from '../i18n';
import { t } from '../i18n';
import { docName, docWhere } from '../utils/checklist';
import { Icon } from './Icons';

export function DocumentList({
  lang,
  docIds,
  status,
}: {
  lang: Lang;
  docIds: string[];
  status: Record<string, boolean | null>;
}) {
  if (docIds.length === 0) return null;
  const ready = docIds.filter((id) => status[id] === true).length;

  return (
    <section aria-labelledby="docs-title">
      <h2 className="section-title" id="docs-title">
        {t(lang, 'ui_documents')} · {ready}/{docIds.length}
      </h2>
      <div>
        {docIds.map((id) => {
          const have = status[id] === true;
          const no = status[id] === false;
          return (
            <div key={id} className="doc-row" data-have={have ? 'yes' : no ? 'no' : 'unknown'}>
              <span className="mark" aria-hidden="true">
                <Icon name={have ? 'check' : no ? 'close' : 'doc'} size={have || no ? 16 : 14} />
              </span>
              <span>
                <span className="doc-name">{docName(id, lang)}</span>
                <span className="sr-only">
                  {have ? ` — ${t(lang, 'ck_ready')}` : no ? ` — ${t(lang, 'ck_needed')}` : ''}
                </span>
                {no ? <span className="doc-where">{docWhere(id, lang)}</span> : null}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
