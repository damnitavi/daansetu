import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import { docName } from '../utils/checklist';
import { Icon } from './Icons';
import type { DocCheckResult, DocFields, DocumentCheckKnown } from '../documents/check';
import { STATUS_LABEL, checkDocument, isDocFields, isKnownDocType } from '../documents/check';
import type { PhotoIssue } from '../documents/quality';
import { RETRY_KEY, preparePhoto } from '../documents/quality';
import { openWallet } from '../documents/wallet';
import type { ManualEntry } from '../documents/manual';
import { manualFields } from '../documents/manual';
import { DocumentManual } from './DocumentManual';

/**
 * P1 document photo check, with an optional copy kept on the phone.
 *
 * Consent comes first, then the photo is measured on the phone (blur, light,
 * glare, framing) before anything is uploaded. The photo goes to the server
 * once to read the paper and is discarded there: DaanSetu stores nothing.
 * The person may then choose to keep a downscaled copy of their own paper in
 * the wallet on this device — that copy never leaves the phone.
 *
 * No ID number is ever read, returned or spoken.
 */

/** Reads the `error` code an API response carries, without trusting its body. */
async function errorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body?.error === 'string' ? body.error : '';
  } catch {
    return '';
  }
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
  onSaved,
  onOpenWallet,
  registerSave,
}: {
  lang: Lang;
  docId: string;
  known: DocumentCheckKnown;
  onSpeak: (text: string) => void;
  onSaved?: () => void;
  onOpenWallet?: () => void;
  /** Lets a spoken "save it" reach the button that is on screen. */
  registerSave?: (save: (() => void) | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const namesRef = useRef<Record<string, string>>({});
  const fieldsRef = useRef<DocFields | null>(null);
  const thumbRef = useRef<string>('');
  const prevNamesRef = useRef<Record<string, string>>({});

  const [consented, setConsented] = useState(false);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<DocCheckResult | null>(null);
  const [retry, setRetry] = useState<PhotoIssue[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualResult, setManualResult] = useState(false);
  const [hasThumb, setHasThumb] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const docLabel = docName(docId, lang);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setWorking(true);
    setResult(null);
    setRetry([]);
    setFailed(null);
    setNotSetUp(false);
    setManualResult(false);
    setHasThumb(false);
    setSaved(false);
    setSaveError(null);
    fieldsRef.current = null;
    thumbRef.current = '';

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
        // A missing vision key is a setup problem, not a bad photo: say so
        // plainly instead of blaming the paper.
        const code = await errorCode(response);
        if (code === 'vision_not_configured') {
          setNotSetUp(true);
          onSpeak(t(lang, 'photo_not_setup'));
          return;
        }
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
        expectedDocId: isKnownDocType(docId) ? docId : 'unknown',
        expectedDocName: docLabel,
        fields: data.fields,
        known,
        previousNames: namesRef.current,
      });

      if (data.fields.name) namesRef.current[docId] = data.fields.name;
      fieldsRef.current = data.fields;
      // Snapshot the names before this paper joins the list, so a re-check later
      // compares the same set the live check did.
      prevNamesRef.current = { ...namesRef.current };
      thumbRef.current = photo.thumb;
      setHasThumb(true);
      setResult(checked);
      onSpeak(checked.lines.join(' '));
    } catch {
      setFailed(t(lang, 'photo_failed'));
      onSpeak(t(lang, 'photo_failed'));
    } finally {
      setWorking(false);
    }
  };

  const save = useCallback(async () => {
    const fields = fieldsRef.current;
    const thumb = thumbRef.current;
    if (!result || saved || saving || !fields || !thumb) return;
    setSaving(true);
    setSaveError(null);
    try {
      const wallet = await openWallet();
      await wallet.save({
        docId,
        docLabel,
        fields,
        prevNames: prevNamesRef.current,
        thumb,
      });
      setSaved(true);
      onSpeak(t(lang, 'wallet_saved'));
      onSaved?.();
    } catch {
      setSaveError(t(lang, 'wallet_storage_failed'));
      onSpeak(t(lang, 'wallet_storage_failed'));
    } finally {
      setSaving(false);
    }
  }, [result, saved, saving, docId, docLabel, lang, onSpeak, onSaved]);

  /**
   * The keyless path: the details typed off the paper run through exactly the
   * same checker as a photo. There is no photo to keep, so the wallet is not
   * offered for these results.
   */
  const checkManual = (entry: ManualEntry) => {
    const fields = manualFields(entry);
    if (!fields) return;
    const checked = checkDocument({
      lang,
      expectedDocId: isKnownDocType(docId) ? docId : 'unknown',
      expectedDocName: docLabel,
      fields,
      known,
      previousNames: namesRef.current,
    });
    if (fields.name) namesRef.current[docId] = fields.name;
    fieldsRef.current = fields;
    prevNamesRef.current = { ...namesRef.current };
    thumbRef.current = '';
    setHasThumb(false);
    setManualResult(true);
    setManualOpen(false);
    setNotSetUp(false);
    setFailed(null);
    setRetry([]);
    setSaved(false);
    setResult(checked);
    onSpeak(checked.lines.join(' '));
  };

  /* Voice parity: a spoken "save it" presses the button that is on screen. */
  useEffect(() => {
    if (!registerSave) return;
    registerSave(result && !saved && hasThumb ? () => void save() : null);
    return () => registerSave(null);
  }, [registerSave, result, saved, hasThumb, save]);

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

      {manualOpen ? (
        <DocumentManual
          lang={lang}
          docId={docId}
          today={new Date().toISOString().slice(0, 10)}
          onSubmit={checkManual}
          onCancel={() => setManualOpen(false)}
        />
      ) : !consented ? (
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

      {manualResult ? (
        <p className="tap-hint" lang={lang}>
          <Icon name="shield" size={18} />
          {t(lang, 'photo_manual_note')}
        </p>
      ) : null}

      {result && !saved && hasThumb ? (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void save()}
          disabled={saving}
          lang={lang}
        >
          <Icon name="doc" size={20} />
          {saving ? t(lang, 'wallet_checking') : t(lang, 'ui_save_doc')}
        </button>
      ) : null}

      {saved ? (
        <div className="notice brand" role="status" lang={lang}>
          <Icon name="check" size={20} />
          <span>
            <strong>{t(lang, 'wallet_saved')}</strong> {t(lang, 'wallet_privacy')}
          </span>
        </div>
      ) : null}

      {saved && onOpenWallet ? (
        <button type="button" className="btn" onClick={onOpenWallet} lang={lang}>
          <Icon name="doc" size={20} />
          {t(lang, 'ui_wallet')}
        </button>
      ) : null}

      {result ? (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setResult(null);
            setManualResult(false);
          }}
          lang={lang}
        >
          <Icon name="check" size={20} />
          {t(lang, 'photo_office_ok')}
        </button>
      ) : null}

      {saveError ? (
        <p className="notice alert" role="status" lang={lang}>
          <Icon name="alert" size={18} />
          <span>{saveError}</span>
        </p>
      ) : null}

      {notSetUp ? (
        <>
          <div className="notice alert" role="status" lang={lang}>
            <Icon name="alert" size={20} />
            <span>
              <strong>{t(lang, 'photo_not_setup')}</strong>
            </span>
          </div>
          <p className="tap-hint" lang={lang}>
            <Icon name="shield" size={18} />
            {t(lang, 'photo_setup_detail')}
          </p>
        </>
      ) : null}

      {notSetUp || failed || (!result && !working) ? (
        <button type="button" className="btn" onClick={() => setManualOpen(true)} lang={lang}>
          <Icon name="doc" size={20} />
          {t(lang, 'photo_manual_open')}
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
