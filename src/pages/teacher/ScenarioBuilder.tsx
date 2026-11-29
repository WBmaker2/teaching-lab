import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { Badge, ConceptChip, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { LoadingScreen } from '../../components/routing/Guards';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import {
  curriculumStandardLabel,
  findCurriculumStandard,
  getCurriculumStandards,
} from '../../../shared/curriculum/standards';
import { SUBJECTS } from '../../../shared/contracts/teaching';
import type {
  CheckQuestion,
  Grade,
  PersonaMode,
  QuizKind,
  Subject,
  TeachingScenario,
} from '../../../shared/contracts/teaching';
import type { ScenarioSaveRequest } from '../../../shared/contracts/teacher';

interface ConceptDraft {
  id: string;
  label: string;
  description: string;
  keywordsText: string;
}

interface MisconceptionDraft {
  id: string;
  statement: string;
  correction: string;
  probesText: string;
}

type QuestionDraft = CheckQuestion & { acceptableAnswersText?: string };

interface Draft {
  title: string;
  grade: Grade;
  subject: Subject;
  standardCode: string;
  topic: string;
  standardsText: string;
  estimatedMinutes: number;
  personaMode: PersonaMode;
  introMessage: string;
  availableFrom: string;
  availableUntil: string;
  transferQuestion: QuestionDraft | null;
  studentQuestions: QuestionDraft[];
  concepts: ConceptDraft[];
  misconceptions: MisconceptionDraft[];
  questions: QuestionDraft[];
}

const STEPS = ['기본 정보', '개념·오개념', '쪽지시험', '공개'];
const TONE = '짧고 친절한 존댓말. 이모지 없이, 질문은 한 번에 하나.';

function suffix(): string {
  return Math.random().toString(36).slice(2, 7);
}

function newConcept(index: number): ConceptDraft {
  return { id: `c${index}-${suffix()}`, label: '', description: '', keywordsText: '' };
}

function newMisconception(index: number): MisconceptionDraft {
  return { id: `m${index}-${suffix()}`, statement: '', correction: '', probesText: '' };
}

function newQuestion(kind: QuizKind, index: number): QuestionDraft {
  return {
    id: `q${index}-${suffix()}`,
    kind,
    text: '',
    options: kind === 'choice' ? ['', '', '', ''] : kind === 'ox' ? ['O', 'X'] : [],
    answerIndex: 0,
    answerText: '',
    acceptableAnswers: [],
    acceptableAnswersText: '',
    explanation: '',
  };
}

function newStudentQuestion(kind: QuizKind, index: number): QuestionDraft {
  return { ...newQuestion(kind, index), id: `s${index}-${suffix()}` };
}

function defaultDraft(): Draft {
  return {
    title: '',
    grade: 4,
    subject: '수학',
    standardCode: '',
    topic: '',
    standardsText: '',
    estimatedMinutes: 20,
    personaMode: 'peer',
    introMessage: '',
    availableFrom: '',
    availableUntil: '',
    transferQuestion: null,
    studentQuestions: [],
    concepts: [newConcept(1)],
    misconceptions: [newMisconception(1)],
    questions: [newQuestion('choice', 1), newQuestion('ox', 2), newQuestion('short', 3)],
  };
}

function normalizeStandardCode(value: string): string {
  return value.replace(/[\[\]]/g, '').trim();
}

/**
 * 교사 탭과 Auth 저장소를 분리하기 위해 반대쪽 Firebase Hosting 도메인을 쓴다.
 * 예: web.app에서 열었으면 firebaseapp.com에서 체험 탭을 연다.
 */
function previewOrigin(): string | null {
  const url = new URL(window.location.href);
  if (url.hostname.endsWith('.web.app')) {
    return `${url.protocol}//${url.hostname.replace(/\.web\.app$/, '.firebaseapp.com')}`;
  }
  if (url.hostname.endsWith('.firebaseapp.com')) {
    return `${url.protocol}//${url.hostname.replace(/\.firebaseapp\.com$/, '.web.app')}`;
  }
  return null;
}

function listFromText(text: string): string[] {
  return text.split('\n').map((item) => item.trim()).filter(Boolean);
}

function listFromComma(text: string): string[] {
  return text.split(',').map((item) => item.trim()).filter(Boolean);
}

function toLocalInput(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isQuestionComplete(question: QuestionDraft): boolean {
  if (question.text.trim().length < 5 || question.explanation.trim().length === 0) return false;
  if (question.kind === 'choice') {
    return question.options.length === 4 && question.options.every((option) => option.trim().length > 0);
  }
  if (question.kind === 'ox') return true;
  return (
    Boolean(question.answerText?.trim()) ||
    listFromComma(question.acceptableAnswersText ?? question.acceptableAnswers.join(', ')).length > 0
  );
}

function QuestionEditorCard({
  question,
  index,
  onChange,
  onChangeKind,
  onRemove,
}: {
  question: QuestionDraft;
  index: number;
  onChange: (patch: Partial<QuestionDraft>) => void;
  onChangeKind: (kind: QuizKind) => void;
  onRemove: () => void;
}) {
  return (
    <div className="editor-card">
      <div className="row row--between" style={{ marginBottom: 10, gap: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="badge badge--muted badge--no-dot">문항 {index + 1}</span>
          <select
            className="input"
            style={{ minHeight: 36, width: 130, padding: '4px 10px' }}
            value={question.kind}
            onChange={(event) => onChangeKind(event.target.value as QuizKind)}
            aria-label={`문항 ${index + 1} 유형`}
          >
            <option value="choice">4지선다</option>
            <option value="ox">O/X</option>
            <option value="short">단답형</option>
          </select>
          {isQuestionComplete(question) ? (
            <Badge tone="teal">완성</Badge>
          ) : (
            <Badge tone="sun">작성 중</Badge>
          )}
        </div>
        <button type="button" className="link-button" onClick={onRemove}>
          삭제
        </button>
      </div>

      <div className="field" style={{ marginBottom: 12 }}>
        <label>발문</label>
        <input
          className="input"
          aria-label={`문항 ${index + 1} 발문`}
          value={question.text}
          onChange={(event) => onChange({ text: event.target.value })}
          placeholder="예: 1/4과 1/8 중 더 큰 수는 무엇일까요?"
          maxLength={300}
        />
      </div>

      {question.kind === 'choice' && (
        <div className="stack" style={{ gap: 6, marginBottom: 12 }}>
          <span className="small" style={{ fontWeight: 700 }}>
            선택지와 정답
          </span>
          {question.options.map((option, optionIndex) => (
            <label key={optionIndex} className="option-line">
              <input
                type="radio"
                name={`answer-${question.id}`}
                aria-label={`문항 ${index + 1} 정답 ${String.fromCharCode(65 + optionIndex)}`}
                checked={question.answerIndex === optionIndex}
                onChange={() => onChange({ answerIndex: optionIndex })}
              />
              <span className="mono tiny">{String.fromCharCode(65 + optionIndex)}</span>
              <input
                className="input"
                aria-label={`문항 ${index + 1} 선택지 ${String.fromCharCode(65 + optionIndex)}`}
                value={option}
                onChange={(event) => {
                  const options = [...question.options];
                  options[optionIndex] = event.target.value;
                  onChange({ options });
                }}
                placeholder={`선택지 ${String.fromCharCode(65 + optionIndex)}`}
                maxLength={80}
              />
            </label>
          ))}
        </div>
      )}

      {question.kind === 'ox' && (
        <div className="row" style={{ gap: 18, marginBottom: 12 }}>
          <span className="small" style={{ fontWeight: 700 }}>
            정답
          </span>
          {['O', 'X'].map((option, optionIndex) => (
            <label key={option} className="inline-radio">
              <input
                type="radio"
                name={`answer-${question.id}`}
                aria-label={`문항 ${index + 1} 정답 ${option}`}
                checked={question.answerIndex === optionIndex}
                onChange={() => onChange({ answerIndex: optionIndex })}
              />
              {option}
            </label>
          ))}
        </div>
      )}

      {question.kind === 'short' && (
        <div className="builder-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>정답</label>
            <input
              className="input"
              aria-label={`문항 ${index + 1} 정답`}
              value={question.answerText ?? ''}
              onChange={(event) => onChange({ answerText: event.target.value })}
              placeholder="예: 5조각"
              maxLength={80}
            />
          </div>
          <div className="field">
            <label>허용 답안 (쉼표로 구분)</label>
            <input
              className="input"
              aria-label={`문항 ${index + 1} 허용 답안`}
              value={question.acceptableAnswersText ?? question.acceptableAnswers.join(', ')}
              onChange={(event) => onChange({ acceptableAnswersText: event.target.value })}
              placeholder="예: 5조각, 5"
            />
          </div>
        </div>
      )}

      <div className="field">
        <label>해설</label>
        <textarea
          className="textarea"
          aria-label={`문항 ${index + 1} 해설`}
          rows={2}
          value={question.explanation}
          onChange={(event) => onChange({ explanation: event.target.value })}
          placeholder="정답 이유를 학생이 이해할 수 있게 적어 주세요."
          maxLength={300}
        />
      </div>
    </div>
  );
}

export function ScenarioBuilder() {
  const { scenarioId: routeId } = useParams<{ scenarioId: string }>();
  const isNew = !routeId || routeId === 'new';
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [scenarioId, setScenarioId] = useState<string | null>(isNew ? null : routeId ?? null);
  const [draft, setDraft] = useState<Draft>(defaultDraft);
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState<'draft' | 'published' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizNotice, setQuizNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [error, setError] = useState<AppError | null>(null);
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState('');
  const [dirty, setDirty] = useState(false);
  const hydratedRef = useRef(false);
  const cleanDraftRef = useRef(JSON.stringify(defaultDraft()));
  const appliedStepRef = useRef(false);
  const draftKey = `teaching-lab-scenario-draft-${scenarioId ?? 'new'}`;

  useEffect(() => {
    if (isNew) {
      const saved = window.localStorage.getItem('teaching-lab-scenario-draft-new');
      if (saved) {
        try {
          const restored = { ...defaultDraft(), ...(JSON.parse(saved) as Draft) };
          setDraft(restored);
          cleanDraftRef.current = JSON.stringify(restored);
          setMessage('이 기기에 자동 저장된 초안을 불러왔어요.');
        } catch {
          window.localStorage.removeItem('teaching-lab-scenario-draft-new');
        }
      }
      setLoading(false);
      return;
    }
    if (!routeId) return;
    let active = true;
    setLoading(true);
    getDoc(doc(db, 'teachingScenarios', routeId))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setLoadError('시나리오를 찾을 수 없어요.');
          return;
        }
        const data = { ...(snap.data() as TeachingScenario), id: snap.id };
        if (data.classroomId !== profile?.classroomId) {
          setLoadError('우리 학급의 시나리오가 아니에요.');
          return;
        }
        setScenarioId(data.id);
        setStatus(data.status === 'published' ? 'published' : 'draft');
        const loadedStandards = data.standards.map(normalizeStandardCode);
        const matchedStandard = loadedStandards.find((code) =>
          findCurriculumStandard(data.grade, data.subject, code),
        );
        const loadedDraft: Draft = {
          title: data.title,
          grade: data.grade,
          subject: data.subject as Subject,
          standardCode: matchedStandard ?? '',
          topic: data.topic,
          standardsText: data.standards.join(', '),
          estimatedMinutes: data.estimatedMinutes ?? 20,
          personaMode: data.persona.mode,
          introMessage: data.introMessage ?? '',
          availableFrom: toLocalInput(data.availableFrom),
          availableUntil: toLocalInput(data.availableUntil),
          transferQuestion: data.transferQuestion
            ? {
                ...data.transferQuestion,
                acceptableAnswersText: data.transferQuestion.acceptableAnswers.join(', '),
              }
            : null,
          studentQuestions: (data.studentQuestions ?? []).map((question) => ({
            ...question,
            acceptableAnswersText: question.acceptableAnswers.join(', '),
          })),
          concepts: data.keyConcepts.map((concept) => ({
            id: concept.id,
            label: concept.label,
            description: concept.description,
            keywordsText: (concept.keywords ?? []).join(', '),
          })),
          misconceptions: data.misconceptions.map((item) => ({
            id: item.id,
            statement: item.statement,
            correction: item.correction,
            probesText: item.probes.join('\n'),
          })),
          questions: data.checkQuestions.map((question) => ({
            ...question,
            acceptableAnswersText: question.acceptableAnswers.join(', '),
          })),
        };
        setDraft(loadedDraft);
        cleanDraftRef.current = JSON.stringify(loadedDraft);
      })
      .catch(() => {
        if (active) setLoadError('시나리오를 불러오지 못했어요.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isNew, routeId, profile?.classroomId]);

  useEffect(() => {
    if (!loading && !hydratedRef.current) hydratedRef.current = true;
  }, [loading]);

  useEffect(() => {
    if (loading || appliedStepRef.current) return;
    appliedStepRef.current = true;
    const requested = Number(new URLSearchParams(location.search).get('step'));
    if (requested >= 1 && requested <= 4) setStep(requested);
  }, [loading, location.search]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const serialized = JSON.stringify(draft);
    if (serialized === cleanDraftRef.current) {
      setDirty(false);
      return;
    }
    setDirty(true);
    try {
      window.localStorage.setItem(draftKey, serialized);
    } catch {
      // 저장 공간이 부족하면 조용히 넘어간다.
    }
  }, [draft, draftKey]);

  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function changeGrade(grade: Grade) {
    setDraft((previous) => {
      const keepStandard = Boolean(
        previous.standardCode && findCurriculumStandard(grade, previous.subject, previous.standardCode),
      );
      return {
        ...previous,
        grade,
        standardCode: keepStandard ? previous.standardCode : '',
        standardsText: keepStandard ? previous.standardsText : '',
      };
    });
  }

  function changeSubject(subject: Subject) {
    setDraft((previous) => {
      const keepStandard = Boolean(
        previous.standardCode && findCurriculumStandard(previous.grade, subject, previous.standardCode),
      );
      return {
        ...previous,
        subject,
        standardCode: keepStandard ? previous.standardCode : '',
        standardsText: keepStandard ? previous.standardsText : '',
      };
    });
  }

  function changeStandard(code: string) {
    const standard = findCurriculumStandard(draft.grade, draft.subject, code);
    setDraft((previous) => ({
      ...previous,
      standardCode: code,
      standardsText: code ? `[${code}]` : '',
      topic: standard ? standard.text.slice(0, 120) : previous.topic,
    }));
  }

  async function handleAiQuiz() {
    setError(null);
    setMessage('');
    setQuizNotice(null);

    if (draft.title.trim().length < 2) {
      setMessage('1단계에서 수업 제목을 먼저 입력해 주세요.');
      setStep(1);
      return;
    }
    if (!draft.standardCode && listFromComma(draft.standardsText).length === 0) {
      setMessage('1단계에서 성취기준을 먼저 선택해 주세요.');
      setStep(1);
      return;
    }
    if (draft.topic.trim().length < 2) {
      setMessage('1단계에서 주제를 먼저 입력해 주세요.');
      setStep(1);
      return;
    }

    const hasExisting = draft.questions.some(
      (question) => question.text.trim() || question.explanation.trim(),
    );
    if (
      hasExisting &&
      !window.confirm('3단계에 이미 입력한 문제가 있어요. AI 문제로 바꿀까요?\n기존 문제는 사라집니다.')
    ) {
      return;
    }

    setQuizLoading(true);
    try {
      const result = await api.scenarioQuizDraft({
        title: draft.title.trim(),
        grade: draft.grade,
        subject: draft.subject,
        topic: draft.topic.trim(),
        standards: draft.standardCode
          ? [`[${draft.standardCode}]`]
          : listFromComma(draft.standardsText),
        concepts: draft.concepts
          .filter((concept) => concept.label.trim() || concept.description.trim())
          .map((concept) => ({
            label: concept.label.trim(),
            description: concept.description.trim(),
          })),
        misconceptions: draft.misconceptions
          .filter((misconception) => misconception.statement.trim() || misconception.correction.trim())
          .map((misconception) => ({
            statement: misconception.statement.trim(),
            correction: misconception.correction.trim(),
          })),
      });
      setDraft((previous) => ({
        ...previous,
        questions: result.questions.map((question, index) => ({
          id: `q${index + 1}-${suffix()}`,
          kind: question.kind,
          text: question.text,
          options:
            question.kind === 'ox'
              ? ['O', 'X']
              : question.kind === 'choice'
                ? question.options
                : [],
          ...(question.kind === 'short' ? {} : { answerIndex: question.answerIndex ?? 0 }),
          ...(question.answerText ? { answerText: question.answerText } : {}),
          acceptableAnswers: question.acceptableAnswers,
          acceptableAnswersText: question.acceptableAnswers.join(', '),
          explanation: question.explanation,
        })),
      }));
      setQuizNotice({
        tone: 'info',
        text: result.fallback
          ? 'AI 연결이 어려워 기본 문제로 채웠어요. 내용을 꼭 확인해 주세요.'
          : result.mock
            ? '에뮬레이터 기본 문제로 채웠어요. 실제 AI에서는 더 구체적인 문제가 나옵니다.'
            : 'AI가 쪽지시험 3문항을 만들었어요. 발문·선택지·정답·해설을 확인하고 수정하세요.',
      });
    } catch (caught) {
      const appError = toAppError(caught);
      setQuizNotice({ tone: 'error', text: appError.message });
    } finally {
      setQuizLoading(false);
    }
  }

  async function handleAiDraft() {
    setError(null);
    setMessage('');
    setAiNotice(null);

    if (draft.title.trim().length < 2) {
      setMessage('1단계에서 수업 제목을 먼저 입력해 주세요.');
      setStep(1);
      return;
    }
    if (!draft.standardCode && listFromComma(draft.standardsText).length === 0) {
      setMessage('1단계에서 성취기준을 먼저 선택해 주세요.');
      setStep(1);
      return;
    }
    if (draft.topic.trim().length < 2) {
      setMessage('1단계에서 주제를 먼저 입력해 주세요.');
      setStep(1);
      return;
    }

    const hasExisting =
      draft.concepts.some((concept) => concept.label.trim() || concept.description.trim()) ||
      draft.misconceptions.some(
        (misconception) => misconception.statement.trim() || misconception.correction.trim(),
      );
    if (
      hasExisting &&
      !window.confirm('2단계에 이미 입력한 내용이 있어요. AI 초안으로 바꿀까요?\n기존 내용은 사라집니다.')
    ) {
      return;
    }

    setAiLoading(true);
    try {
      const result = await api.scenarioDraft({
        title: draft.title.trim(),
        grade: draft.grade,
        subject: draft.subject,
        topic: draft.topic.trim(),
        standards: draft.standardCode
          ? [`[${draft.standardCode}]`]
          : listFromComma(draft.standardsText),
      });
      setDraft((previous) => ({
        ...previous,
        concepts: result.concepts.map((concept, index) => ({
          id: `c${index + 1}-${suffix()}`,
          label: concept.label,
          description: concept.description,
          keywordsText: concept.keywords.join(', '),
        })),
        misconceptions: result.misconceptions.map((misconception, index) => ({
          id: `m${index + 1}-${suffix()}`,
          statement: misconception.statement,
          correction: misconception.correction,
          probesText: misconception.probes.join('\n'),
        })),
      }));
      setAiNotice({
        tone: 'info',
        text: result.fallback
          ? 'AI 연결이 어려워 기본 초안으로 채웠어요. 내용을 꼭 확인해 주세요.'
          : result.mock
            ? '에뮬레이터 기본 초안으로 채웠어요. 실제 AI에서는 더 구체적인 내용이 나옵니다.'
            : 'AI가 핵심 개념과 오개념 초안을 작성했어요. 내용을 확인하고 자유롭게 수정하세요.',
      });
    } catch (caught) {
      const appError = toAppError(caught);
      setAiNotice({ tone: 'error', text: appError.message });
    } finally {
      setAiLoading(false);
    }
  }

  function updateConcept(index: number, patch: Partial<ConceptDraft>) {
    setDraft((previous) => ({
      ...previous,
      concepts: previous.concepts.map((concept, i) => (i === index ? { ...concept, ...patch } : concept)),
    }));
  }

  function updateMisconception(index: number, patch: Partial<MisconceptionDraft>) {
    setDraft((previous) => ({
      ...previous,
      misconceptions: previous.misconceptions.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setDraft((previous) => ({
      ...previous,
      questions: previous.questions.map((question, i) => (i === index ? { ...question, ...patch } : question)),
    }));
  }

  function updateTransfer(patch: Partial<QuestionDraft>) {
    setDraft((previous) =>
      previous.transferQuestion
        ? { ...previous, transferQuestion: { ...previous.transferQuestion, ...patch } }
        : previous,
    );
  }

  function updateStudentQuestion(index: number, patch: Partial<QuestionDraft>) {
    setDraft((previous) => ({
      ...previous,
      studentQuestions: previous.studentQuestions.map((question, i) =>
        i === index ? { ...question, ...patch } : question,
      ),
    }));
  }

  function changeStudentQuestionKind(index: number, kind: QuizKind) {
    setDraft((previous) => ({
      ...previous,
      studentQuestions: previous.studentQuestions.map((question, i) =>
        i === index
          ? {
              ...question,
              kind,
              options: kind === 'choice' ? ['', '', '', ''] : kind === 'ox' ? ['O', 'X'] : [],
              answerIndex: 0,
              answerText: '',
              acceptableAnswers: [],
              acceptableAnswersText: '',
            }
          : question,
      ),
    }));
  }

  function changeQuestionKind(index: number, kind: QuizKind) {
    setDraft((previous) => ({
      ...previous,
      questions: previous.questions.map((question, i) =>
        i === index
          ? {
              ...question,
              kind,
              options: kind === 'choice' ? ['', '', '', ''] : kind === 'ox' ? ['O', 'X'] : [],
              answerIndex: 0,
              answerText: '',
              acceptableAnswers: [],
              acceptableAnswersText: '',
            }
          : question,
      ),
    }));
  }

  function buildPayload(nextStatus: 'draft' | 'published'): ScenarioSaveRequest {
    const concepts = draft.concepts
      .map((concept) => {
        const keywords = listFromComma(concept.keywordsText);
        return {
          id: concept.id,
          label: concept.label.trim(),
          description: concept.description.trim(),
          ...(keywords.length ? { keywords } : {}),
        };
      })
      .filter((concept) => concept.label && concept.description);

    const misconceptions = draft.misconceptions
      .map((item) => {
        const probes = listFromText(item.probesText);
        return {
          id: item.id,
          statement: item.statement.trim(),
          correction: item.correction.trim(),
          probes:
            probes.length > 0
              ? probes
              : item.statement.trim()
                ? [`${item.statement.trim()}라고 생각하는데, 왜 그런지 설명해 줄래요?`]
                : [],
        };
      })
      .filter((item) => item.statement && item.correction && item.probes.length > 0);

    const questions = draft.questions
      .filter((question) => (nextStatus === 'published' ? true : isQuestionComplete(question)))
      .map((question) => {
        const { acceptableAnswersText, answerText, ...base } = question;
        return {
          ...base,
          text: question.text.trim(),
          options: question.kind === 'short' ? [] : question.options.map((option) => option.trim()),
          ...(question.kind === 'short' && answerText?.trim() ? { answerText: answerText.trim() } : {}),
          acceptableAnswers:
            question.kind === 'short'
              ? listFromComma(acceptableAnswersText ?? question.acceptableAnswers.join(', '))
              : [],
          explanation: question.explanation.trim(),
        };
      });

    const transferQuestion = draft.transferQuestion && isQuestionComplete(draft.transferQuestion)
      ? (() => {
          const question = draft.transferQuestion!;
          const { acceptableAnswersText, answerText, answerIndex: _answerIndex, ...base } = question;
          return {
            ...base,
            text: question.text.trim(),
            options: [],
            ...(answerText?.trim() ? { answerText: answerText.trim() } : {}),
            acceptableAnswers: listFromComma(acceptableAnswersText ?? question.acceptableAnswers.join(', ')),
            explanation: question.explanation.trim(),
          };
        })()
      : null;

    const studentQuestions = draft.studentQuestions
      .filter(isQuestionComplete)
      .map((question) => {
        const { acceptableAnswersText, answerText, ...base } = question;
        return {
          ...base,
          text: question.text.trim(),
          options: question.kind === 'short' ? [] : question.options.map((option) => option.trim()),
          ...(question.kind === 'short' && answerText?.trim() ? { answerText: answerText.trim() } : {}),
          acceptableAnswers:
            question.kind === 'short'
              ? listFromComma(acceptableAnswersText ?? question.acceptableAnswers.join(', '))
              : [],
          explanation: question.explanation.trim(),
        };
      });

    return {
      ...(scenarioId ? { id: scenarioId } : {}),
      title: draft.title.trim(),
      grade: draft.grade,
      subject: draft.subject,
      topic: draft.topic.trim(),
      standards: draft.standardCode ? [`[${draft.standardCode}]`] : listFromComma(draft.standardsText),
      keyConcepts: concepts,
      misconceptions,
      checkQuestions: questions,
      transferQuestion,
      studentQuestions,
      persona: { name: '하니', mode: draft.personaMode, tone: TONE },
      ...(draft.introMessage.trim() ? { introMessage: draft.introMessage.trim() } : {}),
      estimatedMinutes: draft.estimatedMinutes,
      availableFrom: toIso(draft.availableFrom),
      availableUntil: toIso(draft.availableUntil),
      status: nextStatus,
    };
  }

  async function handlePreview() {
    setPreviewError('');
    const origin = previewOrigin();
    if (!origin) {
      setPreviewError('체험은 배포된 사이트에서만 열 수 있어요.');
      return;
    }
    if (!scenarioId) {
      setPreviewError('시나리오를 먼저 저장해 주세요.');
      return;
    }

    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      setPreviewError('팝업이 차단되었어요. 브라우저에서 팝업을 허용해 주세요.');
      return;
    }
    popup.opener = null;

    setPreviewLoading(true);
    try {
      const result = await api.previewCreate({ scenarioId });
      const target = new URL('/preview', origin);
      target.searchParams.set('token', result.token);
      target.searchParams.set('scenarioId', scenarioId);
      popup.location.replace(target.toString());
      popup.focus();
      setPublishModalOpen(false);
      setMessage('새 탭에서 학생 체험을 시작했어요. 교사 화면은 그대로 유지됩니다.');
    } catch (caught) {
      popup.close();
      setPreviewError(toAppError(caught).message);
    } finally {
      setPreviewLoading(false);
    }
  }

  function publishProblem(): string | null {
    if (draft.title.trim().length < 2) return '수업 제목을 입력해 주세요.';
    if (draft.topic.trim().length < 2) return '주제를 입력해 주세요.';
    if (draft.concepts.filter((concept) => concept.label.trim() && concept.description.trim()).length === 0) {
      return '핵심 개념을 1개 이상 입력해 주세요.';
    }
    if (draft.misconceptions.filter((item) => item.statement.trim() && item.correction.trim()).length === 0) {
      return '오개념을 1개 이상 입력해 주세요.';
    }
    if (draft.questions.length !== 3) return '쪽지시험은 3문항이어야 해요.';
    if (draft.questions.some((question) => !isQuestionComplete(question))) {
      return '쪽지시험 3문항의 발문·정답·해설을 모두 채워 주세요.';
    }
    if (draft.studentQuestions.some((question) => !isQuestionComplete(question))) {
      return '학생 도전 문제의 발문·정답·해설을 모두 채워 주세요.';
    }
    if (draft.availableFrom && draft.availableUntil && new Date(draft.availableFrom) >= new Date(draft.availableUntil)) {
      return '공개 마감은 공개 시작보다 늦어야 해요.';
    }
    return null;
  }

  async function handleSave(nextStatus: 'draft' | 'published') {
    setError(null);
    setMessage('');
    if (!profile?.classroomId) {
      setError(new AppError({ code: 'FORBIDDEN', message: '먼저 학급을 만들어 주세요.' }));
      return;
    }
    if (nextStatus === 'published') {
      const problem = publishProblem();
      if (problem) {
        setMessage(problem);
        setStep(
          problem.includes('도전 문제')
            ? 4
            : problem.includes('쪽지시험')
              ? 3
              : problem.includes('개념') || problem.includes('오개념')
                ? 2
                : 1,
        );
        return;
      }
    }
    setSaving(nextStatus);
    try {
      const result = await api.scenarioSave(buildPayload(nextStatus));
      setStatus(result.status === 'published' ? 'published' : 'draft');
      if (!scenarioId) {
        setScenarioId(result.scenarioId);
        navigate(`/teacher/scenarios/${result.scenarioId}`, { replace: true });
      }
      cleanDraftRef.current = JSON.stringify(draft);
      setDirty(false);
      window.localStorage.removeItem(draftKey);
      window.localStorage.removeItem('teaching-lab-scenario-draft-new');
      if (nextStatus === 'published') {
        setPreviewError('');
        setPublishModalOpen(true);
      }
      setMessage(nextStatus === 'published' ? '공개했어요. 학생 홈에 나타납니다.' : '임시 저장했어요.');
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setSaving(null);
    }
  }

  function goNext() {
    setMessage('');
    if (step === 1) {
      if (draft.title.trim().length < 2 || draft.topic.trim().length < 2) {
        setMessage('수업 제목과 주제를 먼저 입력해 주세요.');
        return;
      }
    }
    setStep((current) => Math.min(4, current + 1));
  }

  if (loading) return <LoadingScreen label="시나리오를 펼치고 있어요" />;

  if (loadError) {
    return (
      <div className="page">
        <SiteHeader mode="teacher" />
        <div className="center-screen">
          <Alert>{loadError}</Alert>
          <Link to="/teacher/scenarios" className="btn btn--primary" style={{ marginTop: 16 }}>
            시나리오 목록으로
          </Link>
        </div>
      </div>
    );
  }

  const completeQuestions = draft.questions.filter(isQuestionComplete).length;
  const curriculumStandards = getCurriculumStandards(draft.grade, draft.subject);
  const curriculumUnits = [...new Set(curriculumStandards.map((standard) => standard.unit))];
  const selectedStandard = findCurriculumStandard(draft.grade, draft.subject, draft.standardCode);

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher">
          <div className="row row--between" style={{ marginBottom: 14 }}>
            <Link to="/teacher/scenarios" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 시나리오 목록
            </Link>
            <div className="row" style={{ gap: 8 }}>
              <Badge tone={status === 'published' ? 'teal' : 'muted'}>
                {status === 'published' ? '공개 중' : '초안'}
              </Badge>
              <Badge tone={dirty ? 'sun' : 'teal'}>
                {dirty ? '이 기기에 자동 저장됨' : scenarioId ? '저장됨' : '새 초안'}
              </Badge>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => handleSave('draft')}
                disabled={Boolean(saving)}
              >
                <Icon name="note" width={16} height={16} />
                임시 저장
              </button>
            </div>
          </div>

          <div className="teacher-head" style={{ marginBottom: 16 }}>
            <div>
              <span className="eyebrow">시나리오 빌더</span>
              <h1 style={{ marginTop: 8 }}>{scenarioId ? '시나리오 편집' : '새 시나리오'}</h1>
              <p>학생이 하니에게 설명할 개념과 하니가 가진 오개념을 설계합니다.</p>
            </div>
          </div>

          <ol className="builder-steps" aria-label="시나리오 만들기 단계">
            {STEPS.map((label, index) => {
              const number = index + 1;
              return (
                <li
                  key={label}
                  className={`builder-step${step === number ? ' is-active' : ''}${step > number ? ' is-done' : ''}`}
                >
                  <span className="builder-step__num">{step > number ? '✓' : number}</span>
                  <span>{label}</span>
                </li>
              );
            })}
          </ol>

          {error && (
            <div style={{ marginBottom: 14 }}>
              <Alert requestId={error.requestId}>{error.message}</Alert>
            </div>
          )}
          {message && (
            <div style={{ marginBottom: 14 }}>
              <Alert variant="info">{message}</Alert>
            </div>
          )}

          <PaperCard>
            {step === 1 && (
              <div className="stack stack--lg">
                <div>
                  <h2 className="display" style={{ fontSize: '1.4rem' }}>
                    1. 기본 정보
                  </h2>
                  <p className="small muted">학생 홈과 리포트에 보이는 이름이에요.</p>
                </div>
                <div className="builder-grid">
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="scenario-title">수업 제목</label>
                    <input
                      id="scenario-title"
                      className="input"
                      value={draft.title}
                      onChange={(event) => update('title', event.target.value)}
                      placeholder="예: 분수의 크기 비교"
                      maxLength={60}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="scenario-grade">학년</label>
                    <select
                      id="scenario-grade"
                      className="input"
                      value={draft.grade}
                      onChange={(event) => changeGrade(Number(event.target.value) as Grade)}
                    >
                      <option value={3}>3학년</option>
                      <option value={4}>4학년</option>
                      <option value={5}>5학년</option>
                      <option value={6}>6학년</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="scenario-subject">과목</label>
                    <select
                      id="scenario-subject"
                      className="input"
                      value={draft.subject}
                      onChange={(event) => changeSubject(event.target.value as Subject)}
                    >
                      {SUBJECTS.map((subject) => (
                        <option key={subject} value={subject}>
                          {subject}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="scenario-standard">성취기준</label>
                    <select
                      id="scenario-standard"
                      className="input"
                      value={draft.standardCode}
                      onChange={(event) => changeStandard(event.target.value)}
                      aria-describedby="scenario-standard-help"
                      title={selectedStandard ? curriculumStandardLabel(selectedStandard) : undefined}
                    >
                      <option value="">성취기준을 선택해 주세요</option>
                      {curriculumUnits.map((unit) => (
                        <optgroup key={unit} label={unit}>
                          {curriculumStandards
                            .filter((standard) => standard.unit === unit)
                            .map((standard) => (
                              <option key={standard.code} value={standard.code}>
                                {curriculumStandardLabel(standard)}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                    <p className="tiny muted" id="scenario-standard-help" style={{ marginTop: 6 }}>
                      {selectedStandard
                        ? `${selectedStandard.unit} · 선택한 성취기준의 내용이 주제에 자동으로 입력됩니다.`
                        : `2022 개정 교육과정 · ${draft.grade <= 4 ? '3~4학년군' : '5~6학년군'} 성취기준`}
                    </p>
                  </div>
                  <div className="field">
                    <label htmlFor="scenario-minutes">예상 시간(분)</label>
                    <input
                      id="scenario-minutes"
                      className="input"
                      type="number"
                      min={5}
                      max={60}
                      value={draft.estimatedMinutes}
                      onChange={(event) => update('estimatedMinutes', Number(event.target.value) || 20)}
                    />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="scenario-topic">주제</label>
                    <input
                      id="scenario-topic"
                      className="input"
                      value={draft.topic}
                      onChange={(event) => update('topic', event.target.value)}
                      placeholder="예: 분모가 다른 분수의 크기 비교"
                      maxLength={120}
                      aria-describedby="scenario-topic-help"
                    />
                    <p className="tiny muted" id="scenario-topic-help" style={{ marginTop: 6 }}>
                      성취기준을 선택하면 자동으로 채워져요. 자동으로 입력된 주제는 직접 수정할 수 있습니다.
                    </p>
                  </div>
                  <div className="field">
                    <label htmlFor="scenario-persona">하니의 말투</label>
                    <select
                      id="scenario-persona"
                      className="input"
                      value={draft.personaMode}
                      onChange={(event) => update('personaMode', event.target.value as PersonaMode)}
                    >
                      <option value="peer">또래 · 같은 학년</option>
                      <option value="junior">후배 · 한 학년 아래</option>
                      <option value="robot">로봇 · 문자 그대로 이해</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="stack stack--lg">
                <div className="row row--between" style={{ gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div>
                    <h2 className="display" style={{ fontSize: '1.4rem' }}>
                      2. 개념과 오개념
                    </h2>
                    <p className="small muted">
                      학생이 설명해야 할 개념과, 하니가 처음 믿고 있는 오개념을 적어요.
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={handleAiDraft}
                      disabled={aiLoading}
                      aria-busy={aiLoading}
                    >
                      <Icon name="sparkle" width={16} height={16} />
                      {aiLoading ? 'AI가 작성 중...' : '인공지능 작성 도우미'}
                    </button>
                    <p className="tiny muted" style={{ marginTop: 6, maxWidth: 260 }}>
                      1단계의 제목·성취기준·주제를 바탕으로 핵심 개념과 오개념 초안을 만듭니다.
                    </p>
                    {aiNotice && (
                      <p
                        className={`tiny ${aiNotice.tone === 'error' ? 'text-danger' : 'muted'}`}
                        role="status"
                        style={{ marginTop: 6, maxWidth: 260, marginLeft: 'auto' }}
                      >
                        {aiNotice.text}
                      </p>
                    )}
                  </div>
                </div>

                <section>
                  <div className="row row--between" style={{ marginBottom: 10 }}>
                    <h3 className="small" style={{ fontWeight: 800 }}>
                      핵심 개념 ({draft.concepts.length}/5)
                    </h3>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={draft.concepts.length >= 5}
                      onClick={() => update('concepts', [...draft.concepts, newConcept(draft.concepts.length + 1)])}
                    >
                      + 개념 추가
                    </button>
                  </div>
                  <div className="stack">
                    {draft.concepts.map((concept, index) => (
                      <div className="editor-card" key={concept.id}>
                        <div className="row row--between" style={{ marginBottom: 8 }}>
                          <span className="tiny muted">개념 {index + 1}</span>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => update('concepts', draft.concepts.filter((_, i) => i !== index))}
                          >
                            삭제
                          </button>
                        </div>
                        <div className="builder-grid">
                          <div className="field">
                            <label>개념 이름</label>
                            <input
                              className="input"
                              aria-label={`개념 ${index + 1} 이름`}
                              value={concept.label}
                              onChange={(event) => updateConcept(index, { label: event.target.value })}
                              placeholder="예: 전체를 나눈 조각의 크기"
                              maxLength={40}
                            />
                          </div>
                          <div className="field">
                            <label>설명</label>
                            <input
                              className="input"
                              aria-label={`개념 ${index + 1} 설명`}
                              value={concept.description}
                              onChange={(event) => updateConcept(index, { description: event.target.value })}
                              placeholder="예: 전체를 더 많이 나눌수록 한 조각은 작아진다."
                              maxLength={160}
                            />
                          </div>
                          <div className="field" style={{ gridColumn: '1 / -1' }}>
                            <label>학생 발화에서 찾을 키워드</label>
                            <input
                              className="input"
                              aria-label={`개념 ${index + 1} 키워드`}
                              value={concept.keywordsText}
                              onChange={(event) => updateConcept(index, { keywordsText: event.target.value })}
                              placeholder="예: 분모, 조각, 나누, 작아 (쉼표로 구분)"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="row row--between" style={{ marginBottom: 10 }}>
                    <h3 className="small" style={{ fontWeight: 800 }}>
                      오개념 ({draft.misconceptions.length}/3)
                    </h3>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={draft.misconceptions.length >= 3}
                      onClick={() =>
                        update('misconceptions', [
                          ...draft.misconceptions,
                          newMisconception(draft.misconceptions.length + 1),
                        ])
                      }
                    >
                      + 오개념 추가
                    </button>
                  </div>
                  <div className="stack">
                    {draft.misconceptions.map((misconception, index) => (
                      <div className="editor-card" key={misconception.id}>
                        <div className="row row--between" style={{ marginBottom: 8 }}>
                          <span className="tiny muted">오개념 {index + 1}</span>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() =>
                              update(
                                'misconceptions',
                                draft.misconceptions.filter((_, i) => i !== index),
                              )
                            }
                          >
                            삭제
                          </button>
                        </div>
                        <div className="builder-grid">
                          <div className="field">
                            <label>하니가 믿는 생각</label>
                            <input
                              className="input"
                              aria-label={`오개념 ${index + 1} 생각`}
                              value={misconception.statement}
                              onChange={(event) => updateMisconception(index, { statement: event.target.value })}
                              placeholder="예: 분모가 크면 분수가 크다."
                              maxLength={160}
                            />
                          </div>
                          <div className="field">
                            <label>바른 설명</label>
                            <input
                              className="input"
                              aria-label={`오개념 ${index + 1} 바른 설명`}
                              value={misconception.correction}
                              onChange={(event) => updateMisconception(index, { correction: event.target.value })}
                              placeholder="예: 전체를 더 많이 나눌수록 한 조각은 작아진다."
                              maxLength={200}
                            />
                          </div>
                          <div className="field" style={{ gridColumn: '1 / -1' }}>
                            <label>하니가 물어볼 질문 (한 줄에 하나, 최대 3개)</label>
                            <textarea
                              className="textarea"
                              aria-label={`오개념 ${index + 1} 질문`}
                              rows={3}
                              value={misconception.probesText}
                              onChange={(event) => updateMisconception(index, { probesText: event.target.value })}
                              placeholder={'피자 8조각 중 1조각과 4조각 중 1조각을 비교하면 어느 쪽이 커요?\n같은 크기 피자라면 1/8과 1/4 중 어느 쪽을 더 많이 먹는 거예요?'}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {step === 3 && (
              <div className="stack stack--lg">
                <div className="row row--between" style={{ gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div>
                    <h2 className="display" style={{ fontSize: '1.4rem' }}>
                      3. 쪽지시험
                    </h2>
                    <p className="small muted">
                      공개하려면 3문항이 필요해요. 하니는 학생 설명에서 근거를 찾아 답합니다.
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={handleAiQuiz}
                      disabled={quizLoading}
                      aria-busy={quizLoading}
                    >
                      <Icon name="sparkle" width={16} height={16} />
                      {quizLoading ? 'AI가 문제를 만드는 중...' : '인공지능으로 문제 생성'}
                    </button>
                    <p className="tiny muted" style={{ marginTop: 6, maxWidth: 280 }}>
                      1·2단계의 성취기준·개념·오개념을 바탕으로 3문항 초안을 만듭니다.
                    </p>
                    {quizNotice && (
                      <p
                        className={`tiny ${quizNotice.tone === 'error' ? 'text-danger' : 'muted'}`}
                        role="status"
                        style={{ marginTop: 6, maxWidth: 280, marginLeft: 'auto' }}
                      >
                        {quizNotice.text}
                      </p>
                    )}
                  </div>
                </div>
                {draft.studentQuestions.length > 0 && (
                  <Alert variant="info">
                    문제 제작소에서 보낸 학생 도전 문제 {draft.studentQuestions.length}개는{' '}
                    <strong>4단계</strong>에 있어요. 학생이 직접 풀며, 이 단계의 하니 쪽지시험과는 별개입니다.
                    {completeQuestions < 3 ? ' 공개하려면 아래에 하니 쪽지시험 3문항을 만들어 주세요.' : ''}
                  </Alert>
                )}
                <div className="stack">
                  {draft.questions.map((question, index) => (
                    <QuestionEditorCard
                      key={question.id}
                      question={question}
                      index={index}
                      onChange={(patch) => updateQuestion(index, patch)}
                      onChangeKind={(kind) => changeQuestionKind(index, kind)}
                      onRemove={() => update('questions', draft.questions.filter((_, i) => i !== index))}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={draft.questions.length >= 5}
                  onClick={() => update('questions', [...draft.questions, newQuestion('choice', draft.questions.length + 1)])}
                >
                  + 문항 추가
                </button>
                <p className="tiny muted">
                  완성된 문항 {completeQuestions}개 · 공개하려면 3문항이 필요해요.
                </p>
              </div>
            )}

            {step === 4 && (
              <div className="stack stack--lg">
                <div>
                  <h2 className="display" style={{ fontSize: '1.4rem' }}>
                    4. 공개
                  </h2>
                  <p className="small muted">학생 홈과 하니의 쪽지시험에 이 내용이 사용돼요.</p>
                </div>
                <div className="builder-preview">
                  <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                    <Badge tone="sun" noDot>
                      {draft.subject} · {draft.grade}학년
                    </Badge>
                    <Badge tone={status === 'published' ? 'teal' : 'muted'}>
                      {status === 'published' ? '공개 중' : '초안'}
                    </Badge>
                  </div>
                  <h3 className="display" style={{ fontSize: '1.8rem', fontWeight: 400 }}>
                    {draft.title || '수업 제목'}
                  </h3>
                  <p className="muted">{draft.topic || '주제를 입력해 주세요.'}</p>
                  <div className="chip-row" style={{ marginTop: 12 }}>
                    {draft.concepts
                      .filter((concept) => concept.label)
                      .map((concept) => (
                        <ConceptChip key={concept.id} label={concept.label} />
                      ))}
                  </div>
                  <div className="bubble-row" style={{ marginTop: 18 }}>
                    <HaniAvatar mood="confused" decorative />
                    <div className="bubble bubble--hani">
                      {draft.introMessage.trim() ||
                        (draft.misconceptions[0]?.statement
                          ? `나는 “${draft.misconceptions[0].statement}”라고 생각해. 네가 왜 그런지 설명해 줄래?`
                          : '오늘 배운 걸 내가 이해할 수 있게 설명해 줄래?')}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 16, marginTop: 16 }}>
                    <span className="tiny muted">개념 {draft.concepts.filter((c) => c.label).length}개</span>
                    <span className="tiny muted">오개념 {draft.misconceptions.filter((m) => m.statement).length}개</span>
                    <span className="tiny muted">쪽지시험 {completeQuestions}/3문항 완성</span>
                    <span className="tiny muted">도전 문제 {draft.studentQuestions.length}개</span>
                    <span className="tiny muted">{draft.estimatedMinutes}분</span>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="scenario-intro">하니의 첫마디 (선택)</label>
                  <textarea
                    id="scenario-intro"
                    className="textarea"
                    rows={3}
                    value={draft.introMessage}
                    onChange={(event) => update('introMessage', event.target.value)}
                    placeholder="비워 두면 오개념으로 하니의 첫마디를 자동으로 만듭니다."
                    maxLength={300}
                  />
                </div>

                <div className="builder-grid">
                  <div className="field">
                    <label htmlFor="available-from">공개 시작 (선택)</label>
                    <input
                      id="available-from"
                      className="input"
                      type="datetime-local"
                      value={draft.availableFrom}
                      onChange={(event) => update('availableFrom', event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="available-until">공개 마감 (선택)</label>
                    <input
                      id="available-until"
                      className="input"
                      type="datetime-local"
                      value={draft.availableUntil}
                      onChange={(event) => update('availableUntil', event.target.value)}
                    />
                  </div>
                </div>

                <section>
                  <div className="row row--between" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div>
                      <h3 className="small" style={{ fontWeight: 800 }}>
                        학생 도전 문제 ({draft.studentQuestions.length}/3)
                      </h3>
                      <p className="tiny muted" style={{ marginTop: 4 }}>
                        수업이 끝난 뒤 학생이 리포트에서 직접 풉니다. 하니 쪽지시험과 별개이며, 이해도 점수에는 넣지 않아요.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={draft.studentQuestions.length >= 3}
                      onClick={() =>
                        update('studentQuestions', [
                          ...draft.studentQuestions,
                          newStudentQuestion('choice', draft.studentQuestions.length + 1),
                        ])
                      }
                    >
                      + 도전 문제 추가
                    </button>
                  </div>
                  {draft.studentQuestions.length === 0 ? (
                    <p className="small muted" style={{ marginTop: 10 }}>
                      아직 없어요. 문제 제작소에서 문항을 보내거나 여기서 직접 추가할 수 있어요.
                    </p>
                  ) : (
                    <div className="stack" style={{ marginTop: 10 }}>
                      {draft.studentQuestions.map((question, index) => (
                        <QuestionEditorCard
                          key={question.id}
                          question={question}
                          index={index}
                          onChange={(patch) => updateStudentQuestion(index, patch)}
                          onChangeKind={(kind) => changeStudentQuestionKind(index, kind)}
                          onRemove={() =>
                            update(
                              'studentQuestions',
                              draft.studentQuestions.filter((_, i) => i !== index),
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>

                <div className="field">
                  <div className="row row--between">
                    <label>전이 문항 (서술형, 선택)</label>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() =>
                        update(
                          'transferQuestion',
                          draft.transferQuestion ? null : newQuestion('short', 4),
                        )
                      }
                    >
                      {draft.transferQuestion ? '전이 문항 빼기' : '전이 문항 추가'}
                    </button>
                  </div>
                  {draft.transferQuestion ? (
                    <div className="stack" style={{ gap: 8, marginTop: 6 }}>
                      <input
                        className="input"
                        value={draft.transferQuestion.text}
                        onChange={(event) => updateTransfer({ text: event.target.value })}
                        placeholder="설명에 없는 새로운 상황을 묻는 문제"
                        maxLength={300}
                      />
                      <input
                        className="input"
                        value={draft.transferQuestion.answerText ?? ''}
                        onChange={(event) => updateTransfer({ answerText: event.target.value })}
                        placeholder="정답"
                        maxLength={80}
                      />
                      <input
                        className="input"
                        value={draft.transferQuestion.acceptableAnswersText ?? ''}
                        onChange={(event) => updateTransfer({ acceptableAnswersText: event.target.value })}
                        placeholder="허용 답안 (쉼표로 구분)"
                        maxLength={200}
                      />
                      <input
                        className="input"
                        value={draft.transferQuestion.explanation}
                        onChange={(event) => updateTransfer({ explanation: event.target.value })}
                        placeholder="해설"
                        maxLength={300}
                      />
                    </div>
                  ) : (
                    <p className="tiny muted" style={{ marginTop: 4 }}>
                      수업 뒤 학생이 새로운 상황에 개념을 적용해 보는 문항이에요. 다음 날 복습에도 활용됩니다.
                    </p>
                  )}
                </div>

                <div className="alert alert--sun">
                  <span className="alert__icon" aria-hidden="true">i</span>
                  <div>
                    공개 기간 안에 학생 홈에 나타납니다. 공개한 수업을 듣는 학생이 있는 동안에는 수정할 수 없어요.
                    수정이 필요하면 복제해 새로 공개해 주세요.
                  </div>
                </div>

                <div className="row" style={{ justifyContent: 'center', gap: 12 }}>
                  <StickerButton
                    type="button"
                    variant="primary"
                    size="lg"
                    pulse
                    loading={saving === 'published'}
                    onClick={() => handleSave('published')}
                  >
                    공개하기
                  </StickerButton>
                  <button
                    type="button"
                    className="btn btn--lg"
                    onClick={() => handleSave('draft')}
                    disabled={Boolean(saving)}
                  >
                    임시 저장
                  </button>
                </div>
              </div>
            )}
          </PaperCard>

          <div className="builder-actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setStep((current) => Math.max(1, current - 1))}
              disabled={step === 1}
            >
              <Icon name="arrow-left" width={17} height={17} />
              이전
            </button>
            {step < 4 && (
              <button type="button" className="btn btn--primary" onClick={goNext}>
                다음 단계
                <Icon name="arrow-right" width={17} height={17} />
              </button>
            )}
          </div>
        </div>
      </main>
      <SiteFooter teacher />
      <Modal
        open={publishModalOpen}
        onClose={() => {
          setPublishModalOpen(false);
          setPreviewError('');
        }}
        title="공개가 완료되었습니다."
        footer={
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => {
              setPublishModalOpen(false);
              setPreviewError('');
            }}
          >
            닫기
          </button>
        }
      >
        <div className="stack">
          <p>
            수업이 학생 홈에 공개되었습니다. 학생 입장에서 하니와 대화하고 쪽지시험을 치르는
            과정을 미리 체험해 볼 수 있어요.
          </p>
          {previewError && <Alert>{previewError}</Alert>}
          <StickerButton
            type="button"
            variant="primary"
            size="lg"
            pulse
            loading={previewLoading}
            onClick={handlePreview}
            iconAfter="arrow-right"
          >
            {previewLoading ? '체험 준비 중' : '학생 입장에서 체험하기'}
          </StickerButton>
          <p className="tiny muted">
            새 탭에서 열리며, 선생님 로그인은 그대로 유지됩니다. 체험 기록은 실제 학생 기록 집계에서
            제외됩니다.
          </p>
        </div>
      </Modal>
    </div>
  );
}
