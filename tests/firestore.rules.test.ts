import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'teaching-lab-wbmaker2',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'classrooms/c1'), {
      name: '1반',
      code: 'C1CODE',
      grade: 4,
      status: 'active',
      memberCount: 2,
      memberLimit: 40,
    });
    await setDoc(doc(db, 'classrooms/c2'), {
      name: '2반',
      code: 'C2CODE',
      grade: 4,
      status: 'active',
      memberCount: 1,
      memberLimit: 40,
    });
    await setDoc(doc(db, 'users/student1'), { role: 'student', classroomId: 'c1', label: '학생1' });
    await setDoc(doc(db, 'users/student2'), { role: 'student', classroomId: 'c1', label: '학생2' });
    await setDoc(doc(db, 'users/student3'), { role: 'student', classroomId: 'c2', label: '학생3' });
    await setDoc(doc(db, 'users/teacher1'), { role: 'teacher', classroomId: 'c1', label: '교사1' });
    await setDoc(doc(db, 'users/teacher2'), { role: 'teacher', classroomId: 'c2', label: '교사2' });
    await setDoc(doc(db, 'teachingScenarios/sc1'), {
      classroomId: 'c1',
      teacherId: 'teacher1',
      title: '공개 수업',
      status: 'published',
    });
    await setDoc(doc(db, 'teachingScenarios/scDraft'), {
      classroomId: 'c1',
      teacherId: 'teacher1',
      title: '초안 수업',
      status: 'draft',
    });
    await setDoc(doc(db, 'teachingScenarios/scOther'), {
      classroomId: 'c2',
      teacherId: 'teacher2',
      title: '다른 반 수업',
      status: 'published',
    });
    await setDoc(doc(db, 'teachingSessions/session1'), {
      classroomId: 'c1',
      studentUid: 'student1',
      studentLabel: '학생1',
      status: 'report',
      turnCount: 4,
      understanding: { before: 15, after: 70 },
      quiz: [],
      flags: [],
      promptVersion: 'test',
    });
    await setDoc(doc(db, 'teachingSessions/session2'), {
      classroomId: 'c2',
      studentUid: 'student3',
      studentLabel: '학생3',
      status: 'report',
      turnCount: 4,
      understanding: { before: 15, after: 60 },
      quiz: [],
      flags: [],
      promptVersion: 'test',
    });
    await setDoc(doc(db, 'teachingSessions/session3'), {
      classroomId: 'c1',
      studentUid: 'student2',
      studentLabel: '학생2',
      status: 'report',
      turnCount: 4,
      understanding: { before: 15, after: 65 },
      quiz: [],
      flags: [],
      promptVersion: 'test',
    });
    await setDoc(doc(db, 'teachingSessions/session1/turns/t1'), { role: 'student', text: '설명' });
    await setDoc(doc(db, 'teachingSessions/session1/teacherNotes/note1'), {
      text: '메모',
      teacherUid: 'teacher1',
    });
    await setDoc(doc(db, 'questionBanks/bank1'), { classroomId: 'c1', title: '문제 은행' });
    await setDoc(doc(db, 'studentNotebooks/student1'), {
      classroomId: 'c1',
      studentUid: 'student1',
      entries: [],
      conceptMastery: {},
    });
    await setDoc(doc(db, 'studentNotebooks/student3'), {
      classroomId: 'c2',
      studentUid: 'student3',
      entries: [],
      conceptMastery: {},
    });
    await setDoc(doc(db, 'classroomLive/c1'), { paused: true, message: '잠깐 쉬어요' });
    await setDoc(doc(db, 'classroomLive/c2'), { paused: false });
    await setDoc(doc(db, 'teachingSessions/session1/hints/h1'), { text: '힌트', teacherUid: 'teacher1' });
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe('Firestore 보안 규칙', () => {
  it('학생은 자기 세션만 읽는다', async () => {
    const mine = testEnv.authenticatedContext('student1').firestore();
    const other = testEnv.authenticatedContext('student2').firestore();
    await assertSucceeds(getDoc(doc(mine, 'teachingSessions/session1')));
    await assertFails(getDoc(doc(other, 'teachingSessions/session1')));
  });

  it('같은 학급 친구의 세션도 읽을 수 없다', async () => {
    const student1 = testEnv.authenticatedContext('student1').firestore();
    await assertFails(getDoc(doc(student1, 'teachingSessions/session3')));
  });

  it('교사는 같은 학급 세션만 읽는다', async () => {
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    const teacher2 = testEnv.authenticatedContext('teacher2').firestore();
    await assertSucceeds(getDoc(doc(teacher1, 'teachingSessions/session1')));
    await assertSucceeds(getDoc(doc(teacher1, 'teachingSessions/session3')));
    await assertFails(getDoc(doc(teacher2, 'teachingSessions/session1')));
  });

  it('교사는 같은 학급 학생 프로필을 읽는다', async () => {
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    const student2 = testEnv.authenticatedContext('student2').firestore();
    await assertSucceeds(getDoc(doc(teacher1, 'users/student1')));
    await assertFails(getDoc(doc(student2, 'users/student1')));
  });

  it('학생은 세션·턴을 직접 쓰지 못한다', async () => {
    const student1 = testEnv.authenticatedContext('student1').firestore();
    await assertFails(setDoc(doc(student1, 'teachingSessions/session1'), { status: 'report' }));
    await assertFails(setDoc(doc(student1, 'teachingSessions/session1/turns/t2'), { text: '조작' }));
  });

  it('로그인하지 않으면 세션을 읽지 못한다', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'teachingSessions/session1')));
  });

  it('학생은 공개된 자기 학급 시나리오만 읽는다', async () => {
    const student1 = testEnv.authenticatedContext('student1').firestore();
    await assertSucceeds(getDoc(doc(student1, 'teachingScenarios/sc1')));
    await assertFails(getDoc(doc(student1, 'teachingScenarios/scDraft')));
    await assertFails(getDoc(doc(student1, 'teachingScenarios/scOther')));
  });

  it('교사는 자기 학급 초안을 읽고 다른 학급은 읽지 못한다', async () => {
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    const teacher2 = testEnv.authenticatedContext('teacher2').firestore();
    await assertSucceeds(getDoc(doc(teacher1, 'teachingScenarios/scDraft')));
    await assertFails(getDoc(doc(teacher2, 'teachingScenarios/sc1')));
  });

  it('교사 메모는 같은 학급 교사만 읽는다', async () => {
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    const student1 = testEnv.authenticatedContext('student1').firestore();
    await assertSucceeds(getDoc(doc(teacher1, 'teachingSessions/session1/teacherNotes/note1')));
    await assertFails(getDoc(doc(student1, 'teachingSessions/session1/teacherNotes/note1')));
  });

  it('문제 은행은 교사만 읽는다', async () => {
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    const student1 = testEnv.authenticatedContext('student1').firestore();
    await assertSucceeds(getDoc(doc(teacher1, 'questionBanks/bank1')));
    await assertFails(getDoc(doc(student1, 'questionBanks/bank1')));
  });

  it('하니의 노트북은 본인과 같은 학급 교사만 읽는다', async () => {
    const student1 = testEnv.authenticatedContext('student1').firestore();
    const student2 = testEnv.authenticatedContext('student2').firestore();
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    const teacher2 = testEnv.authenticatedContext('teacher2').firestore();
    await assertSucceeds(getDoc(doc(student1, 'studentNotebooks/student1')));
    await assertFails(getDoc(doc(student2, 'studentNotebooks/student1')));
    await assertSucceeds(getDoc(doc(teacher1, 'studentNotebooks/student1')));
    await assertFails(getDoc(doc(teacher2, 'studentNotebooks/student1')));
  });

  it('학급 일시정지는 같은 학급만 읽는다', async () => {
    const student1 = testEnv.authenticatedContext('student1').firestore();
    const student3 = testEnv.authenticatedContext('student3').firestore();
    await assertSucceeds(getDoc(doc(student1, 'classroomLive/c1')));
    await assertFails(getDoc(doc(student3, 'classroomLive/c1')));
  });

  it('교사 힌트는 학생 본인과 같은 학급 교사만 읽는다', async () => {
    const student1 = testEnv.authenticatedContext('student1').firestore();
    const student2 = testEnv.authenticatedContext('student2').firestore();
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    await assertSucceeds(getDoc(doc(student1, 'teachingSessions/session1/hints/h1')));
    await assertFails(getDoc(doc(student2, 'teachingSessions/session1/hints/h1')));
    await assertSucceeds(getDoc(doc(teacher1, 'teachingSessions/session1/hints/h1')));
  });

  it('오류·공유 코드·삭제 요청·AI 키는 클라이언트가 읽지 못한다', async () => {
    const teacher1 = testEnv.authenticatedContext('teacher1').firestore();
    await assertFails(getDoc(doc(teacher1, 'clientErrors/error1')));
    await assertFails(getDoc(doc(teacher1, 'scenarioShares/ABC123')));
    await assertFails(getDoc(doc(teacher1, 'dataDeletionRequests/req1')));
    await assertFails(getDoc(doc(teacher1, 'aiKeys/teacher1')));
    await assertFails(setDoc(doc(teacher1, 'aiKeys/teacher1'), { ciphertext: 'x' }));
  });
});
