import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { Modal } from '../../components/ui/Modal';
import { StickerButton } from '../../components/ui/StickerButton';
import { LoadingScreen } from '../../components/routing/Guards';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { csvTimestamp, downloadCsv, downloadJson, type CsvCell } from '../../lib/csv';
import { dateLabel } from '../../lib/profile';
import { QuestionPreviewModal } from '../../components/teacher/QuestionPreviewModal';
import type { QuestionBank, QuestionDraft, QuestionStatus } from '../../../shared/contracts/factory';

type BankWithId = QuestionBank & { id: string };
type QuestionWithId = QuestionDraft & { id: string };

const KIND_LABEL: Record<string, string> = { choice: '4지선다', ox: 'O/X', short: '단답형' };
const STATUS_LABEL: Record<QuestionStatus, string> = {
  draft: '초안',
  needs_review: '검토 필요',
  approved: '승인',
  rejected: '반려',
};
const ISSUE_LABEL: Record<string, string> = {
  outside_source: '지문에 없는 근거',
  duplicate: '중복 의심',
  choice_options_count: '선택지 4개 아님',
  choice_option_length: '선택지 길이',
  choice_options_duplicate: '선택지 중복',
  choice_answer_index: '정답 미지정',
  ox_options: 'O/X 형식',
  ox_answer_index: '정답 미지정',
  short_answer: '정답 없음',
  short_answer_length: '정답 길이',
  text_length: '발문 길이',
  explanation_length: '해설 길이',
};

function difficultyLabel(value: number): string {
  return value === 1 ? '기초' : value === 3 ? '심화' : '기본';
}

function sortQuestions(list: QuestionWithId[]): QuestionWithId[] {
  return [...list].sort((a, b) => a.text.localeCompare(b.text));
}

export function FactoryEditor() {
  const { bankId } = useParams<{ bankId: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [bank, setBank] = useState<BankWithId | null>(null);
  const [questions, setQuestions] = useState<QuestionWithId[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [generating, setGenerating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<'student' | 'hani'>('student');
  const [reloadKey, setReloadKey] = useState(0);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const [approvedNoticeOpen, setApprovedNoticeOpen] = useState(false);
  const [approvedNoticeCount, setApprovedNoticeCount] = useState(0);
  const [approvedNoticeIds, setApprovedNoticeIds] = useState<string[]>([]);
  const [previewIds, setPreviewIds] = useState<string[] | null>(null);

  const [count, setCount] = useState(5);
  const [mix, setMix] = useState({ choice: 5, ox: 0, short: 0 });
  const [difficulty, setDifficulty] = useState({ basic: 3, normal: 1, advanced: 1 });
  const [instructions, setInstructions] = useState('');

  const [editing, setEditing] = useState<QuestionWithId | null>(null);
  const [editText, setEditText] = useState('');
  const [editOptions, setEditOptions] = useState<string[]>([]);
  const [editAnswerIndex, setEditAnswerIndex] = useState(0);
  const [editAnswerText, setEditAnswerText] = useState('');
  const [editAcceptableText, setEditAcceptableText] = useState('');
  const [editExplanation, setEditExplanation] = useState('');
  const [editSourceQuote, setEditSourceQuote] = useState('');
  const [editConceptTags, setEditConceptTags] = useState('');
  const [editMisconceptionTags, setEditMisconceptionTags] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    if (!bankId || !profile?.uid) return;
    let active = true;
    setLoading(true);
    setLoadError('');

    async function load() {
      try {
        const bankSnap = await getDoc(doc(db, 'questionBanks', bankId!));
        if (!active) return;
        if (!bankSnap.exists()) {
          setLoadError('문제 은행을 찾을 수 없어요.');
          return;
        }
        const bankData = { ...(bankSnap.data() as QuestionBank), id: bankSnap.id };
        if (bankData.classroomId !== profile!.classroomId) {
          setLoadError('우리 학급의 문제 은행이 아니에요.');
          return;
        }
        setBank(bankData);
        const snap = await getDocs(collection(db, 'questionBanks', bankData.id, 'questions'));
        if (!active) return;
        setQuestions(sortQuestions(snap.docs.map((item) => ({ ...(item.data() as QuestionDraft), id: item.id }))));
      } catch {
        if (active) setLoadError('문제 은행을 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [bankId, profile?.uid, profile?.classroomId, reloadKey]);

  const mixSum = mix.choice + mix.ox + mix.short;
  const difficultySum = difficulty.basic + difficulty.normal + difficulty.advanced;
  const approved = useMemo(() => questions.filter((question) => question.status === 'approved'), [questions]);
  const quality80 = useMemo(
    () => questions.filter((question) => (question.quality?.overall ?? 0) >= 80 && question.status !== 'approved'),
    [questions],
  );

  function toggleSelected(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = questions.length > 0 && questions.every((question) => selected.has(question.id));
  const selectedCount = questions.filter((question) => selected.has(question.id)).length;
  const someSelected = selectedCount > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  const previewTargetIds = selectedCount > 0 ? [...selected] : questions.map((question) => question.id);
  const previewQuestions = useMemo(
    () =>
      (previewIds ?? [])
        .map((id) => questions.find((question) => question.id === id))
        .filter((question): question is QuestionWithId => Boolean(question)),
    [previewIds, questions],
  );

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(questions.map((question) => question.id)));
    }
  }

  function openPreview(ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    setPreviewIds(unique);
  }

  async function handleGenerate() {
    setError('');
    setMessage('');
    if (!bank) return;
    if (mixSum !== count) {
      setError('문항 수와 유형 합계가 맞지 않아요.');
      return;
    }
    if (difficultySum !== count) {
      setError('문항 수와 난이도 합계가 맞지 않아요.');
      return;
    }
    setGenerating(true);
    try {
      const result = await api.factoryGenerate({
        bankId: bank.id,
        count,
        mix,
        difficulty,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      });
      const mockNote = result.mock ? ' AI 키가 없어 예시 문제로 만들었어요.' : '';
      const rejectedNote = result.rejected.length ? ` (${result.rejected.length}개 제외)` : '';
      setMessage(`문제 ${result.questions.length}개를 만들었어요.${rejectedNote}${mockNote}`);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleQuality() {
    if (!bank) return;
    setError('');
    setMessage('');
    setChecking(true);
    try {
      const result = await api.factoryQuality({ bankId: bank.id });
      setMessage(`품질 검수를 마쳤어요. ${result.updated}문항${result.mock ? ' (예시 점수)' : ''}`);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setChecking(false);
    }
  }

  async function handleStatus(ids: string[], status: 'approved' | 'rejected' | 'draft') {
    if (!bank || ids.length === 0) return;
    setError('');
    setMessage('');
    setReviewing(true);
    try {
      const result = await api.factoryReview({ bankId: bank.id, questionIds: ids, status });
      if (status === 'approved') {
        setApprovedNoticeCount(result.updated);
        setApprovedNoticeIds([...ids]);
        setApprovedNoticeOpen(true);
      } else {
        setMessage(`${result.updated}문항을 ${STATUS_LABEL[status]} 처리했어요.`);
      }
      setSelected(new Set());
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setReviewing(false);
    }
  }

  function openEdit(question: QuestionWithId) {
    setEditing(question);
    setEditText(question.text);
    setEditOptions(question.kind === 'short' ? [] : [...question.options]);
    setEditAnswerIndex(question.answerIndex ?? 0);
    setEditAnswerText(question.answerText ?? '');
    setEditAcceptableText(question.acceptableAnswers.join(', '));
    setEditExplanation(question.explanation);
    setEditSourceQuote(question.sourceQuote);
    setEditConceptTags(question.conceptTags.join(', '));
    setEditMisconceptionTags(question.misconceptionTags.join(', '));
    setEditError('');
  }

  async function saveEdit() {
    if (!bank || !editing) return;
    setSavingEdit(true);
    setEditError('');
    try {
      const acceptable = editAcceptableText.split(',').map((item) => item.trim()).filter(Boolean);
      await api.factoryReview({
        bankId: bank.id,
        questionIds: [editing.id],
        patch: {
          text: editText.trim(),
          options: editing.kind === 'short' ? [] : editOptions.map((option) => option.trim()),
          ...(editing.kind === 'choice' || editing.kind === 'ox' ? { answerIndex: editAnswerIndex } : {}),
          ...(editing.kind === 'short'
            ? { answerText: editAnswerText.trim() || null, acceptableAnswers: acceptable }
            : {}),
          explanation: editExplanation.trim(),
          sourceQuote: editSourceQuote.trim(),
          conceptTags: editConceptTags.split(',').map((item) => item.trim()).filter(Boolean),
          misconceptionTags: editMisconceptionTags.split(',').map((item) => item.trim()).filter(Boolean),
        },
      });
      setEditing(null);
      setMessage('문항을 수정했어요. 품질 검수를 다시 실행해 주세요.');
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setEditError(toAppError(caught).message);
    } finally {
      setSavingEdit(false);
    }
  }

  function exportJson() {
    if (!bank) return;
    if (approved.length === 0) {
      setError('승인한 문항이 없어요. 먼저 문항을 승인해 주세요.');
      return;
    }
    downloadJson(`question-bank-${bank.id}-${csvTimestamp()}.json`, {
      version: 1,
      bankId: bank.id,
      title: bank.title,
      grade: bank.grade,
      subject: bank.subject,
      standards: bank.standards,
      questions: approved.map((question) => ({
        kind: question.kind,
        text: question.text,
        options: question.options,
        answerIndex: question.answerIndex,
        answerText: question.answerText,
        explanation: question.explanation,
        difficulty: question.difficulty,
        conceptTags: question.conceptTags,
        misconceptionTags: question.misconceptionTags,
        sourceQuote: question.sourceQuote,
      })),
    });
  }

  function exportCsv() {
    if (!bank) return;
    if (approved.length === 0) {
      setError('승인한 문항이 없어요. 먼저 문항을 승인해 주세요.');
      return;
    }
    const rows: CsvCell[][] = [
      ['유형', '난이도', '발문', '선택지', '정답', '해설', '개념 태그', '오개념 태그', '출처'],
      ...approved.map((question) => [
        KIND_LABEL[question.kind],
        difficultyLabel(question.difficulty),
        question.text,
        question.options.join(' / '),
        question.kind === 'choice'
          ? question.options[question.answerIndex ?? 0] ?? ''
          : question.kind === 'ox'
            ? question.answerIndex === 0
              ? 'O'
              : 'X'
            : question.answerText ?? question.acceptableAnswers.join(' / '),
        question.explanation,
        question.conceptTags.join(' / '),
        question.misconceptionTags.join(' / '),
        question.sourceQuote,
      ]),
    ];
    downloadCsv(`question-bank-${bank.id}-${csvTimestamp()}.csv`, rows);
  }

  async function sendToScenario() {
    if (!bank) return;
    const ids = [...selected];
    if (ids.length !== 3) {
      setError('시나리오로 보낼 문항 3개를 선택해 주세요.');
      return;
    }
    if (ids.some((id) => !approved.some((question) => question.id === id))) {
      setError('승인한 문항만 시나리오로 보낼 수 있어요.');
      return;
    }
    setError('');
    setMessage('');
    setReviewing(true);
    try {
      const result = await api.factoryToScenario({ bankId: bank.id, questionIds: ids, target });
      navigate(
        target === 'student'
          ? `/teacher/scenarios/${result.scenarioId}?step=3`
          : `/teacher/scenarios/${result.scenarioId}`,
      );
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setReviewing(false);
    }
  }

  if (loading) return <LoadingScreen label="문제 은행을 열고 있어요" />;

  if (loadError || !bank) {
    return (
      <div className="page">
        <SiteHeader mode="teacher" />
        <div className="center-screen">
          <Alert>{loadError || '문제 은행을 열 수 없어요.'}</Alert>
          <Link to="/teacher/factory" className="btn btn--primary" style={{ marginTop: 16 }}>
            문제 제작소로
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher">
          <div className="row row--between" style={{ marginBottom: 14 }}>
            <Link to="/teacher/factory" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 문제 제작소
            </Link>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn--sm" onClick={exportJson}>
                JSON
              </button>
              <button type="button" className="btn btn--sm" onClick={exportCsv}>
                CSV
              </button>
              <StickerButton
                type="button"
                variant="primary"
                size="sm"
                pulse={selected.size === 3}
                loading={reviewing}
                onClick={sendToScenario}
                disabled={selected.size !== 3}
              >
                {target === 'student' ? '학생 도전 문제로 보내기' : '하니 쪽지시험으로 보내기'} ({selected.size}/3)
              </StickerButton>
            </div>
          </div>

          <div className="teacher-head" style={{ marginBottom: 16 }}>
            <div>
              <span className="eyebrow">문제 은행 편집</span>
              <h1 style={{ marginTop: 8 }}>{bank.title}</h1>
              <p>
                {bank.grade}학년 {bank.subject} · {bank.sourceText.length.toLocaleString()}자 · {dateLabel(bank.updatedAt)}
              </p>
            </div>
            <Badge tone={approved.length > 0 ? 'teal' : 'sun'}>
              승인 {approved.length} / 전체 {questions.length}
            </Badge>
          </div>

          {error && (
            <div style={{ marginBottom: 14 }}>
              <Alert>{error}</Alert>
            </div>
          )}
          {message && (
            <div style={{ marginBottom: 14 }}>
              <Alert variant="info">{message}</Alert>
            </div>
          )}

          <div className="factory-layout">
            <PaperCard className="source-panel">
              <div className="row row--between" style={{ marginBottom: 8 }}>
                <h2 className="display" style={{ fontSize: '1.2rem' }}>
                  지문
                </h2>
                <span className="tiny muted">{bank.sourceText.length.toLocaleString()}자</span>
              </div>
              <p className="source-text">{bank.sourceText}</p>
              {bank.standards.length > 0 && (
                <p className="tiny muted" style={{ marginTop: 12 }}>
                  성취기준: {bank.standards.join(', ')}
                </p>
              )}
            </PaperCard>

            <div className="stack">
              <PaperCard className="factory-settings">
                <div className="row row--between" style={{ marginBottom: 10 }}>
                  <h2 className="display" style={{ fontSize: '1.25rem' }}>
                    문제 만들기
                  </h2>
                  <Badge tone="muted" noDot>
                    AI 초안
                  </Badge>
                </div>
                <div className="factory-count-grid">
                  <div className="field">
                    <label className="field-title" htmlFor="factory-count">문항 수</label>
                    <input
                      id="factory-count"
                      className="input factory-count-input"
                      type="number"
                      inputMode="numeric"
                      min={3}
                      max={20}
                      value={count}
                      onChange={(event) => setCount(Number(event.target.value) || 3)}
                    />
                  </div>
                  <div className="field" role="group" aria-label="유형 합계">
                    <span className="field-title">유형 합계</span>
                    <div className="sum-list">
                      <div className="sum-row">
                        <label htmlFor="factory-mix-choice">4지선다</label>
                        <input
                          id="factory-mix-choice"
                          className="input"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          value={mix.choice}
                          onChange={(event) => setMix({ ...mix, choice: Number(event.target.value) || 0 })}
                          aria-label="4지선다 수"
                        />
                      </div>
                      <div className="sum-row">
                        <label htmlFor="factory-mix-ox">O/X 퀴즈</label>
                        <input
                          id="factory-mix-ox"
                          className="input"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          value={mix.ox}
                          onChange={(event) => setMix({ ...mix, ox: Number(event.target.value) || 0 })}
                          aria-label="O/X 퀴즈 수"
                        />
                      </div>
                      <div className="sum-row">
                        <label htmlFor="factory-mix-short">단답형</label>
                        <input
                          id="factory-mix-short"
                          className="input"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          value={mix.short}
                          onChange={(event) => setMix({ ...mix, short: Number(event.target.value) || 0 })}
                          aria-label="단답형 수"
                        />
                      </div>
                    </div>
                    <span className={`field__hint${mixSum !== count ? ' text-danger' : ''}`}>
                      합계 {mixSum}{mixSum !== count ? ` · 문항 수 ${count}와 맞춰 주세요` : ' · 문항 수와 같아요'}
                    </span>
                  </div>
                  <div className="field" role="group" aria-label="난이도 합계">
                    <span className="field-title">난이도 합계</span>
                    <div className="sum-list">
                      <div className="sum-row">
                        <label htmlFor="factory-difficulty-basic">기초</label>
                        <input
                          id="factory-difficulty-basic"
                          className="input"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          value={difficulty.basic}
                          onChange={(event) => setDifficulty({ ...difficulty, basic: Number(event.target.value) || 0 })}
                          aria-label="기초 난이도 수"
                        />
                      </div>
                      <div className="sum-row">
                        <label htmlFor="factory-difficulty-normal">기본</label>
                        <input
                          id="factory-difficulty-normal"
                          className="input"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          value={difficulty.normal}
                          onChange={(event) => setDifficulty({ ...difficulty, normal: Number(event.target.value) || 0 })}
                          aria-label="기본 난이도 수"
                        />
                      </div>
                      <div className="sum-row">
                        <label htmlFor="factory-difficulty-advanced">심화</label>
                        <input
                          id="factory-difficulty-advanced"
                          className="input"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={20}
                          value={difficulty.advanced}
                          onChange={(event) => setDifficulty({ ...difficulty, advanced: Number(event.target.value) || 0 })}
                          aria-label="심화 난이도 수"
                        />
                      </div>
                    </div>
                    <span className={`field__hint${difficultySum !== count ? ' text-danger' : ''}`}>
                      합계 {difficultySum}
                      {difficultySum !== count
                        ? ` · 문항 수 ${count}와 맞춰 주세요`
                        : ' · 문항 수와 같아요'}
                    </span>
                  </div>
                </div>
                <div className="field" style={{ marginTop: 14 }}>
                  <label htmlFor="factory-instructions">교사 추가 지시 (선택)</label>
                  <textarea
                    id="factory-instructions"
                    className="textarea"
                    rows={2}
                    value={instructions}
                    onChange={(event) => setInstructions(event.target.value)}
                    placeholder="예: 실생활 예시를 넣고, 오답에 분모가 크면 크다는 오개념을 반영해 주세요."
                    maxLength={300}
                  />
                </div>
                <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
                  <StickerButton
                    type="button"
                    variant="primary"
                    pulse={questions.length === 0}
                    loading={generating}
                    onClick={handleGenerate}
                  >
                    {generating ? 'AI가 문제를 만드는 중' : '문제 생성'}
                  </StickerButton>
                  <button type="button" className="btn" onClick={handleQuality} disabled={checking || questions.length === 0}>
                    <Icon name="shield" width={16} height={16} />
                    {checking ? '검수 중' : '품질 검수'}
                  </button>
                </div>
              </PaperCard>

              <PaperCard>
                <div className="row row--between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                  <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <h2 className="display" style={{ fontSize: '1.2rem' }}>
                      문항 검수
                    </h2>
                    <label className="inline-radio" style={{ gap: 6 }}>
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAll}
                        disabled={questions.length === 0 || reviewing}
                        aria-label="전체 문항 선택"
                      />
                      전체 선택
                    </label>
                    <span className="tiny muted">
                      {selectedCount}/{questions.length} 선택
                    </span>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={questions.length === 0 || reviewing}
                      onClick={() => openPreview(previewTargetIds)}
                      title={selectedCount > 0 ? '선택한 문항을 학생처럼 풀어봐요' : '전체 문항을 학생처럼 풀어봐요'}
                    >
                      <Icon name="pencil" width={16} height={16} />
                      학생처럼 풀어보기 ({previewTargetIds.length})
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={reviewing || quality80.length === 0}
                      onClick={() => handleStatus(quality80.map((question) => question.id), 'approved')}
                    >
                      품질 80+ 일괄 승인
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={reviewing || selectedCount === 0}
                      onClick={() => handleStatus([...selected], 'approved')}
                    >
                      선택 승인
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={reviewing || selectedCount === 0}
                      onClick={() => handleStatus([...selected], 'rejected')}
                    >
                      선택 반려
                    </button>
                  </div>
                </div>

                <div className="factory-target" role="radiogroup" aria-label="이 문항을 누가 푸나요">
                  <label className={`factory-target__option${target === 'student' ? ' is-active' : ''}`}>
                    <input
                      type="radio"
                      name="factory-target"
                      checked={target === 'student'}
                      onChange={() => setTarget('student')}
                    />
                    <span>
                      <strong>학생이 직접 풀기</strong>
                      <span className="tiny muted">수업이 끝난 뒤 리포트에서 학생이 답해요. (추천)</span>
                    </span>
                  </label>
                  <label className={`factory-target__option${target === 'hani' ? ' is-active' : ''}`}>
                    <input
                      type="radio"
                      name="factory-target"
                      checked={target === 'hani'}
                      onChange={() => setTarget('hani')}
                    />
                    <span>
                      <strong>하니가 풀기</strong>
                      <span className="tiny muted">수업 중 하니의 쪽지시험으로 쓰여요.</span>
                    </span>
                  </label>
                </div>

                {questions.length === 0 ? (
                  <EmptyState
                    icon={<Icon name="note" width={26} height={26} />}
                    title="아직 만든 문항이 없어요"
                  >
                    위의 ‘문제 생성’을 눌러 AI 초안을 만들고, 지문 근거와 품질을 확인해 승인해 주세요.
                  </EmptyState>
                ) : (
                  <div className="question-list">
                    {questions.map((question) => {
                      const quality = question.quality;
                      const issues = question.validation?.issues ?? [];
                      const isSelected = selected.has(question.id);
                      return (
                        <div key={question.id} className={`question-card${isSelected ? ' is-selected' : ''}`}>
                          <div className="row row--between" style={{ alignItems: 'flex-start', gap: 10 }}>
                            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                              <label className="inline-radio" style={{ gap: 6 }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelected(question.id)}
                                  aria-label={`${question.text.slice(0, 20)} 선택`}
                                />
                                선택
                              </label>
                              <Badge tone="muted" noDot>
                                {KIND_LABEL[question.kind]}
                              </Badge>
                              <Badge tone="sun" noDot>
                                {difficultyLabel(question.difficulty)}
                              </Badge>
                              <Badge tone={question.status === 'approved' ? 'teal' : question.status === 'rejected' ? 'coral' : 'sun'}>
                                {STATUS_LABEL[question.status]}
                              </Badge>
                              {quality && (
                                <Badge tone={quality.overall >= 80 ? 'teal' : quality.overall >= 70 ? 'sun' : 'coral'}>
                                  품질 {quality.overall}
                                </Badge>
                              )}
                            </div>
                            <div className="row" style={{ gap: 4 }}>
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => handleStatus([question.id], 'approved')}
                                disabled={reviewing}
                              >
                                승인
                              </button>
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => handleStatus([question.id], 'rejected')}
                                disabled={reviewing}
                              >
                                반려
                              </button>
                              <button type="button" className="link-button" onClick={() => openEdit(question)}>
                                수정
                              </button>
                            </div>
                          </div>

                          <p className="question-card__text">{question.text}</p>
                          {question.options.length > 0 && (
                            <ul className="question-options">
                              {question.options.map((option, optionIndex) => (
                                <li
                                  key={`${option}-${optionIndex}`}
                                  className={question.answerIndex === optionIndex ? 'is-answer' : ''}
                                >
                                  <span className="mono tiny">{String.fromCharCode(65 + optionIndex)}</span>
                                  {option}
                                  {question.answerIndex === optionIndex && <span className="tiny"> 정답</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                          {question.kind === 'short' && (
                            <p className="small">
                              <strong>정답:</strong> {question.answerText || question.acceptableAnswers.join(' / ')}
                            </p>
                          )}
                          {question.sourceQuote && (
                            <div className="question-card__quote">“{question.sourceQuote}”</div>
                          )}
                          {issues.length > 0 && (
                            <div className="question-issues">
                              {issues.map((issue) => (
                                <span key={issue} className="badge badge--coral badge--no-dot">
                                  {ISSUE_LABEL[issue] ?? issue}
                                </span>
                              ))}
                            </div>
                          )}
                          {quality?.suggestedEdits && quality.suggestedEdits.length > 0 && (
                            <p className="tiny muted" style={{ marginTop: 6 }}>
                              제안: {quality.suggestedEdits[0]}
                            </p>
                          )}
                          <p className="tiny muted" style={{ marginTop: 6 }}>
                            해설: {question.explanation}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </PaperCard>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter teacher />

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="문항 수정"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)} disabled={savingEdit}>
              취소
            </button>
            <StickerButton type="button" variant="primary" loading={savingEdit} onClick={saveEdit}>
              저장
            </StickerButton>
          </>
        }
      >
        {editing && (
          <div className="stack">
            {editError && <Alert>{editError}</Alert>}
            <div className="field">
              <label htmlFor="edit-text">발문</label>
              <input
                id="edit-text"
                className="input"
                value={editText}
                onChange={(event) => setEditText(event.target.value)}
                maxLength={300}
              />
            </div>
            {editing.kind === 'choice' && (
              <div className="stack" style={{ gap: 6 }}>
                <span className="small" style={{ fontWeight: 700 }}>
                  선택지와 정답
                </span>
                {editOptions.map((option, index) => (
                  <label key={index} className="option-line">
                    <input
                      type="radio"
                      name="edit-answer"
                      checked={editAnswerIndex === index}
                      onChange={() => setEditAnswerIndex(index)}
                      aria-label={`수정 정답 ${String.fromCharCode(65 + index)}`}
                    />
                    <input
                      className="input"
                      value={option}
                      onChange={(event) => {
                        const next = [...editOptions];
                        next[index] = event.target.value;
                        setEditOptions(next);
                      }}
                      maxLength={80}
                      aria-label={`수정 선택지 ${String.fromCharCode(65 + index)}`}
                    />
                  </label>
                ))}
              </div>
            )}
            {editing.kind === 'ox' && (
              <div className="row" style={{ gap: 18 }}>
                <span className="small" style={{ fontWeight: 700 }}>
                  정답
                </span>
                {['O', 'X'].map((option, index) => (
                  <label key={option} className="inline-radio">
                    <input
                      type="radio"
                      name="edit-answer"
                      checked={editAnswerIndex === index}
                      onChange={() => setEditAnswerIndex(index)}
                    />
                    {option}
                  </label>
                ))}
              </div>
            )}
            {editing.kind === 'short' && (
              <div className="builder-grid">
                <div className="field">
                  <label htmlFor="edit-answer">정답</label>
                  <input
                    id="edit-answer"
                    className="input"
                    value={editAnswerText}
                    onChange={(event) => setEditAnswerText(event.target.value)}
                    maxLength={80}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-acceptable">허용 답안 (쉼표)</label>
                  <input
                    id="edit-acceptable"
                    className="input"
                    value={editAcceptableText}
                    onChange={(event) => setEditAcceptableText(event.target.value)}
                  />
                </div>
              </div>
            )}
            <div className="field">
              <label htmlFor="edit-explanation">해설</label>
              <textarea
                id="edit-explanation"
                className="textarea"
                rows={2}
                value={editExplanation}
                onChange={(event) => setEditExplanation(event.target.value)}
                maxLength={300}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-source">출처 인용</label>
              <textarea
                id="edit-source"
                className="textarea"
                rows={2}
                value={editSourceQuote}
                onChange={(event) => setEditSourceQuote(event.target.value)}
                maxLength={300}
              />
            </div>
            <div className="builder-grid">
              <div className="field">
                <label htmlFor="edit-concepts">개념 태그 (쉼표)</label>
                <input
                  id="edit-concepts"
                  className="input"
                  value={editConceptTags}
                  onChange={(event) => setEditConceptTags(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-misconceptions">오개념 태그 (쉼표)</label>
                <input
                  id="edit-misconceptions"
                  className="input"
                  value={editMisconceptionTags}
                  onChange={(event) => setEditMisconceptionTags(event.target.value)}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={approvedNoticeOpen}
        onClose={() => setApprovedNoticeOpen(false)}
        title="승인이 완료되었습니다."
        footer={
          <button type="button" className="btn" onClick={() => setApprovedNoticeOpen(false)}>
            닫기
          </button>
        }
      >
        <div className="stack">
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <HaniAvatar mood="aha" size="lg" decorative />
            <div>
              <strong className="display" style={{ fontSize: '1.2rem' }}>
                {approvedNoticeCount}문항을 승인했어요.
              </strong>
              <p className="small muted" style={{ marginTop: 4 }}>
                이제 학생 도전 문제나 하니 쪽지시험으로 보낼 수 있어요.
              </p>
            </div>
          </div>
          <StickerButton
            type="button"
            variant="primary"
            size="lg"
            block
            pulse={approvedNoticeCount > 0}
            disabled={approvedNoticeCount === 0}
            onClick={() => {
              setApprovedNoticeOpen(false);
              openPreview(approvedNoticeIds);
            }}
          >
            승인한 문항 학생처럼 풀어보기
          </StickerButton>
        </div>
      </Modal>

      {previewIds && previewQuestions.length > 0 && (
        <QuestionPreviewModal open questions={previewQuestions} onClose={() => setPreviewIds(null)} />
      )}
    </div>
  );
}
