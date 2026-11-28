import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'coral' | 'sun' | 'ghost' | 'outline' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface StickerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  pulse?: boolean;
  loading?: boolean;
  block?: boolean;
  icon?: IconName;
  iconAfter?: IconName;
  children: ReactNode;
}

export function StickerButton({
  variant = 'secondary',
  size = 'md',
  pulse = false,
  loading = false,
  block = false,
  icon,
  iconAfter,
  children,
  className = '',
  disabled,
  ...props
}: StickerButtonProps) {
  const classes = [
    'btn',
    variant !== 'secondary' ? `btn--${variant}` : '',
    size !== 'md' ? `btn--${size}` : '',
    pulse ? 'btn-pulse' : '',
    block ? 'btn--block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button className={classes} disabled={disabled || loading} {...props}>
      {loading ? <span className="typing" aria-hidden="true"><span /><span /><span /></span> : icon ? <Icon name={icon} width={18} height={18} /> : null}
      <span>{children}</span>
      {iconAfter && !loading ? <Icon name={iconAfter} width={18} height={18} /> : null}
    </button>
  );
}
