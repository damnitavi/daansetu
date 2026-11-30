import { useCallback, useEffect, useState } from 'react';
import type { Lang } from '../i18n';
import { t } from '../i18n';
import { docName } from '../utils/checklist';
import { Icon } from './Icons';
import type { DocCheckResult, DocumentCheckKnown } from '../documents/check';
import { STATUS_LABEL } from '../documents/check';
import type { WalletDoc } from '../documents/wallet';
import { openWallet, recheckWalletDoc, savedOn, walletSummary } from '../documents/wallet';

/**
 * The wallet screen: papers the person chose to keep on their own phone.
 *
 * Every paper is re-checked with the saved details each time the list opens,
 * so an expired income certificate shows amber without anyone doing anything.
 * The wording is fixed: "looks right" or "please look again", then the office
 * reminder. Nothing here claims a paper is genuine, and nothing is uploaded.
 */

const STATUS_STYLE: Record<DocCheckResult['status'], string> = {
  green: 'notice brand',
  amber: 'notice',
  red: 'notice alert',
};

const STATUS_ICON: Record<DocCheckResult['status'], 'check' | 'alert'> = {
  green: 'check',
  amber: 'alert',
  red: 'alert',
};

export function DocumentWallet({
  lang,
  known,
  refreshKey,
  onSpeak,
  onScan,
  onClose,
}: {
  lang: Lang;
  known: DocumentCheckKnown;
  /** Bumped by the app after a new paper is saved, so the list reloads. */
  refreshKey: number;
  onSpeak: (text: string) => void;
  onScan: () => void;
  onClose: () => void;
}) {
  const [docs, setDocs] = useState<WalletDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const wallet = await openWallet();
      setDocs(await wallet.list());
      setError(null);
    } catch {
      setDocs([]);
      setError(t(lang, 'wallet_storage_failed'));
    }
  }, [lang]);

  useEffect(() => {
    void load();
  }, [load, refreshKey, tick]);

  const remove = async (id: string) => {
    try {
      const wallet = await openWallet();
      await wallet.remove(id);
      setConfirmDelete(null);
      setOpenId(null);
      setTick((value) => value + 1);
      onSpeak(t(lang, 'wallet_deleted'));
    } catch {
      setError(t(lang, 'wallet_storage_failed'));
    }
  };

  const clear = async () => {
    try {
      const wallet = await openWallet();
      await wallet.clear();
      setConfirmClear(false);
      setOpenId(null);
      setTick((value) => value + 1);
      onSpeak(t(lang, 'wallet_cleared'));
    } catch {
      setError(t(lang, 'wallet_storage_failed'));
    }
  };

  const recheck = async (doc: WalletDoc) => {
    const result = recheckWalletDoc(doc, known, lang);
    setTick((value) => value + 1);
    onSpeak([t(lang, 'wallet_rechecked'), ...result.lines].join(' '));
    try {
      const wallet = await openWallet();
      await wallet.touch(doc.id);
    } catch {
      /* the check still works; only the "checked today" date is skipped */
    }
  };

  if (docs === null) {
    return (
      <p className="tap-hint" aria-live="polite">
        {t(lang, 'wallet_checking')}
      </p>
    );
  }

  const open = openId ? docs.find((doc) => doc.id === openId) ?? null : null;
  const openResult = open ? recheckWalletDoc(open, known, lang) : null;

  return (
    <section className="wallet" aria-labelledby="wallet-title" lang={lang}>
      <div className="wallet-head">
        <h2 className="section-title" id="wallet-title">
          {t(lang, 'ui_wallet')}
          {docs.length ? ` · ${t(lang, 'wallet_count', { n: docs.length })}` : ''}
        </h2>
      </div>

      {error ? (
        <p className="notice alert" role="status">
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </p>
      ) : null}

      {docs.length === 0 ? (
        <p className="notice" role="status">
          <Icon name="doc" size={20} />
          <span>{t(lang, 'wallet_empty')}</span>
        </p>
      ) : (
        <>
          <button
            type="button"
            className="btn btn-sm btn-block"
            onClick={() => onSpeak(walletSummary(docs, known, lang))}
          >
            <Icon name="speaker" size={18} />
            {t(lang, 'wallet_speak')}
          </button>

          <div className="wallet-list">
            {docs.map((doc) => {
              const result = recheckWalletDoc(doc, known, lang);
              const label = docName(doc.docId, lang) || doc.docLabel;
              const isOpen = doc.id === openId;
              return (
                <div key={doc.id} className="wallet-card" data-status={result.status}>
                  <button
                    type="button"
                    className="wallet-row"
                    aria-expanded={isOpen}
                    onClick={() => {
                      setConfirmDelete(null);
                      setOpenId(isOpen ? null : doc.id);
                    }}
                  >
                    <img
                      className="wallet-thumb"
                      src={doc.thumb}
                      alt={t(lang, 'wallet_photo_alt', { doc: label })}
                    />
                    <span className="wallet-meta">
                      <span className="wallet-name">{label}</span>
                      <span className="wallet-date">{savedOn(doc.savedAt, lang)}</span>
                      <span className={`wallet-badge ${result.status}`}>
                        {t(lang, STATUS_LABEL[result.status])}
                      </span>
                    </span>
                    <Icon name={isOpen ? 'back' : 'arrowRight'} size={20} />
                  </button>

                  {isOpen && openResult ? (
                    <div className="wallet-detail">
                      <div
                        className={STATUS_STYLE[openResult.status]}
                        role="status"
                        aria-live="polite"
                      >
                        <Icon name={STATUS_ICON[openResult.status]} size={20} />
                        <span>{openResult.lines.join(' ')}</span>
                      </div>

                      <p className="tap-hint">
                        <Icon name="shield" size={18} />
                        {t(lang, 'wallet_not_genuine')}
                      </p>

                      <div className="wallet-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void recheck(doc)}
                        >
                          <Icon name="refresh" size={16} />
                          {t(lang, 'wallet_recheck')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            setConfirmClear(false);
                            setConfirmDelete(doc.id);
                          }}
                        >
                          <Icon name="close" size={16} />
                          {t(lang, 'wallet_delete')}
                        </button>
                      </div>

                      {confirmDelete === doc.id ? (
                        <div className="notice alert" role="alert">
                          <Icon name="alert" size={20} />
                          <span style={{ display: 'grid', gap: '0.5rem' }}>
                            <span>{t(lang, 'wallet_delete_confirm')}</span>
                            <span className="wallet-actions">
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => void remove(doc.id)}
                              >
                                {t(lang, 'wallet_delete_yes')}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setConfirmDelete(null)}
                              >
                                {t(lang, 'wallet_cancel')}
                              </button>
                            </span>
                          </span>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {confirmClear ? (
            <div className="notice alert" role="alert">
              <Icon name="alert" size={20} />
              <span style={{ display: 'grid', gap: '0.5rem' }}>
                <span>{t(lang, 'wallet_delete_confirm')}</span>
                <span className="wallet-actions">
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => void clear()}>
                    {t(lang, 'wallet_clear_yes')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setConfirmClear(false)}>
                    {t(lang, 'wallet_cancel')}
                  </button>
                </span>
              </span>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-ghost btn-block"
              onClick={() => setConfirmClear(true)}
            >
              <Icon name="close" size={16} />
              {t(lang, 'wallet_clear')}
            </button>
          )}
        </>
      )}

      <p className="tap-hint">
        <Icon name="alert" size={18} />
        {t(lang, 'wallet_need_office')}
      </p>

      <div className="wallet-actions">
        <button type="button" className="btn btn-sm" onClick={onScan}>
          <Icon name="camera" size={18} />
          {t(lang, 'wallet_scan')}
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
          <Icon name="back" size={18} />
          {t(lang, 'wallet_close')}
        </button>
      </div>
    </section>
  );
}
