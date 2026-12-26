import { db } from './firebase';
import { appError } from './errors';

export type Role = 'student' | 'teacher';

export interface UserProfile {
  uid: string;
  role: Role;
  classroomId: string | null;
  classroomName?: string | null;
  label: string;
  email?: string;
  displayName?: string;
  preview?: boolean;
}

export async function loadProfile(uid: string): Promise<UserProfile | null> {
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  const rawRole = data.role as string | undefined;
  if (rawRole !== 'student' && rawRole !== 'teacher' && rawRole !== 'admin') return null;
  return {
    uid,
    // 예전 관리자 프로필도 이제는 일반 선생님과 똑같이 취급한다.
    role: rawRole === 'student' ? 'student' : 'teacher',
    classroomId: typeof data.classroomId === 'string' ? data.classroomId : null,
    classroomName: typeof data.classroomName === 'string' ? data.classroomName : null,
    label: typeof data.label === 'string' ? data.label : '',
    email: typeof data.email === 'string' ? data.email : undefined,
    displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
    preview: data.preview === true,
  };
}

export async function requireProfile(uid: string | undefined): Promise<UserProfile> {
  if (!uid) throw appError('UNAUTHENTICATED');
  const profile = await loadProfile(uid);
  if (!profile) throw appError('FORBIDDEN', '학급에 먼저 입장해 주세요.');
  return profile;
}

export async function requireStudent(uid: string | undefined): Promise<UserProfile & { classroomId: string }> {
  const profile = await requireProfile(uid);
  if (profile.role !== 'student' || !profile.classroomId) {
    throw appError('FORBIDDEN', '학생 계정으로만 이용할 수 있어요.');
  }
  return profile as UserProfile & { classroomId: string };
}

/** 선생님은 제미나이 API key를 입력해 바로 시작한다. 별도 허용 목록이나 승인 절차가 없다. */
export async function requireTeacher(uid: string | undefined): Promise<UserProfile> {
  const profile = await requireProfile(uid);
  if (profile.role !== 'teacher') {
    throw appError('FORBIDDEN', '선생님 계정으로만 이용할 수 있어요.');
  }
  return profile;
}
