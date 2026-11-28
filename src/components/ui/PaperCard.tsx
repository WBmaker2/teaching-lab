import type { HTMLAttributes, ReactNode } from 'react';

export function PaperCard({
  children,
  className = '',
  tint,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  tint?: 'plain' | 'teal' | 'sun' | 'coral';
} & HTMLAttributes<HTMLDivElement>) {
  const tintClass = tint && tint !== 'plain' ? `paper-card--${tint}` : '';
  return (
    <div className={['paper-card', tintClass, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'muted',
  noDot = false,
}: {
  children: ReactNode;
  tone?: 'teal' | 'sun' | 'coral' | 'muted';
  noDot?: boolean;
}) {
  return <span className={`badge badge--${tone}${noDot ? ' badge--no-dot' : ''}`}>{children}</span>;
}

export function ConceptChip({
  label,
  state = 'idle',
}: {
  label: string;
  state?: 'idle' | 'mentioned' | 'strong';
}) {
  const className = state === 'strong' ? 'chip chip--strong' : state === 'mentioned' ? 'chip chip--on' : 'chip';
  const stateLabel = state === 'strong' ? '예시와 함께 언급함' : state === 'mentioned' ? '언급함' : '아직 언급 전';
  return (
    <span className={className} title={stateLabel}>
      <span className="chip__dot" aria-hidden="true" />
      {label}
      <span className="sr-only"> — {stateLabel}</span>
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state__icon">{icon}</div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && <div style={{ marginTop: 18 }}>{action}</div>}
    </div>
  );
}
