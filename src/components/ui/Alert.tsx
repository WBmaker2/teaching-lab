import type { ReactNode } from 'react';

export function Alert({
  children,
  variant = 'error',
  requestId,
}: {
  children: ReactNode;
  variant?: 'error' | 'info' | 'sun';
  requestId?: string;
}) {
  return (
    <div className={`alert${variant !== 'error' ? ` alert--${variant}` : ''}`} role="alert">
      <span className="alert__icon" aria-hidden="true">
        {variant === 'error' ? '!' : 'i'}
      </span>
      <div>
        <div>{children}</div>
        {requestId && <p className="request-id">문의할 때 이 번호를 알려 주세요: {requestId}</p>}
      </div>
    </div>
  );
}
