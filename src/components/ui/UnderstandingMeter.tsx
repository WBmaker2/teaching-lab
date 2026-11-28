import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { scoreBand } from '../../lib/profile';

export function UnderstandingMeter({
  before,
  after,
  showNumbers = false,
}: {
  before: number;
  after: number;
  showNumbers?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const band = scoreBand(after);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setWidth(Math.max(0, Math.min(100, after))));
    return () => window.cancelAnimationFrame(id);
  }, [after]);

  return (
    <div className="meter-block">
      <div className="meter-block__head">
        <span className="meter-block__label">하니의 이해도</span>
        <span className="row" style={{ gap: 8 }}>
          {showNumbers && <span className="meter-block__value">{after}</span>}
          <span className="meter-stars" aria-hidden="true">
            {[1, 2, 3].map((star) => (
              <Icon
                key={star}
                name="star"
                width={18}
                height={18}
                fill={star <= band.stars ? 'currentColor' : 'none'}
                opacity={star <= band.stars ? 1 : 0.3}
              />
            ))}
          </span>
          <span className="small muted">{band.label}</span>
        </span>
      </div>
      <div
        className="meter"
        role="img"
        aria-label={`하니의 이해도가 수업 전보다 올랐어요. 지금은 ${band.stars}단계, ${band.label}.`}
      >
        <div className="meter__fill" style={{ width: `${width}%` }} />
        <span
          className="meter__before"
          style={{ left: `calc(${Math.max(0, Math.min(100, before))}% - 2px)` }}
        />
      </div>
      <div className="meter__scale">
        <span>수업 전</span>
        <span>{showNumbers ? `${before} → ${after}` : '설명하고 나서'}</span>
        <span>이해</span>
      </div>
    </div>
  );
}
