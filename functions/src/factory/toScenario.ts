import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { PROMPT_VERSION, type CheckQuestion } from '../../../shared/contracts/teaching';
import type {
  FactoryToScenarioRequest,
  FactoryToScenarioResponse,
  QuestionBank,
  QuestionDraft,
} from '../../../shared/contracts/factory';

const schema = z.object({
  bankId: z.string().trim().min(1).max(128),
  questionIds: z.array(z.string().trim().min(1).max(128)).min(1).max(5),
  title: z.string().trim().max(60).optional(),
  target: z.enum(['student', 'hani']).optional(),
});

function uniqueTags(questions: QuestionDraft[], key: 'conceptTags' | 'misconceptionTags', max: number): string[] {
  return [...new Set(questions.flatMap((question) => question[key]))].slice(0, max);
}

function toCheckQuestion(question: QuestionDraft, id: string): CheckQuestion {
  return {
    id,
    kind: question.kind,
    text: question.text,
    options: question.kind === 'short' ? [] : [...question.options],
    ...(question.kind === 'choice' || question.kind === 'ox'
      ? { answerIndex: question.answerIndex }
      : {}),
    ...(question.kind === 'short' && question.answerText ? { answerText: question.answerText } : {}),
    acceptableAnswers: question.kind === 'short' ? question.acceptableAnswers.filter(Boolean) : [],
    explanation: question.explanation,
    sourceQuestionId: question.id,
  };
}

export const factoryToScenario = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<FactoryToScenarioResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(schema, request.data) as FactoryToScenarioRequest;

      const bankRef = db.doc(`questionBanks/${input.bankId}`);
      const bankSnap = await bankRef.get();
      if (!bankSnap.exists) throw appError('INVALID_INPUT', '문제 은행을 찾을 수 없어요.', requestId);
      const bank = { ...(bankSnap.data() as Omit<QuestionBank, 'id'>), id: bankSnap.id } as QuestionBank;
      if (bank.classroomId !== profile.classroomId) throw appError('FORBIDDEN', undefined, requestId);

      const questions: QuestionDraft[] = [];
      for (const questionId of input.questionIds) {
        const snap = await bankRef.collection('questions').doc(questionId).get();
        if (!snap.exists) throw appError('INVALID_INPUT', '문항을 찾을 수 없어요.', requestId);
        const question = { ...(snap.data() as Omit<QuestionDraft, 'id'>), id: snap.id } as QuestionDraft;
        if (question.status !== 'approved') {
          throw appError('INVALID_INPUT', '승인한 문항만 시나리오로 보낼 수 있어요.', requestId);
        }
        questions.push(question);
      }

      const conceptTags = uniqueTags(questions, 'conceptTags', 5);
      const misconceptionTags = uniqueTags(questions, 'misconceptionTags', 3);
      const conceptLabels = conceptTags.length > 0 ? conceptTags : [bank.title];
      const misconceptionLabels =
        misconceptionTags.length > 0 ? misconceptionTags : ['지문에 없는 내용도 정답이 될 수 있다'];

      const keyConcepts = conceptLabels.map((tag, index) => ({
        id: `c${index + 1}`,
        label: tag.slice(0, 40),
        description: `지문에서 확인한 개념: ${tag}`.slice(0, 160),
        keywords: tag.split(/\s+/).filter(Boolean).slice(0, 4),
      }));

      const misconceptions = misconceptionLabels.map((tag, index) => ({
        id: `m${index + 1}`,
        statement: tag.slice(0, 160),
        correction: '지문의 내용을 근거로 다시 생각해 봐요.'.slice(0, 200),
        probes: [`${tag.slice(0, 120)}라고 생각하는데, 지문을 보면 왜 그런지 설명해 줄래요?`.slice(0, 200)],
      }));

      const checkQuestions: CheckQuestion[] = questions.map((question, index) => ({
        id: `q${index + 1}`,
        kind: question.kind,
        text: question.text,
        options: question.kind === 'short' ? [] : question.options,
        ...(question.kind === 'choice' || question.kind === 'ox'
          ? { answerIndex: question.answerIndex }
          : {}),
        ...(question.kind === 'short' && question.answerText ? { answerText: question.answerText } : {}),
        acceptableAnswers:
          question.kind === 'short' ? question.acceptableAnswers.filter(Boolean) : [],
        explanation: question.explanation,
        sourceQuestionId: question.id,
      }));

      const target = input.target ?? 'student';
      if (target === 'student' && questions.length !== 3) {
        throw appError('INVALID_INPUT', '학생 도전 문제는 3문항을 선택해 주세요.', requestId);
      }
      const studentQuestions: CheckQuestion[] =
        target === 'student' ? questions.map((question, index) => toCheckQuestion(question, `s${index + 1}`)) : [];

      const scenarioRef = db.collection('teachingScenarios').doc();
      await scenarioRef.set({
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        title: (input.title?.trim() || `${bank.title} 문제 수업`).slice(0, 60),
        grade: bank.grade,
        subject: bank.subject,
        topic: bank.title.slice(0, 80),
        standards: bank.standards,
        keyConcepts,
        misconceptions,
        checkQuestions: target === 'hani' ? checkQuestions : [],
        studentQuestions,
        persona: {
          name: '하니',
          mode: 'peer',
          tone: '짧고 친절한 존댓말. 이모지 없이, 질문은 한 번에 하나.',
        },
        introMessage: `나는 “${misconceptions[0]?.statement ?? '지문을 읽지 않아도 답을 알 수 있다'}”라고 생각해. 네가 왜 그런지 설명해 줄래?`.slice(0, 300),
        estimatedMinutes: 20,
        status: 'draft',
        promptVersion: PROMPT_VERSION,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'factoryToScenario',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { bankId: bank.id, scenarioId: scenarioRef.id, questions: questions.length, target },
      });

      return { scenarioId: scenarioRef.id };
    } catch (error) {
      failCallable(error, { fn: 'factoryToScenario', requestId, uid, startedAt });
    }
  },
);
