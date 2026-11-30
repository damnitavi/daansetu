import { useState } from 'react';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import { DOCUMENTS, docName } from '../utils/checklist';
import { Icon } from './Icons';
import type { DocumentCheckKnown } from '../documents/check';
import { DocumentPhoto } from './DocumentPhoto';

/**
 * Standalone scanner: pick the paper first, then the normal consent → camera →
 * quality gate → read → check → save flow. It does not depend on the scheme
 * questions, so a paper can be scanned and kept at any time.
 */

const DOC_IDS = Object.keys(DOCUMENTS)
  .filter((id) => !id.startsWith('_'))
  .sort((a, b) => docName(a, 'en').localeCompare(docName(b, 'en')));

export function DocumentScan({
  lang,
  known,
  onSpeak,
  onSaved,
  onOpenWallet,
  registerSave,
}: {
  lang: Lang;
  known: DocumentCheckKnown;
  onSpeak: (text: string) => void;
  onSaved: () => void;
  onOpenWallet: () => void;
  registerSave: (save: (() => void) | null) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);

  if (picked) {
    return (
      <div style={{ display: 'grid', gap: '0.7rem' }}>
        <h2 className="section-title">{docName(picked, lang)}</h2>
        <DocumentPhoto
          key={picked}
          lang={lang}
          docId={picked}
          known={known}
          onSpeak={onSpeak}
          onSaved={onSaved}
          onOpenWallet={onOpenWallet}
          registerSave={registerSave}
        />
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setPicked(null)}>
          <Icon name="back" size={18} />
          {t(lang, 'scan_change')}
        </button>
      </div>
    );
  }

  return (
    <section aria-labelledby="scan-title" lang={lang}>
      <h2 className="section-title" id="scan-title">
        {t(lang, 'ui_scan')}
      </h2>
      <p className="tap-hint" style={{ marginBottom: '0.6rem' }}>
        <Icon name="camera" size={18} />
        {t(lang, 'scan_pick')}
      </p>
      <div className="tap-area">
        {DOC_IDS.map((id) => (
          <button
            key={id}
            type="button"
            className="btn"
            style={{ justifyContent: 'flex-start', textAlign: 'left' }}
            onClick={() => setPicked(id)}
          >
            <Icon name="doc" size={20} />
            {docName(id, lang)}
          </button>
        ))}
      </div>
    </section>
  );
}
