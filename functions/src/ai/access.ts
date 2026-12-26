import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { appError } from '../shared/errors';
import { isEmulator, isEnvMock } from './gemini';
import { loadUserApiKey } from './keyStore';

export type AiAccess =
  | { mock: true; apiKey: null; ownerUid: string }
  | { mock: false; apiKey: string; ownerUid: string };

const TEACHER_KEY_MISSING = 'Gemini API 키가 연결되지 않았어요. 설정에서 선생님의 Gemini API 키를 연결해 주세요.';
const STUDENT_KEY_MISSING = '선생님이 아직 Gemini API 키를 연결하지 않았어요. 선생님께 알려 주세요.';

/**
 * 선생님(또는 관리자)의 AI 접근 방식을 정한다.
 * - AI_MOCK=1: 목 AI
 * - 저장된 키 있음: 실제 Gemini 호출
 * - 에뮬레이터에서 키 없음: 목 AI
 * - 운영에서 키 없음: AI_KEY_REQUIRED
 */
export async function findTeacherAiAccess(ownerUid: string): Promise<AiAccess | null> {
  if (isEnvMock()) return { mock: true, apiKey: null, ownerUid };
  // 로컬 에뮬레이터는 기본적으로 목 AI. 실제 Gemini를 시험하려면 AI_LIVE_IN_EMULATOR=1.
  if (isEmulator() && process.env.AI_LIVE_IN_EMULATOR !== '1') return { mock: true, apiKey: null, ownerUid };
  const apiKey = await loadUserApiKey(ownerUid);
  if (apiKey) return { mock: false, apiKey, ownerUid };
  if (isEmulator()) return { mock: true, apiKey: null, ownerUid };
  return null;
}

export async function getTeacherAiAccess(ownerUid: string, missingMessage?: string): Promise<AiAccess> {
  const access = await findTeacherAiAccess(ownerUid);
  if (!access) throw appError('AI_KEY_REQUIRED', missingMessage ?? TEACHER_KEY_MISSING);
  return access;
}

/**
 * 학급의 AI 키 소유자(담당 선생님)를 찾는다.
 * 새 학급은 teacherId 가 실제 uid 이고, 시드 데모 학급처럼 teacherId 가 가짜면 teacherEmail 로 찾는다.
 */
export async function resolveClassroomTeacherUid(classroomId: string): Promise<string> {
  const snap = await db.doc(`classrooms/${classroomId}`).get();
  if (!snap.exists) throw appError('INVALID_INPUT', '학급 정보를 찾을 수 없어요.');
  const data = snap.data() ?? {};

  const candidate =
    typeof data.teacherId === 'string' && data.teacherId
      ? data.teacherId
      : typeof data.teacherUid === 'string'
        ? data.teacherUid
        : '';
  if (candidate) {
    const userSnap = await db.doc(`users/${candidate}`).get();
    const role = userSnap.data()?.role;
    if (userSnap.exists && (role === 'teacher' || role === 'admin')) return candidate;
  }

  const email = typeof data.teacherEmail === 'string' ? data.teacherEmail.trim().toLowerCase() : '';
  if (email) {
    const users = await db.collection('users').where('email', '==', email).limit(5).get();
    const match = users.docs.find((doc) => {
      const role = doc.data().role;
      return role === 'teacher' || role === 'admin';
    });
    if (match) {
      await snap.ref
        .set({ teacherId: match.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true })
        .catch(() => undefined);
      return match.id;
    }
  }

  throw appError('AI_KEY_REQUIRED', STUDENT_KEY_MISSING);
}

export async function getClassroomAiAccess(classroomId: string): Promise<AiAccess> {
  if (isEnvMock()) return { mock: true, apiKey: null, ownerUid: '' };
  let ownerUid: string;
  try {
    ownerUid = await resolveClassroomTeacherUid(classroomId);
  } catch (error) {
    if (isEmulator()) return { mock: true, apiKey: null, ownerUid: '' };
    throw error;
  }
  return getTeacherAiAccess(ownerUid, STUDENT_KEY_MISSING);
}
