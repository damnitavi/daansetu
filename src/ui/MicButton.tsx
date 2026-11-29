import type { TurnStage } from '../voice/turn';
import { Icon } from './Icons';

export interface MicLabels {
  listen: string;
  listening: string;
  thinking: string;
  speaking: string;
  blocked: string;
}

export function MicButton({
  stage,
  blocked,
  voiceDown,
  labels,
  onTap,
}: {
  stage: TurnStage;
  blocked: boolean;
  voiceDown: boolean;
  labels: MicLabels;
  onTap: () => void;
}) {
  const state = blocked ? 'blocked' : voiceDown ? 'blocked' : stage;
  const label =
    state === 'blocked'
      ? labels.blocked
      : state === 'listening'
        ? labels.listening
        : state === 'speaking'
          ? labels.speaking
          : state === 'thinking'
            ? labels.thinking
            : labels.listen;

  return (
    <div className="mic-wrap">
      <button
        type="button"
        className="mic"
        data-state={state}
        onClick={onTap}
        disabled={state === 'thinking' || state === 'blocked'}
        aria-label={label}
        aria-describedby="mic-label"
      >
        <span className="mic-ring" aria-hidden="true" />
        <span className="mic-ring delay" aria-hidden="true" />
        {state === 'listening' ? (
          <span className="wave" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
        ) : state === 'thinking' ? (
          <span className="spinner" aria-hidden="true" />
        ) : state === 'speaking' ? (
          <Icon name="speaker" size={46} strokeWidth={1.6} />
        ) : state === 'blocked' ? (
          <span style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
            <Icon name="mic" size={46} strokeWidth={1.6} />
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                width: 56,
                height: 3,
                background: 'currentColor',
                transform: 'rotate(-45deg)',
                borderRadius: 2,
              }}
            />
          </span>
        ) : (
          <Icon name="mic" size={48} strokeWidth={1.6} />
        )}
      </button>
      <p className="mic-label" id="mic-label" aria-live="polite">
        {label}
      </p>
    </div>
  );
}
