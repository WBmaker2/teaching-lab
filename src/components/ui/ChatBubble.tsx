import { HaniAvatar } from './HaniAvatar';
import { Icon } from './Icon';
import { moodLabel, moveLabel } from '../../lib/profile';
import type { HaniMood, HaniMove, TurnRole } from '../../../shared/contracts/teaching';

export function ChatBubble({
  role,
  text,
  mood,
  move,
  name,
  showAvatar = true,
}: {
  role: TurnRole;
  text: string;
  mood?: HaniMood;
  move?: HaniMove;
  name?: string;
  showAvatar?: boolean;
}) {
  if (role === 'system') {
    return (
      <div className="bubble-row">
        <div className="bubble bubble--system" style={{ maxWidth: '100%' }}>
          {text}
        </div>
      </div>
    );
  }

  const isHani = role === 'hani';
  return (
    <div className={`bubble-row${isHani ? '' : ' bubble-row--student'}`}>
      {isHani && showAvatar && <HaniAvatar mood={mood ?? 'curious'} decorative />}
      <div className="bubble-row__meta">
        {isHani && (
          <span className="bubble-row__name">
            {name ?? '하니'}
            <span className="sr-only">, {moodLabel(mood)}</span>
          </span>
        )}
        <div className={`bubble ${isHani ? 'bubble--hani' : 'bubble--student'}`}>
          {text}
          {isHani && move && <span className="bubble__move">{moveLabel(move)}</span>}
        </div>
        {!isHani && <span className="bubble__time">{name ?? '나'}</span>}
      </div>
    </div>
  );
}

export function TypingDots({ label = '하니가 생각 중이에요' }: { label?: string }) {
  return (
    <div className="bubble-row" aria-live="polite">
      <HaniAvatar mood="thinking" decorative />
      <div className="bubble-row__meta">
        <span className="bubble-row__name">하니</span>
        <div className="bubble bubble--hani">
          <span className="typing-label">
            <span className="typing" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}

export function InlineNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 6, fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
      <Icon name="lock" width={14} height={14} />
      <span>{children}</span>
    </div>
  );
}
