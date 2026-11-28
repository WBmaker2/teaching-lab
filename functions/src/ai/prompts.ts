import type { CheckQuestion, KeyConcept, TeachingScenario, TeachingTurn } from '../../../shared/contracts/teaching';

export function systemPrompt(template: string, scenario: TeachingScenario): string {
  const misconception = scenario.misconceptions[0]?.statement ?? '아직 잘 모르는 것';
  return template
    .replaceAll('{{grade}}', String(scenario.grade))
    .replaceAll('{{subject}}', scenario.subject)
    .replaceAll('{{topic}}', scenario.topic)
    .replaceAll('{{misconception}}', misconception)
    .replaceAll('{{personaMode}}', scenario.persona.mode);
}

export function transcriptOf(turns: Pick<TeachingTurn, 'role' | 'text'>[]): string {
  return turns
    .filter((turn) => turn.role !== 'system')
    .map((turn) => `${turn.role === 'student' ? '학생' : '하니'}: ${turn.text}`)
    .join('\n');
}

export function conceptsForPrompt(concepts: KeyConcept[]): string {
  return concepts.map((concept) => `- ${concept.id}: ${concept.label} — ${concept.description}`).join('\n');
}

export function questionsForPrompt(questions: CheckQuestion[]): string {
  return questions
    .map((question, index) => {
      const options = question.options.length ? `\n   선택지: ${question.options.join(' / ')}` : '';
      return `${index + 1}. (${question.id}, ${question.kind}) ${question.text}${options}`;
    })
    .join('\n');
}

export function studentExplanationBlock(turns: Pick<TeachingTurn, 'role' | 'text'>[]): string {
  const text = turns
    .filter((turn) => turn.role === 'student')
    .map((turn) => turn.text)
    .join('\n');
  return `<학생의_설명>\n${text}\n</학생의_설명>`;
}
