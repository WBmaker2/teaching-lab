import { useState } from 'react';
import { Alert } from '../ui/Alert';
import { Icon } from '../ui/Icon';
import { Badge, PaperCard } from '../ui/PaperCard';
import { StickerButton } from '../ui/StickerButton';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { correctAnswerLabel } from '../../../shared/scoring';
import type { CheckQuestion, StudentChallengeAnswer } from '../../../shared/contracts/teaching';

const KIND_LABEL: Record<string, string> = { choice: '4지선다', ox: 'O/X', short: '단답형' };

interface StudentChallengeProps {
  sessionId: string;
  questions: CheckQuestion[];
  initialAnswers?: StudentChallengeAnswer[];
}

function initialAnswerMap(answers?: StudentChallengeAnswer[]): Record<string, string> {
  return Object.fromEntries((answers ?? []).map((item) => [item.questionId, item.answer]));
}

function initialResultMap(answers?: StudentChallengeAnswer[]): Record<string, boolean> | null {
  if (!answers || answers.length === 0) return null;
  return Object.fromEntries(answers.map((item) => [item.questionId, item.correct]));
}

export function StudentChallenge({ sessionId, questions, initialAnswers }: StudentChallengeProps) {
  const [answers, setAnswers] = useState<Record<string, string>>(() => initialAnswerMap(initialAnswers));
  const [results, setResults] = useState<Record<string, boolean> | null>(() => initialResultMap(initialAnswers));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (questions.length === 0) return null;

  const locked = results !== null;
  const allAnswered = questions.every((question) => (answers[question.id] ?? '').trim().length > 0);
  const correctCount = results ? questions.filter((question) => results[question.id]).length : 0;

  function setAnswer(questionId: string, value: string) {
    setAnswers((previous) => ({ ...previous, [questionId]: value }));
  }

  function reset() {
    setResults(null);
    setError('');
  }

  async function handleSubmit() {
    if (!allAnswered || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await api.saveStudentAnswers({
        sessionId,
        answers: questions.map((question) => ({
          questionId: question.id,
          answer: (answers[question.id] ?? '').trim(),
        })),
      });
      setResults(Object.fromEntries(response.results.map((item) => [item.questionId, item.correct])));
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <PaperCard tint="sun" className="report-section" id="challenge" style={{ marginTop: 18 }}>
      <div className="row row--between" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">도전 문제</div>
          <h2 style={{ marginTop: 6 }}>
            <Icon name="target" />
            내가 직접 풀어 보기
          </h2>
        </div>
        {results ? (
          <Badge tone={correctCount === questions.length ? 'teal' : 'sun'}>
            맞힌 문제 {correctCount}/{questions.length}
          </Badge>
        ) : (
          <Badge tone="sun">총 {questions.length}문항</Badge>
        )}
      </div>
      <p className="tiny muted" style={{ marginTop: 6 }}>
        선생님이 만든 문제를 내가 직접 풉니다. 이 결과는 하니의 이해도 점수와 따로 기록되고, 선생님도 볼 수 있어요.
      </p>

      <div className="stack" style={{ marginTop: 14 }}>
        {questions.map((question, index) => {
          const picked = answers[question.id] ?? '';
          const result = results?.[question.id];
          return (
            <div
              key={question.id}
              className={`challenge-card${result === true ? ' is-correct' : result === false ? ' is-wrong' : ''}`}
            >
              <div className="challenge-card__head">
                <div>
                  <div className="tiny muted" style={{ marginBottom: 4 }}>
                    {index + 1}번 · {KIND_LABEL[question.kind] ?? '문제'}
                  </div>
                  <p className="challenge-card__question">{question.text}</p>
                </div>
                {result === true && <Badge tone="teal">정답</Badge>}
                {result === false && <Badge tone="coral">다시 생각</Badge>}
              </div>

              {(question.kind === 'choice' || question.kind === 'ox') && (
                <div className="quiz-options" role="radiogroup" aria-label={`${index + 1}번 문제 선택지`}>
                  {question.options.map((option, optionIndex) => {
                    const selected = picked === option;
                    return (
                      <label
                        key={`${option}-${optionIndex}`}
                        className={`quiz-option quiz-option--input${selected ? ' is-picked' : ''}`}
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={`challenge-${question.id}`}
                          value={option}
                          checked={selected}
                          disabled={locked}
                          onChange={() => setAnswer(question.id, option)}
                        />
                        <span className="quiz-option__letter" aria-hidden="true">
                          {String.fromCharCode(65 + optionIndex)}
                        </span>
                        <span>{option}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {question.kind === 'short' && (
                <div className="field">
                  <label className="sr-only" htmlFor={`challenge-${question.id}`}>
                    {index + 1}번 답
                  </label>
                  <input
                    id={`challenge-${question.id}`}
                    className="input"
                    value={picked}
                    disabled={locked}
                    onChange={(event) => setAnswer(question.id, event.target.value)}
                    placeholder="내 답을 써 보세요."
                    maxLength={80}
                  />
                </div>
              )}

              {locked && (
                <div className="challenge-card__answer">
                  <strong>정답:</strong> {correctAnswerLabel(question)}
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    {question.explanation}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="row row--between" style={{ marginTop: 14, gap: 10, flexWrap: 'wrap' }}>
        <span className="tiny muted">
          {locked
            ? '답을 고치려면 다시 풀기를 눌러 주세요.'
            : allAnswered
              ? '모두 답했어요. 제출하면 바로 채점돼요.'
              : '모든 문제에 답하면 제출할 수 있어요.'}
        </span>
        {locked ? (
          <button type="button" className="btn" onClick={reset}>
            다시 풀기
          </button>
        ) : (
          <StickerButton
            type="button"
            variant="primary"
            pulse={allAnswered}
            loading={saving}
            disabled={!allAnswered}
            onClick={handleSubmit}
          >
            도전 문제 제출
          </StickerButton>
        )}
      </div>
    </PaperCard>
  );
}
