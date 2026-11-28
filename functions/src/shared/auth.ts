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

export async function requireTeacher(uid: string | undefined): Promise<UserProfile> {
  const profile = await requireProfile(uid);
  if (profile.role !== 'teacher' && profile.role !== 'admin') {
    throw appError('FORBIDDEN', '선생님 계정으로만 이용할 수 있어요.');
  }
  return profile;
}
