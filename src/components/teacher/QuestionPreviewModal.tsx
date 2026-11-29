import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/PaperCard';
import { StickerButton } from '../ui/StickerButton';
import { correctAnswerLabel, gradeQuizAnswer } from '../../../shared/scoring';
import type { CheckQuestion } from '../../../shared/contracts/teaching';
import type { QuestionDraft } from '../../../shared/contracts/factory';

const KIND_LABEL: Record<string, string> = { choice: '4지선다', ox: 'O/X', short: '단답형' };

function toCheckQuestion(question: QuestionDraft): CheckQuestion {
  return {
    id: question.id,
    kind: question.kind,
    text: question.text,
    options: question.options,
    answerIndex: question.answerIndex,
    answerText: question.answerText,
    acceptableAnswers: question.acceptableAnswers,
    explanation: question.explanation,
  };
}

export function QuestionPreviewModal({
  open,
  questions,
  onClose,
}: {
  open: boolean;
  questions: QuestionDraft[];
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const allAnswered = questions.every((question) => (answers[question.id] ?? '').trim().length > 0);
  const correctCount = submitted
    ? questions.filter((question) => gradeQuizAnswer(toCheckQuestion(question), answers[question.id] ?? '')).length
    : 0;

  function reset() {
    setAnswers({});
    setSubmitted(false);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="학생처럼 풀어보기"
      className="modal--wide"
      footer={
        submitted ? (
          <>
            <button type="button" className="btn btn--ghost" onClick={reset}>
              다시 풀기
            </button>
            <button type="button" className="btn" onClick={onClose}>
              닫기
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={onClose}>
            닫기
          </button>
        )
      }
    >
      <div className="stack">
        <div className="row row--between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <p className="tiny muted" style={{ margin: 0 }}>
            선생님 체험용이에요. 답안은 저장되지 않습니다.
          </p>
          {submitted && (
            <Badge tone={correctCount === questions.length ? 'teal' : 'sun'}>
              맞힌 문항 {correctCount}/{questions.length}
            </Badge>
          )}
        </div>

        {questions.map((question, index) => {
          const picked = answers[question.id] ?? '';
          const check = toCheckQuestion(question);
          const correct = submitted ? gradeQuizAnswer(check, picked) : null;
          return (
            <div
              key={question.id}
              className={`challenge-card${correct === true ? ' is-correct' : correct === false ? ' is-wrong' : ''}`}
            >
              <div className="challenge-card__head">
                <div>
                  <div className="tiny muted" style={{ marginBottom: 4 }}>
                    {index + 1}번 · {KIND_LABEL[question.kind] ?? '문제'}
                  </div>
                  <p className="challenge-card__question">{question.text}</p>
                </div>
                {correct === true && <Badge tone="teal">정답</Badge>}
                {correct === false && <Badge tone="coral">다시 생각</Badge>}
              </div>

              {(question.kind === 'choice' || question.kind === 'ox') && (
                <div className="quiz-options" role="radiogroup" aria-label={`${index + 1}번 문제 선택지`}>
                  {question.options.map((option, optionIndex) => {
                    const selected = picked === option;
                    const select = () =>
                      setAnswers((previous) => ({ ...previous, [question.id]: option }));
                    return (
                      <label
                        key={`${option}-${optionIndex}`}
                        className={`quiz-option quiz-option--input${selected ? ' is-picked' : ''}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={select}
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={`preview-${question.id}`}
                          value={option}
                          checked={selected}
                          disabled={submitted}
                          onChange={select}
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
                  <label className="sr-only" htmlFor={`preview-${question.id}`}>
                    {index + 1}번 답
                  </label>
                  <input
                    id={`preview-${question.id}`}
                    className="input"
                    value={picked}
                    disabled={submitted}
                    onChange={(event) =>
                      setAnswers((previous) => ({ ...previous, [question.id]: event.target.value }))
                    }
                    placeholder="내 답을 써 보세요."
                    maxLength={80}
                  />
                </div>
              )}

              {submitted && (
                <div className="challenge-card__answer">
                  <strong>정답:</strong> {correctAnswerLabel(check)}
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    {question.explanation}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {!submitted && (
          <div className="row row--between" style={{ gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <span className="tiny muted">
              {allAnswered ? '모두 답했어요. 채점해 볼까요?' : '모든 문제에 답하면 채점할 수 있어요.'}
            </span>
            <StickerButton
              type="button"
              variant="primary"
              pulse={allAnswered}
              disabled={!allAnswered}
              onClick={() => setSubmitted(true)}
              iconAfter="check"
            >
              채점하기
            </StickerButton>
          </div>
        )}

        {submitted && (
          <p className="tiny muted" style={{ textAlign: 'center' }}>
            정답과 해설을 확인한 뒤, 다시 풀거나 닫아 주세요.
          </p>
        )}
      </div>
    </Modal>
  );
}
