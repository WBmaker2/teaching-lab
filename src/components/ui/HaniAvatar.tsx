import type { HaniMood } from '../../../shared/contracts/teaching';

const LABELS: Record<HaniMood, string> = {
  curious: '하니가 궁금해하는 표정',
  confused: '하니가 헷갈려하는 표정',
  thinking: '하니가 생각하는 표정',
  aha: '하니가 알아챈 표정',
  stuck: '하니가 막힌 표정',
};

interface HaniAvatarProps {
  mood?: HaniMood;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  float?: boolean;
  decorative?: boolean;
}

export function HaniAvatar({ mood = 'curious', size = 'sm', float = false, decorative = false }: HaniAvatarProps) {
  const className = [
    'hani-avatar',
    size !== 'sm' ? `hani-avatar--${size}` : '',
    float ? 'hani-avatar--float' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const eyes =
    mood === 'aha' ? (
      <>
        <path d="M36.5 53q3.8-5 7.6 0" />
        <path d="M56 53q3.8-5 7.6 0" />
      </>
    ) : mood === 'stuck' ? (
      <>
        <path d="M37 53h7" />
        <path d="M56 53h7" />
      </>
    ) : mood === 'thinking' ? (
      <>
        <circle cx="40" cy="50.5" r="3.1" fill="#20261F" stroke="none" />
        <circle cx="60" cy="50.5" r="3.1" fill="#20261F" stroke="none" />
        <path d="M62 45.5q3-1.6 6 .4" />
      </>
    ) : mood === 'confused' ? (
      <>
        <circle cx="40" cy="53" r="3.1" fill="#20261F" stroke="none" />
        <circle cx="60" cy="53" r="3.1" fill="#20261F" stroke="none" />
        <path d="M56 45.5q4-2 7 .8" />
      </>
    ) : (
      <>
        <circle cx="40" cy="52.5" r="3.4" fill="#20261F" stroke="none" />
        <circle cx="60" cy="52.5" r="3.4" fill="#20261F" stroke="none" />
        <circle cx="41.2" cy="51.2" r="1.1" fill="#FFFFFF" stroke="none" />
        <circle cx="61.2" cy="51.2" r="1.1" fill="#FFFFFF" stroke="none" />
      </>
    );

  const mouth =
    mood === 'aha' ? (
      <path d="M43 61.5q7 7 14 0" fill="#FFFFFF" />
    ) : mood === 'confused' ? (
      <path d="M43 64q3.5-3 7 0t7 0" />
    ) : mood === 'stuck' ? (
      <path d="M43 64h14" />
    ) : mood === 'thinking' ? (
      <path d="M44 63.5q6 2.5 12 0" />
    ) : (
      <path d="M44 61.5q6 4.5 12 0" />
    );

  return (
    <span className={className}>
      <svg
        viewBox="0 0 100 100"
        role={decorative ? undefined : 'img'}
        aria-hidden={decorative ? true : undefined}
        aria-label={decorative ? undefined : LABELS[mood]}
      >
        {!decorative && <title>{LABELS[mood]}</title>}
        {/* 연필 */}
        <g transform="rotate(38 76 78)">
          <rect x="72" y="63" width="7" height="22" rx="2" fill="#F4C84A" stroke="#20261F" strokeWidth="2.2" />
          <path d="M72 85h7l-3.5 6Z" fill="#FBF7EC" stroke="#20261F" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M74.5 89.5l.5 1.5 1-.5" fill="#20261F" stroke="none" />
          <path d="M72 63h7" stroke="#C43D3D" strokeWidth="3" />
        </g>
        {/* 얼굴 */}
        <ellipse cx="50" cy="56" rx="32" ry="30" fill="#F4C84A" stroke="#20261F" strokeWidth="2.6" />
        {/* 귀 */}
        <circle cx="18.5" cy="58" r="4.2" fill="#F4C84A" stroke="#20261F" strokeWidth="2.2" />
        <circle cx="81.5" cy="58" r="4.2" fill="#F4C84A" stroke="#20261F" strokeWidth="2.2" />
        {/* 모자 */}
        <path d="M20 45C23 27 35 19 50 19s27 8 30 26c-8-4-18-6-30-6s-22 2-30 6Z" fill="#167D6D" stroke="#20261F" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M19 45c8-5 18-7 31-7s23 2 31 7" fill="none" stroke="#20261F" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M57 21c1.5-4 5-6 8-6" fill="none" stroke="#F0715F" strokeWidth="3.2" strokeLinecap="round" />
        {/* 볼 */}
        <ellipse cx="32" cy="62" rx="5.2" ry="3.2" fill="#F0715F" opacity="0.36" />
        <ellipse cx="68" cy="62" rx="5.2" ry="3.2" fill="#F0715F" opacity="0.36" />
        <g stroke="#20261F" strokeWidth="2.4" strokeLinecap="round" fill="none">
          {eyes}
          {mouth}
        </g>
        {mood === 'stuck' && (
          <path d="M72 44c0 2.5-1.7 4.5-3.8 4.5S64.4 46.5 64.4 44" fill="#8B7BD8" stroke="#20261F" strokeWidth="1.8" />
        )}
        {mood === 'aha' && (
          <g stroke="#F0715F" strokeWidth="2.6" strokeLinecap="round">
            <path d="M82 30l2-4M87 35l4-1M79 24l-1-4" />
          </g>
        )}
      </svg>
    </span>
  );
}
