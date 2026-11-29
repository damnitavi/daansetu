import { useState } from 'react';
import { t } from '../i18n';
import type { Lang } from '../i18n';

/**
 * Always-visible text input so users can type their answer instead of speaking.
 * Sits below the mic button on every voice screen.
 */
export function TextInput({ lang, onSend }: { lang: Lang; onSend: (text: string) => void }) {
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  return (
    <form
      className="text-input-box"
      onSubmit={(event) => {
        event.preventDefault();
        const text = value.trim();
        if (!text) return;
        onSend(text);
        setValue('');
      }}
    >
      <label htmlFor="text-input" className="text-input-label">
        {t(lang, 'ui_type_label')}
      </label>
      <div className={`text-input-row${focused ? ' focused' : ''}`}>
        <input
          id="text-input"
          className="text-input-field"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={t(lang, 'ui_type_placeholder')}
          autoComplete="off"
          dir="auto"
        />
        <button type="submit" className="btn btn-sm text-input-send" disabled={!value.trim()}>
          ➤
        </button>
      </div>
    </form>
  );
}
