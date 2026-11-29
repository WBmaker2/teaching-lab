import type { CheckQuestion } from '../../../shared/contracts/teaching';

const KIND_LABEL: Record<string, string> = { choice: '4지선다', ox: 'O/X', short: '단답형' };

export function StudentPreChallenge({
  questions,
  answers,
  onChange,
}: {
  questions: CheckQuestion[];
  answers: Record<string, string>;
  onChange: (questionId: string, value: string) => void;
}) {
  if (questions.length === 0) return null;
  return (
    <div className="pre-challenge">
      <div className="pre-challenge__head">
        <div>
          <div className="eyebrow">수업 전 확인</div>
          <strong>지금 알고 있는 만큼만 답해 보세요.</strong>
        </div>
        <span className="tiny muted">수업 후 같은 문제로 성장을 비교해요.</span>
      </div>
      <div className="stack" style={{ gap: 12 }}>
        {questions.map((question, index) => (
          <div className="pre-challenge__question" key={question.id}>
            <div className="row" style={{ gap: 6, marginBottom: 6 }}>
              <span className="pre-challenge__num">{index + 1}</span>
              <span className="tiny muted">{KIND_LABEL[question.kind] ?? '문제'}</span>
            </div>
            <p className="small" style={{ marginBottom: 8 }}>{question.text}</p>
            {question.kind === 'choice' ? (
              <div className="stack" style={{ gap: 4 }}>
                {question.options.map((option) => (
                  <label className="pre-option" key={option}>
                    <input
                      type="radio"
                      name={`pre-${question.id}`}
                      checked={answers[question.id] === option}
                      onChange={() => onChange(question.id, option)}
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            ) : question.kind === 'ox' ? (
              <div className="row" style={{ gap: 8 }}>
                {question.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`btn btn--sm${answers[question.id] === option ? ' btn--primary' : ''}`}
                    onClick={() => onChange(question.id, option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            ) : (
              <input
                className="input"
                value={answers[question.id] ?? ''}
                onChange={(event) => onChange(question.id, event.target.value)}
                placeholder="내 답을 짧게 써 보세요."
                maxLength={500}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
