import { useState } from 'react';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import type { ManualEntry } from '../documents/manual';
import { Icon } from './Icons';

/**
 * Typing the details off the paper when the photo reader is unavailable.
 *
 * Deliberately short: date, optional expiry, one seal/signature question and
 * two optional fields. The same check.ts rules run on the result, so a stale
 * income certificate still turns amber here.
 */

export function DocumentManual({
  lang,
  docId,
  today,
  onSubmit,
  onCancel,
}: {
  lang: Lang;
  docId: string;
  /** YYYY-MM-DD cap for the date input: a future issue date is never right. */
  today: string;
  onSubmit: (entry: ManualEntry) => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [hasSeal, setHasSeal] = useState(true);
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('');
  const [empty, setEmpty] = useState(false);

  return (
    <form
      className="manual-form"
      lang={lang}
      onSubmit={(event) => {
        event.preventDefault();
        if (!date) {
          setEmpty(true);
          return;
        }
        onSubmit({ docId, date, validUntil, hasSeal, name, district });
      }}
    >
      <p className="tap-hint">
        <Icon name="doc" size={18} />
        {t(lang, 'photo_manual_intro')}
      </p>

      <div className="field">
        <label htmlFor="manual-date">{t(lang, 'photo_manual_date')}</label>
        <input
          id="manual-date"
          className="input"
          type="date"
          value={date}
          max={today}
          onChange={(event) => {
            setDate(event.target.value);
            setEmpty(false);
          }}
        />
      </div>

      <div className="field">
        <label htmlFor="manual-valid">{t(lang, 'photo_manual_valid_until')}</label>
        <input
          id="manual-valid"
          className="input"
          type="date"
          value={validUntil}
          onChange={(event) => setValidUntil(event.target.value)}
        />
      </div>

      <div className="field">
        <span>{t(lang, 'photo_manual_seal')}</span>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className={`btn${hasSeal ? ' btn-primary' : ''}`}
            aria-pressed={hasSeal}
            onClick={() => setHasSeal(true)}
          >
            {t(lang, 'ui_yes')}
          </button>
          <button
            type="button"
            className={`btn${hasSeal ? '' : ' btn-primary'}`}
            aria-pressed={!hasSeal}
            onClick={() => setHasSeal(false)}
          >
            {t(lang, 'ui_no')}
          </button>
        </div>
      </div>

      <div className="field">
        <label htmlFor="manual-name">{t(lang, 'photo_manual_name')}</label>
        <input
          id="manual-name"
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          dir="auto"
        />
      </div>

      <div className="field">
        <label htmlFor="manual-district">{t(lang, 'photo_manual_district')}</label>
        <input
          id="manual-district"
          className="input"
          value={district}
          onChange={(event) => setDistrict(event.target.value)}
          autoComplete="off"
          dir="auto"
        />
      </div>

      {empty ? (
        <p className="notice alert" role="status">
          <Icon name="alert" size={18} />
          <span>{t(lang, 'photo_manual_empty')}</span>
        </p>
      ) : null}

      <button type="submit" className="btn btn-primary" disabled={!date}>
        <Icon name="check" size={20} />
        {t(lang, 'photo_manual_check')}
      </button>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>
        {t(lang, 'photo_manual_cancel')}
      </button>
    </form>
  );
}
