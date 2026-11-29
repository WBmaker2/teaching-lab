import { db } from './firebase';
import { appError } from './errors';

export type Role = 'student' | 'teacher' | 'admin';

export interface UserProfile {
  uid: string;
  role: Role;
  classroomId: string | null;
  classroomName?: string | null;
  label: string;
  email?: string;
  displayName?: string;
  preview?: boolean;
  /** 관리자가 이용을 중지하면 false. 없으면 true로 본다. */
  active?: boolean;
}

export async function loadProfile(uid: string): Promise<UserProfile | null> {
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  const role = data.role as Role | undefined;
  if (!role) return null;
  return {
    uid,
    role,
    classroomId: typeof data.classroomId === 'string' ? data.classroomId : null,
    classroomName: typeof data.classroomName === 'string' ? data.classroomName : null,
    label: typeof data.label === 'string' ? data.label : '',
    email: typeof data.email === 'string' ? data.email : undefined,
    displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
    preview: data.preview === true,
    active: data.active !== false,
  };
}

/** ADMIN_EMAILS 환경 변수에 등록된 마스터 이메일인지 확인한다. */
export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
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

export async function requireTeacher(uid: string | undefined): Promise<UserProfile> {
  const profile = await requireProfile(uid);
  if (profile.role === 'admin') {
    if (!isAdminEmail(profile.email)) {
      throw appError('FORBIDDEN', '관리자 권한을 확인할 수 없어요.');
    }
    return profile;
  }
  if (profile.role !== 'teacher') {
    throw appError('FORBIDDEN', '선생님 계정으로만 이용할 수 있어요.');
  }
  if (profile.active === false) {
    throw appError('NOT_ALLOWLISTED', '선생님 이용이 중지되었어요. 관리자에게 문의해 주세요.');
  }
  if (profile.email) {
    const allow = await db.doc(`teacherAllowlist/${profile.email.trim().toLowerCase()}`).get();
    if (!allow.exists || allow.data()?.active !== true) {
      throw appError('NOT_ALLOWLISTED', '선생님 이용이 중지되었어요. 관리자에게 문의해 주세요.');
    }
  }
  return profile;
}

export async function requireAdmin(uid: string | undefined): Promise<UserProfile> {
  const profile = await requireProfile(uid);
  if (profile.role !== 'admin' || !isAdminEmail(profile.email)) {
    throw appError('FORBIDDEN', '마스터 계정만 사용할 수 있어요.');
  }
  return profile;
}
