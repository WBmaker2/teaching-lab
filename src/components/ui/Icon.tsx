import type { SVGProps } from 'react';

export type IconName =
  | 'pencil'
  | 'arrow-right'
  | 'arrow-left'
  | 'check'
  | 'close'
  | 'sparkle'
  | 'book'
  | 'users'
  | 'shield'
  | 'clock'
  | 'logout'
  | 'chevron-right'
  | 'lock'
  | 'message'
  | 'chart'
  | 'alert'
  | 'refresh'
  | 'home'
  | 'settings'
  | 'star'
  | 'send'
  | 'target'
  | 'note';

const paths: Record<IconName, React.ReactNode> = {
  pencil: (
    <>
      <path d="M4 20l3.2-.7L19 7.5a2.1 2.1 0 0 0-3-3L4.3 16.3 4 20Z" />
      <path d="M14.5 6.5l3 3" />
    </>
  ),
  'arrow-right': (
    <>
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </>
  ),
  'arrow-left': (
    <>
      <path d="M19 12H5" />
      <path d="M11 18l-6-6 6-6" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  close: (
    <>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.8" />
      <path d="M17.5 14.5a5.5 5.5 0 0 1 3 5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 2.5v6c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5v-6L12 3Z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H14" />
      <path d="M10 12h10" />
      <path d="M17 9l3 3-3 3" />
    </>
  ),
  'chevron-right': <path d="M9 5l7 7-7 7" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" />
    </>
  ),
  message: (
    <>
      <path d="M4 5.5h16v10H9l-5 4v-14Z" />
      <path d="M8 10h8" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 20v-6" />
      <path d="M12 20V7" />
      <path d="M17 20v-9" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3l9 17H3L12 3Z" />
      <path d="M12 9v5" />
      <path d="M12 17.5v.1" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 7v5h-5" />
      <path d="M4 17v-5h5" />
      <path d="M6.1 8.5A7 7 0 0 1 18.5 7L20 12" />
      <path d="M17.9 15.5A7 7 0 0 1 5.5 17L4 12" />
    </>
  ),
  home: (
    <>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 9.5V20h12V9.5" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" />
    </>
  ),
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />,
  send: (
    <>
      <path d="M4 11l16-7-7 16-2.5-6.5L4 11Z" />
      <path d="M10.5 13.5L20 4" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  note: (
    <>
      <path d="M5 4h14v16l-3-2-3 2-3-2-3 2V4Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
};

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
