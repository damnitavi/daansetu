import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import { docName } from '../utils/checklist';
import { Icon } from './Icons';
import type { DocCheckResult, DocFields, DocumentCheckKnown, KnownDocType } from '../documents/check';
import { STATUS_LABEL, checkDocument } from '../documents/check';
import type { PhotoIssue } from '../documents/quality';
import { RETRY_KEY, preparePhoto } from '../documents/quality';

/**
 * P1 document photo check.
 *
 * Consent comes first, then the photo is measured on the phone (blur, light,
 * glare, framing) before anything is uploaded. The photo goes to the server
 * once, is used for the answer and discarded: no storage, no logging, and no
 * ID number is ever read, returned or spoken.
 */

function isDocFields(value: unknown): value is DocFields {
  if (!value || typeof value !== 'object') return false;
  const fields = value as Record<string, unknown>;
  return (
    typeof fields.readable === 'boolean' &&
    typeof fields.document_type === 'string' &&
    typeof fields.id_number_present === 'boolean'
  );
}

const STATUS_STYLE: Record<DocCheckResult['status'], string> = {
  green: 'notice brand',
  amber: 'notice',
  red: 'notice alert',
};

export function DocumentPhoto({
  lang,
  docId,
  known,
  onSpeak,
}: {
  lang: Lang;
  docId: string;
  known: DocumentCheckKnown;
  onSpeak: (text: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const namesRef = useRef<Record<string, string>>({});
  const [consented, setConsented] = useState(false);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<DocCheckResult | null>(null);
  const [retry, setRetry] = useState<PhotoIssue[]>([]);
  const [failed, setFailed] = useState<string | null>(null);

  const docLabel = docName(docId, lang);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setWorking(true);
    setResult(null);
    setRetry([]);
    setFailed(null);

    try {
      const photo = await preparePhoto(file);

      if (!photo.quality.ok) {
        const issues = photo.quality.issues;
        setRetry(issues);
        onSpeak(issues.map((issue) => t(lang, RETRY_KEY[issue])).join(' '));
        return;
      }

      const response = await fetch('/api/check-document', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          imageBase64: photo.base64,
          mimeType: photo.mimeType,
          docType: docLabel,
          lang,
        }),
      });

      if (!response.ok) {
        setFailed(t(lang, 'photo_unavailable'));
        onSpeak(t(lang, 'photo_unavailable'));
        return;
      }

      const data = (await response.json()) as { fields?: unknown };
      if (!isDocFields(data.fields)) {
        setFailed(t(lang, 'photo_unavailable'));
        onSpeak(t(lang, 'photo_unavailable'));
        return;
      }

      const checked = checkDocument({
        lang,
        expectedDocId: docId as KnownDocType,
        expectedDocName: docLabel,
        fields: data.fields,
        known,
        previousNames: namesRef.current,
      });

      if (data.fields.name) namesRef.current[docId] = data.fields.name;
      setResult(checked);
      onSpeak(checked.lines.join(' '));
    } catch {
      setFailed(t(lang, 'photo_failed'));
      onSpeak(t(lang, 'photo_failed'));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="no-print" style={{ display: 'grid', gap: '0.5rem' }}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
      />

      {!consented ? (
        <>
          <p className="tap-hint" lang={lang}>
            <Icon name="shield" size={18} />
            {t(lang, 'photo_consent')}
          </p>
          <button type="button" className="btn" onClick={() => setConsented(true)} lang={lang}>
            <Icon name="camera" size={22} />
            {t(lang, 'photo_consent_ok')}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn"
          onClick={() => inputRef.current?.click()}
          disabled={working}
          lang={lang}
        >
          <Icon name="camera" size={22} />
          {working ? t(lang, 'ui_photo_checking') : t(lang, 'ui_photo_take')}
        </button>
      )}

      {retry.length > 0 ? (
        <div className="notice" role="status" lang={lang}>
          <Icon name="camera" size={20} />
          <span>{retry.map((issue) => t(lang, RETRY_KEY[issue])).join(' ')}</span>
        </div>
      ) : null}

      {result ? (
        <div className={STATUS_STYLE[result.status]} role="status" lang={lang}>
          <Icon name={result.status === 'green' ? 'check' : 'alert'} size={20} />
          <span>
            <strong>{t(lang, STATUS_LABEL[result.status])}</strong>
            {' — '}
            {result.lines.map((line) => line).join(' ')}
          </span>
        </div>
      ) : null}

      {result ? (
        <p className="tap-hint" lang={lang}>
          <Icon name="shield" size={18} />
          {t(lang, 'photo_not_forged')}
        </p>
      ) : null}

      {result ? (
        <button type="button" className="btn" onClick={() => setResult(null)} lang={lang}>
          <Icon name="check" size={20} />
          {t(lang, 'photo_office_ok')}
        </button>
      ) : null}

      {failed ? (
        <p className="notice alert" role="status" lang={lang}>
          <Icon name="alert" size={18} />
          <span>{failed}</span>
        </p>
      ) : null}
    </div>
  );
}
