import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import { docName } from '../utils/checklist';
import { Icon } from './Icons';

interface CheckResult {
  looks_like: 'match' | 'mismatch' | 'unclear';
  name_on_document: string | null;
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Downscale to 1280px before sending; the image is never stored. */
async function shrink(file: File): Promise<{ base64: string; mimeType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no_canvas');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  return { base64: dataUrl.split(',')[1] ?? '', mimeType: 'image/jpeg' };
}

/**
 * P1 document photo check. The photo goes to the server once, is used for the
 * answer and discarded: no storage, no logging.
 */
export function DocumentPhoto({
  lang,
  docId,
  onSpeak,
}: {
  lang: Lang;
  docId: string;
  onSpeak: (text: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const namesRef = useRef<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'working' | 'error'>('idle');
  const [result, setResult] = useState<CheckResult | null>(null);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setStatus('working');
    setResult(null);
    try {
      const { base64, mimeType } = await shrink(file);
      const response = await fetch('/api/check-document', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType, docType: docName(docId, lang), lang }),
      });
      if (!response.ok) throw new Error('failed');
      const data = (await response.json()) as CheckResult;
      setResult(data);
      setStatus('idle');

      const lines: string[] = [];
      if (data.looks_like === 'match') lines.push(t(lang, 'photo_match', { doc: docName(docId, lang) }));
      else if (data.looks_like === 'mismatch') lines.push(t(lang, 'photo_mismatch', { doc: docName(docId, lang) }));
      else lines.push(t(lang, 'photo_unclear'));

      if (data.name_on_document) {
        const clean = normalizeName(data.name_on_document);
        const other = Object.entries(namesRef.current).find(([otherId]) => otherId !== docId);
        if (other && clean && normalizeName(other[1]) !== clean) {
          lines.push(t(lang, 'photo_name_differs'));
        }
        namesRef.current[docId] = data.name_on_document;
      }
      lines.push(t(lang, 'photo_confirm'));
      onSpeak(lines.join(' '));
    } catch {
      setStatus('error');
      onSpeak(t(lang, 'photo_failed'));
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
      <button
        type="button"
        className="btn"
        onClick={() => inputRef.current?.click()}
        disabled={status === 'working'}
      >
        <Icon name="camera" size={22} />
        {status === 'working' ? t(lang, 'ui_photo_checking') : t(lang, 'ui_photo_take')}
      </button>
      {result ? (
        <p className="notice brand" role="status">
          <Icon name={result.looks_like === 'match' ? 'check' : 'alert'} size={18} />
          <span>
            {result.looks_like === 'match'
              ? t(lang, 'photo_match', { doc: docName(docId, lang) })
              : result.looks_like === 'mismatch'
                ? t(lang, 'photo_mismatch', { doc: docName(docId, lang) })
                : t(lang, 'photo_unclear')}
          </span>
        </p>
      ) : null}
      {status === 'error' ? (
        <p className="notice alert" role="status">
          <Icon name="alert" size={18} />
          <span>{t(lang, 'photo_failed')}</span>
        </p>
      ) : null}
    </div>
  );
}
