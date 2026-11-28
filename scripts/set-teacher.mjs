#!/usr/bin/env node
/**
 * 교사 허용 목록과 데모 학급을 연결한다.
 *
 * 운영:
 *   gcloud auth application-default login   # Firebase 프로젝트와 같은 계정으로
 *   npm run teacher -- teacher@school.kr
 *   npm run teacher:dev -- teacher@school.kr
 *   npm run teacher:prod -- teacher@school.kr
 *
 * 에뮬레이터:
 *   npm run teacher -- teacher@example.com --emu
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { firebaseCliCredential } from './firebase-token.mjs';

const projectArg = process.argv
  .find((arg) => arg.startsWith('--project='))
  ?.split('=')[1]
  ?.trim();
const projectId = projectArg ?? 'teaching-lab-wbmaker2';
const useEmulator = process.argv.includes('--emu');
const email = process.argv
  .slice(2)
  .find((arg) => !arg.startsWith('--'))
  ?.trim()
  .toLowerCase();

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('사용법: npm run teacher -- teacher@school.kr [--emu]');
  process.exit(1);
}

if (useEmulator) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
}

initializeApp({
  projectId,
  credential: useEmulator ? undefined : firebaseCliCredential(),
});

const db = getFirestore();

await db.doc(`teacherAllowlist/${email}`).set(
  {
    active: true,
    note: 'set-teacher script',
    updatedAt: FieldValue.serverTimestamp(),
  },
  { merge: true },
);

const classroomRef = db.doc('classrooms/demo-classroom');
const classroomSnap = await classroomRef.get();
if (classroomSnap.exists) {
  await classroomRef.set(
    {
      teacherEmail: email,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  console.log(`데모 학급의 담당 교사를 ${email} 로 연결했습니다.`);
} else {
  console.log('데모 학급이 없어 허용 목록만 추가했습니다. 먼저 seed 를 실행해 주세요.');
}

console.log(`교사 허용 목록에 ${email} 을(를) 추가했습니다.`);
process.exit(0);
