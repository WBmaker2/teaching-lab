import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { isAdminEmail, requireAdmin } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  AdminAddTeacherRequest,
  AdminAddTeacherResponse,
  AdminListTeachersResponse,
  AdminRemoveTeacherRequest,
  AdminRemoveTeacherResponse,
  AdminSetTeacherActiveRequest,
  AdminSetTeacherActiveResponse,
  AdminTeacherEntry,
} from '../../../shared/contracts/admin';

const emailSchema = z.string().trim().toLowerCase().email().max(120);
const addSchema = z.object({ email: emailSchema });
const activeSchema = z.object({ email: emailSchema, active: z.boolean() });
const removeSchema = z.object({ email: emailSchema });

function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof (value as { seconds?: unknown }).seconds === 'number') {
    return new Date((value as { seconds: number }).seconds * 1000).toISOString();
  }
  return null;
}

async function setMatchingUserActive(email: string, active: boolean): Promise<void> {
  const users = await db.collection('users').where('email', '==', email).get();
  if (users.empty) return;
  const batch = db.batch();
  for (const user of users.docs) {
    batch.set(user.ref, { active, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  await batch.commit();
}

function assertNotProtectedTarget(email: string, callerEmail: string | undefined): void {
  if (callerEmail && email === callerEmail.trim().toLowerCase()) {
    throw appError('INVALID_INPUT', '마스터 본인 계정은 삭제하거나 중지할 수 없어요.');
  }
  if (isAdminEmail(email)) {
    throw appError('INVALID_INPUT', '관리자 계정은 이 화면에서 삭제하거나 중지할 수 없어요.');
  }
}

export const adminListTeachers = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<AdminListTeachersResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireAdmin(uid);
      const callerEmail = profile.email ? normalizeEmail(profile.email) : '';

      const [allowSnap, usersSnap] = await Promise.all([
        db.collection('teacherAllowlist').limit(500).get(),
        db.collection('users').where('role', 'in', ['teacher', 'admin']).limit(500).get(),
      ]);

      const userByEmail = new Map<string, QueryDocumentSnapshot>();
      for (const user of usersSnap.docs) {
        const email = typeof user.data().email === 'string' ? normalizeEmail(user.data().email) : '';
        if (email) userByEmail.set(email, user);
      }

      const entries: AdminTeacherEntry[] = allowSnap.docs.map((allow) => {
        const email = normalizeEmail(allow.id);
        const allowData = allow.data();
        const user = userByEmail.get(email);
        const userData = user?.data() ?? {};
        return {
          email,
          active: allowData.active === true,
          role: isAdminEmail(email) ? 'admin' : userData.role === 'teacher' ? 'teacher' : 'none',
          isSelf: email === callerEmail,
          ...(typeof userData.displayName === 'string' ? { displayName: userData.displayName } : {}),
          ...(typeof userData.classroomName === 'string' ? { classroomName: userData.classroomName } : {}),
          ...(typeof allowData.note === 'string' ? { note: allowData.note } : {}),
          updatedAt: toIso(allowData.updatedAt ?? userData.updatedAt),
        };
      });

      if (callerEmail && !entries.some((entry) => entry.email === callerEmail)) {
        entries.push({
          email: callerEmail,
          active: true,
          role: 'admin',
          isSelf: true,
          ...(profile.displayName ? { displayName: profile.displayName } : {}),
          ...(profile.classroomName ? { classroomName: profile.classroomName } : {}),
          updatedAt: null,
        });
      }

      entries.sort((a, b) => {
        if (a.role === 'admin' && b.role !== 'admin') return -1;
        if (a.role !== 'admin' && b.role === 'admin') return 1;
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.email.localeCompare(b.email);
      });

      logEvent({
        fn: 'adminListTeachers',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { count: entries.length },
      });
      return { entries };
    } catch (error) {
      failCallable(error, { fn: 'adminListTeachers', requestId, uid, startedAt });
    }
  },
);

export const adminAddTeacher = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<AdminAddTeacherResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireAdmin(uid);
      const input = parseInput(addSchema, request.data) as AdminAddTeacherRequest;
      const email = normalizeEmail(input.email);
      const ref = db.doc(`teacherAllowlist/${email}`);
      const snap = await ref.get();

      if (snap.exists && snap.data()?.active === true) {
        return { email, created: false };
      }

      await ref.set(
        {
          active: true,
          note: typeof snap.data()?.note === 'string' ? snap.data()?.note : '관리자 페이지에서 추가',
          addedBy: profile.email ?? '',
          ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await setMatchingUserActive(email, true);

      logEvent({
        fn: 'adminAddTeacher',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { created: !snap.exists },
      });
      return { email, created: !snap.exists };
    } catch (error) {
      failCallable(error, { fn: 'adminAddTeacher', requestId, uid, startedAt });
    }
  },
);

export const adminSetTeacherActive = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<AdminSetTeacherActiveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireAdmin(uid);
      const input = parseInput(activeSchema, request.data) as AdminSetTeacherActiveRequest;
      const email = normalizeEmail(input.email);
      assertNotProtectedTarget(email, profile.email);

      const ref = db.doc(`teacherAllowlist/${email}`);
      const snap = await ref.get();
      if (!snap.exists) {
        throw appError('INVALID_INPUT', '먼저 선생님으로 등록해 주세요.', requestId);
      }
      await ref.set({ active: input.active, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      await setMatchingUserActive(email, input.active);

      logEvent({
        fn: 'adminSetTeacherActive',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { active: input.active },
      });
      return { email, active: input.active };
    } catch (error) {
      failCallable(error, { fn: 'adminSetTeacherActive', requestId, uid, startedAt });
    }
  },
);

export const adminRemoveTeacher = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<AdminRemoveTeacherResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireAdmin(uid);
      const input = parseInput(removeSchema, request.data) as AdminRemoveTeacherRequest;
      const email = normalizeEmail(input.email);
      assertNotProtectedTarget(email, profile.email);

      const ref = db.doc(`teacherAllowlist/${email}`);
      const snap = await ref.get();
      if (snap.exists) await ref.delete();
      await setMatchingUserActive(email, false);

      logEvent({
        fn: 'adminRemoveTeacher',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { removed: snap.exists },
      });
      return { email, removed: snap.exists };
    } catch (error) {
      failCallable(error, { fn: 'adminRemoveTeacher', requestId, uid, startedAt });
    }
  },
);
