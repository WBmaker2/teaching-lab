export interface AppProfile {
  uid: string;
  role: 'student' | 'teacher' | 'admin';
  classroomId: string | null;
  classroomName?: string | null;
  label: string;
  email?: string;
  displayName?: string;
  preview?: boolean;
  /** 관리자가 이용을 중지하면 false. 없으면 true로 본다. */
  active?: boolean;
}

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

export function profileFromData(uid: string, data: Record<string, unknown>): AppProfile {
  return {
    uid,
    role: data.role === 'teacher' || data.role === 'admin' ? data.role : 'student',
    classroomId: typeof data.classroomId === 'string' ? data.classroomId : null,
    classroomName: typeof data.classroomName === 'string' ? data.classroomName : null,
    label: typeof data.label === 'string' ? data.label : typeof data.displayName === 'string' ? data.displayName : '친구',
    email: typeof data.email === 'string' ? data.email : undefined,
    displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
    preview: data.preview === true,
    active: data.active !== false,
  };
}

export function dateLabel(value: unknown): string {
  const date = toDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'object' && value !== null) {
    if ('toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate();
    }
    if ('seconds' in value && typeof (value as { seconds?: unknown }).seconds === 'number') {
      return new Date((value as { seconds: number }).seconds * 1000);
    }
  }
  return null;
}

export function sessionStatusLabel(status: string): string {
  switch (status) {
    case 'teaching':
      return '설명하는 중';
    case 'report':
      return '결과 확인';
    case 'quiz':
      return '쪽지시험';
    case 'reteach':
      return '다시 설명';
    default:
      return '시작 전';
  }
}

export function moodLabel(mood?: string): string {
  switch (mood) {
    case 'confused':
      return '하니가 헷갈려해요';
    case 'thinking':
      return '하니가 생각 중이에요';
    case 'aha':
      return '하니가 알아챘어요';
    case 'stuck':
      return '하니가 막혔어요';
    default:
      return '하니가 궁금해해요';
  }
}

export function moveLabel(move?: string): string {
  switch (move) {
    case 'clarify':
      return '되묻기';
    case 'example':
      return '예시 묻기';
    case 'counterexample':
      return '반례 묻기';
    case 'reflect':
      return '확인하기';
    default:
      return '이유 묻기';
  }
}

export function scoreBand(score: number): { label: string; stars: number } {
  if (score >= 70) return { label: '많이 이해했어요', stars: 3 };
  if (score >= 40) return { label: '조금 알 것 같아요', stars: 2 };
  return { label: '아직 헷갈려요', stars: 1 };
}
