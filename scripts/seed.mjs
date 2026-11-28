#!/usr/bin/env node
/**
 * Phase 0 시드 스크립트.
 * 기본값은 에뮬레이터(127.0.0.1:8080)이고, --prod 를 주면 실제 프로젝트에 씁니다.
 *
 * 사용:
 *   npm run seed
 *   npm run seed -- --teacher=teacher@school.kr
 *   npm run seed:dev -- --teacher=teacher@school.kr
 *   npm run seed:prod -- --teacher=teacher@school.kr
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { firebaseCliCredential } from './firebase-token.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const projectArg = process.argv
  .find((arg) => arg.startsWith('--project='))
  ?.split('=')[1]
  ?.trim();
const isProd = Boolean(projectArg) || process.argv.includes('--prod');
const projectId = projectArg ?? 'teaching-lab-wbmaker2';
const teacherArg = process.argv.find((arg) => arg.startsWith('--teacher='))?.split('=')[1]?.trim().toLowerCase();

if (!isProd) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
}

initializeApp({
  projectId,
  credential: isProd ? firebaseCliCredential() : undefined,
});
const db = getFirestore();

const scenario = JSON.parse(readFileSync(resolve(root, 'shared/scenarios/fraction-size.json'), 'utf8'));
const { id: _scenarioId, ...scenarioData } = scenario;

const classroomRef = db.doc('classrooms/demo-classroom');
const classroomSnap = await classroomRef.get();
const memberCount = classroomSnap.exists ? Number(classroomSnap.data()?.memberCount ?? 0) : 0;

const classroom = {
  name: '4학년 1반 (데모)',
  code: 'DEMO01',
  grade: 4,
  subject: '수학',
  status: 'active',
  memberLimit: 40,
  memberCount,
  teacherId: 'demo-teacher',
  teacherEmail: teacherArg ?? classroomSnap.data()?.teacherEmail ?? '',
  createdAt: classroomSnap.exists ? classroomSnap.data()?.createdAt : FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
};

await classroomRef.set(classroom, { merge: true });
await db.doc('teachingScenarios/fraction-size').set(
  {
    ...scenarioData,
    classroomId: 'demo-classroom',
    teacherId: 'demo-teacher',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  },
  { merge: true },
);

if (teacherArg) {
  await db.doc(`teacherAllowlist/${teacherArg}`).set(
    {
      active: true,
      note: 'Phase 0 seed',
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

console.log('');
console.log(isProd ? `${projectId} 프로젝트에 시드했습니다.` : '에뮬레이터에 시드했습니다.');
console.log(`  학급 코드: DEMO01`);
console.log(`  시나리오: 분수의 크기 비교 (fraction-size)`);
if (teacherArg) console.log(`  교사 허용: ${teacherArg}`);
else console.log('  교사 허용: 추가하려면 --teacher=이메일 을 붙이세요.');
console.log('');
if (!isProd) console.log('에뮬레이터가 실행 중인지 확인하세요: npm run emulators');
process.exit(0);
