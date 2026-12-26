#!/usr/bin/env node
/**
 * dev 프로젝트 10명 AI 부하 테스트.
 *
 * 준비:
 *   1. npm run seed:dev -- --teacher=...
 *   2. .env.loadtest.local 에 LOADTEST_APP_CHECK_DEBUG_TOKEN 설정
 *
 * 실행:
 *   node scripts/load-test.mjs
 *   node scripts/load-test.mjs --students=10 --cleanup
 */
import { readFileSync } from 'node:fs';
import {
  deleteFirestoreDoc,
  getFirestoreDoc,
  listFirestoreDocs,
  setFirestoreDoc,
} from './firestore-rest.mjs';
import { getFirebaseCliToken } from './firebase-token.mjs';

const root = new URL('..', import.meta.url);
const env = {};
for (const file of ['.env.loadtest.local']) {
  try {
    const text = readFileSync(new URL(file, root), 'utf8');
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const index = trimmed.indexOf('=');
      if (index < 0) continue;
      env[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim();
    }
  } catch {
    // optional file
  }
}

const { dev: webConfig } = JSON.parse(readFileSync(new URL('shared/firebaseWebConfig.json', root), 'utf8'));
const PROJECT = env.VITE_FIREBASE_PROJECT_ID ?? webConfig.projectId;
const API_KEY = env.VITE_FIREBASE_API_KEY ?? webConfig.apiKey;
const APP_ID = env.VITE_FIREBASE_APP_ID ?? webConfig.appId;
const DEBUG_TOKEN = env.LOADTEST_APP_CHECK_DEBUG_TOKEN;
const CLASS_CODE = env.LOADTEST_CLASS_CODE ?? 'DEMO01';
const SCENARIO_ID = env.LOADTEST_SCENARIO_ID ?? 'fraction-size';
const STUDENTS = Number(process.env.LOADTEST_STUDENTS ?? process.argv.find((arg) => arg.startsWith('--students='))?.split('=')[1] ?? 10);
const CLEANUP = process.argv.includes('--cleanup');
const RUN_ID = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(2, 12);
const CALLABLE_BASE = `https://asia-northeast3-${PROJECT}.cloudfunctions.net`;

if (!API_KEY || !APP_ID || !DEBUG_TOKEN) {
  console.error('VITE_FIREBASE_API_KEY, VITE_FIREBASE_APP_ID, LOADTEST_APP_CHECK_DEBUG_TOKEN 가 필요합니다.');
  console.error('dev App Check 디버그 토큰은 .env.loadtest.local 에만 저장하세요.');
  process.exit(1);
}

const EXPLANATIONS = [
  '분모는 전체를 몇 조각으로 나누는지 나타내. 8조각으로 나누면 한 조각이 작아지니까 1/8은 1/4보다 작아.',
  '피자 4조각 중 1조각과 8조각 중 1조각을 비교하면, 8조각 피자의 한 조각이 더 작아. 분자가 같아도 분모가 크면 작아.',
  '같은 크기 종이를 4등분한 것보다 8등분한 한 칸이 더 작아. 그래서 3/8은 3/4보다 작다고 생각해.',
  '분자가 같으면 분모가 클수록 한 조각이 작아져서 전체 분수도 작아져. 분모와 분자를 함께 보면 3/4이 3/8보다 커.',
];

function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

function ms(value) {
  return value == null ? null : Math.round(value);
}

async function getAppCheckToken() {
  const res = await fetch(
    `https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT}/apps/${APP_ID}:exchangeDebugToken?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ debugToken: DEBUG_TOKEN }),
    },
  );
  const body = await res.json();
  if (!res.ok || !body.token) {
    throw new Error(`App Check 토큰 교환 실패: ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  }
  return body.token;
}

async function signUpAnonymous() {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  const body = await res.json();
  if (!res.ok || !body.idToken) {
    throw new Error(`익명 로그인 실패: ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  }
  return { idToken: body.idToken, uid: body.localId };
}

async function call(name, data, idToken, appCheckToken) {
  const res = await fetch(`${CALLABLE_BASE}/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'X-Firebase-AppCheck': appCheckToken,
    },
    body: JSON.stringify({ data }),
    signal: AbortSignal.timeout(240_000),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!res.ok || body?.error) {
    const message = body?.error?.message ?? text.slice(0, 300);
    throw new Error(`${name} ${res.status}: ${message}`);
  }
  return body.result;
}

async function runStudent(index, appCheckToken) {
  const label = `부하${RUN_ID.slice(6, 10)}${String(index + 1).padStart(2, '0')}`;
  const timings = { replies: [] };
  let stage = 'auth';
  let uid = null;
  let sessionId = null;

  try {
    const authStarted = Date.now();
    const auth = await signUpAnonymous();
    uid = auth.uid;
    timings.auth = Date.now() - authStarted;

    stage = 'join';
    const joinStarted = Date.now();
    await call('joinClass', { code: CLASS_CODE, nickname: label, consent: true }, auth.idToken, appCheckToken);
    timings.join = Date.now() - joinStarted;

    stage = 'start';
    const startStarted = Date.now();
    const start = await call('teachingStart', { scenarioId: SCENARIO_ID }, auth.idToken, appCheckToken);
    timings.start = Date.now() - startStarted;
    sessionId = start.sessionId;

    for (let turnIndex = 1; turnIndex <= 4; turnIndex += 1) {
      stage = `reply-${turnIndex}`;
      const replyStarted = Date.now();
      const reply = await call(
        'teachingReply',
        {
          sessionId,
          turnIndex,
          message: EXPLANATIONS[(index + turnIndex - 1) % EXPLANATIONS.length],
        },
        auth.idToken,
        appCheckToken,
      );
      timings.replies.push({
        turnIndex,
        ms: Date.now() - replyStarted,
        canFinish: reply.canFinish,
        remainingTurns: reply.remainingTurns,
      });
    }

    stage = 'finish';
    const finishStarted = Date.now();
    const finish = await call('teachingFinish', { sessionId }, auth.idToken, appCheckToken);
    timings.finish = Date.now() - finishStarted;

    return {
      index,
      label,
      ok: true,
      uid,
      sessionId,
      quizCount: finish.quiz?.length ?? 0,
      understanding: finish.understanding,
      timings,
    };
  } catch (error) {
    return {
      index,
      label,
      ok: false,
      stage,
      uid,
      sessionId,
      error: String(error?.message ?? error).slice(0, 500),
      timings,
    };
  }
}

function summarize(results, totalMs) {
  const successes = results.filter((result) => result.ok);
  const replyTimes = results.flatMap((result) => result.timings.replies?.map((reply) => reply.ms) ?? []);
  const finishTimes = results.map((result) => result.timings.finish).filter((value) => typeof value === 'number');
  const joinTimes = results.map((result) => result.timings.join).filter((value) => typeof value === 'number');
  const startTimes = results.map((result) => result.timings.start).filter((value) => typeof value === 'number');
  const authTimes = results.map((result) => result.timings.auth).filter((value) => typeof value === 'number');
  return {
    runId: RUN_ID,
    project: PROJECT,
    students: results.length,
    totalMs,
    success: successes.length,
    failed: results.length - successes.length,
    completionRate: results.length ? Number(((successes.length / results.length) * 100).toFixed(1)) : 0,
    quizAverage: successes.length
      ? Number((successes.reduce((sum, result) => sum + (result.quizCount ?? 0), 0) / successes.length).toFixed(2))
      : null,
    timingsMs: {
      auth: { p50: ms(percentile(authTimes, 50)), p95: ms(percentile(authTimes, 95)) },
      join: { p50: ms(percentile(joinTimes, 50)), p95: ms(percentile(joinTimes, 95)) },
      start: { p50: ms(percentile(startTimes, 50)), p95: ms(percentile(startTimes, 95)) },
      reply: {
        count: replyTimes.length,
        p50: ms(percentile(replyTimes, 50)),
        p95: ms(percentile(replyTimes, 95)),
        max: ms(Math.max(...replyTimes)),
      },
      finish: {
        count: finishTimes.length,
        p50: ms(percentile(finishTimes, 50)),
        p95: ms(percentile(finishTimes, 95)),
        max: ms(Math.max(...finishTimes)),
      },
    },
    failures: results
      .filter((result) => !result.ok)
      .map(({ index, stage, error, timings }) => ({ index, stage, error, replies: timings.replies?.length ?? 0 })),
    results,
  };
}

async function cleanup(results) {
  const token = getFirebaseCliToken();
  let deletedSessions = 0;
  let deletedUsers = 0;

  for (const result of results) {
    if (result.sessionId) {
      for (const collection of ['turns', 'teacherNotes']) {
        const docs = await listFirestoreDocs(PROJECT, `teachingSessions/${result.sessionId}/${collection}`);
        for (const doc of docs) {
          await deleteFirestoreDoc(PROJECT, `teachingSessions/${result.sessionId}/${collection}/${doc.id}`);
        }
      }
      await deleteFirestoreDoc(PROJECT, `teachingSessions/${result.sessionId}`);
      deletedSessions += 1;
    }
    if (result.uid) {
      await deleteFirestoreDoc(PROJECT, `classrooms/demo-classroom/members/${result.uid}`);
      await deleteFirestoreDoc(PROJECT, `users/${result.uid}`);
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:delete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ localId: result.uid }),
      });
      if (res.ok) deletedUsers += 1;
    }
  }

  const members = await listFirestoreDocs(PROJECT, 'classrooms/demo-classroom/members');
  const classroom = await getFirestoreDoc(PROJECT, 'classrooms/demo-classroom');
  if (classroom) {
    await setFirestoreDoc(PROJECT, 'classrooms/demo-classroom', {
      ...classroom,
      memberCount: members.length,
      updatedAt: new Date(),
    });
  }

  return { deletedSessions, deletedUsers, remainingMembers: members.length };
}

const appCheckToken = await getAppCheckToken();
const started = Date.now();
const results = await Promise.all(Array.from({ length: STUDENTS }, (_, index) => runStudent(index, appCheckToken)));
const summary = summarize(results, Date.now() - started);

if (CLEANUP) {
  summary.cleanup = await cleanup(results);
}

console.log(JSON.stringify(summary, null, 2));
