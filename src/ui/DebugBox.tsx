import { useState } from 'react';
import { t } from '../i18n';
import type { Lang } from '../i18n';

/**
 * Dev-only text input: feeds a typed sentence into exactly the same pipeline as
 * a speech result. Used for repeatable tests and as a live-demo backup.
 */
export function DebugBox({ lang, onSend }: { lang: Lang; onSend: (text: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <form
      className="debug"
      onSubmit={(event) => {
        event.preventDefault();
        const text = value.trim();
        if (!text) return;
        onSend(text);
        setValue('');
      }}
    >
      <label htmlFor="debug-input" style={{ fontSize: 16, fontWeight: 600 }}>
        {t(lang, 'ui_debug_label')}
      </label>
      <input
        id="debug-input"
        className="input"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoComplete="off"
        dir="auto"
      />
      <button type="submit" className="btn btn-sm">
        {t(lang, 'ui_debug_send')}
      </button>
    </form>
  );
}
