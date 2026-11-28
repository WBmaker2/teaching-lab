#!/usr/bin/env node
/**
 * 실제 Firebase 프로젝트 시드 (서비스 계정 키 없이 Firebase CLI 토큰 사용).
 *
 * 사용:
 *   npm run seed:dev -- --teacher=teacher@school.kr
 *   npm run seed:prod -- --teacher=teacher@school.kr
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { getFirestoreDoc, setFirestoreDoc } from './firestore-rest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const projectArg = process.argv
  .find((arg) => arg.startsWith('--project='))
  ?.split('=')[1]
  ?.trim();
const teacherArg = process.argv
  .find((arg) => arg.startsWith('--teacher='))
  ?.split('=')[1]
  ?.trim()
  .toLowerCase();

if (!projectArg) {
  console.error('사용법: node scripts/seed-cloud.mjs --project=<projectId> [--teacher=email]');
  process.exit(1);
}

const scenario = JSON.parse(readFileSync(resolve(root, 'shared/scenarios/fraction-size.json'), 'utf8'));
const { id: _scenarioId, ...scenarioData } = scenario;
const now = new Date();

const existingClassroom = await getFirestoreDoc(projectArg, 'classrooms/demo-classroom');
const classroom = {
  name: '4학년 1반 (데모)',
  code: 'DEMO01',
  grade: 4,
  subject: '수학',
  status: 'active',
  memberLimit: 40,
  memberCount: Number(existingClassroom?.memberCount ?? 0),
  teacherId: 'demo-teacher',
  teacherEmail: teacherArg ?? existingClassroom?.teacherEmail ?? '',
  ...(existingClassroom?.createdAt ? {} : { createdAt: now }),
  updatedAt: now,
};
await setFirestoreDoc(projectArg, 'classrooms/demo-classroom', classroom, { merge: true });

await setFirestoreDoc(projectArg, 'teachingScenarios/fraction-size', {
  ...scenarioData,
  classroomId: 'demo-classroom',
  teacherId: 'demo-teacher',
  createdAt: now,
  updatedAt: now,
});

if (teacherArg) {
  await setFirestoreDoc(projectArg, `teacherAllowlist/${teacherArg}`, {
    active: true,
    note: 'seed-cloud',
    updatedAt: now,
  });
}

console.log('');
console.log(`${projectArg} 프로젝트에 시드했습니다.`);
console.log('  학급 코드: DEMO01');
console.log('  시나리오: 분수의 크기 비교 (fraction-size)');
if (teacherArg) console.log(`  교사 허용: ${teacherArg}`);
else console.log('  교사 허용: 추가하려면 --teacher=이메일 을 붙이세요.');
console.log('');
