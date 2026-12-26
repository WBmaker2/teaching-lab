import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { geminiModel } from '../ai/gemini';
import {
  normalizeGeminiApiKey,
  storeGeminiApiKey,
  validateGeminiApiKey,
} from '../teacher/aiKey';
import type {
  TeacherKeySignInRequest,
  TeacherSignInResponse,
} from '../../../shared/contracts/classroom';

const inputSchema = z.object({
  apiKey: z.string().trim().min(20, 'Gemini API 키를 다시 확인해 주세요.').max(300),
});

/**
 * Google 로그인 없이 Gemini API 키로 선생님 화면을 시작한다.
 * - 익명 인증 uid에 선생님 프로필이 없으면 만든다.
 * - 키는 검증 후 암호화해 저장한다.
 * - 기존 교사·관리자 프로필이 있으면 역할과 학급 연결을 유지한다.
 */
export const teacherKeySignIn = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<TeacherSignInResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      if (!uid) {
        throw appError('UNAUTHENTICATED', '연결을 준비하지 못했어요. 새로고침 후 다시 시도해 주세요.', requestId);
      }
      const input = parseInput(inputSchema, request.data) as TeacherKeySignInRequest;
      const apiKey = normalizeGeminiApiKey(input.apiKey, requestId);

      const userRef = db.doc(`users/${uid}`);
      const existingSnap = await userRef.get();
      const existing = existingSnap.exists ? existingSnap.data() ?? {} : null;
      if (existing?.role === 'student') {
        throw appError('FORBIDDEN', '학생 계정으로는 선생님 화면을 열 수 없어요.', requestId);
      }

      await validateGeminiApiKey(apiKey, requestId);
      await storeGeminiApiKey(uid, apiKey, requestId);

      const displayName =
        typeof existing?.displayName === 'string' && existing.displayName ? existing.displayName : '선생님';
      const role = 'teacher' as const;
      const classroomId = typeof existing?.classroomId === 'string' ? existing.classroomId : null;
      const classroomName = typeof existing?.classroomName === 'string' ? existing.classroomName : null;
      const email = typeof existing?.email === 'string' ? existing.email : '';

      await userRef.set(
        {
          role,
          displayName,
          label: typeof existing?.label === 'string' && existing.label ? existing.label : displayName,
          classroomId,
          classroomName,
          ...(email ? { email } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      logEvent({
        fn: 'teacherKeySignIn',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { role, hasClassroom: Boolean(classroomId), model: geminiModel() },
      });

      return {
        profile: {
          uid,
          email,
          displayName,
          role,
          classroomId,
          classroomName,
        },
      };
    } catch (error) {
      failCallable(error, { fn: 'teacherKeySignIn', requestId, uid, startedAt });
    }
  },
);
