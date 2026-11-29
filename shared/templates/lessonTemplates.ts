import type { LessonTemplate } from '../contracts/teacher';

/**
 * 교사가 바로 내 학급으로 복사할 수 있는 큐레이션 수업 템플릿.
 * 새 템플릿은 성취기준·오개념·문항 품질을 검토한 뒤 여기에 추가한다.
 */
export const LESSON_TEMPLATES: LessonTemplate[] = [
  {
    id: 'template-fraction-size',
    title: '분수의 크기 비교',
    grade: 4,
    subject: '수학',
    topic: '분모가 다른 분수의 크기 비교',
    standards: ['[4수01-11]'],
    description: '전체를 더 많이 나눌수록 한 조각이 작아진다는 원리로 분모가 다른 분수를 비교합니다.',
    estimatedMinutes: 20,
    keyConcepts: [
      {
        id: 'c1',
        label: '전체를 나눈 조각의 크기',
        description: '전체를 더 많이 나눌수록 한 조각은 작아진다.',
        keywords: ['분모', '조각', '나누', '작아', '작은'],
      },
      {
        id: 'c2',
        label: '분자의 뜻',
        description: '분자는 전체 중에서 몇 조각을 가진 것인지 나타낸다.',
        keywords: ['분자', '개수', '몇 개', '가진'],
      },
      {
        id: 'c3',
        label: '같은 전체에서 비교하기',
        description: '크기가 같은 전체를 기준으로 해야 분수를 비교할 수 있다.',
        keywords: ['전체', '같은 크기', '똑같', '한 판'],
      },
    ],
    misconceptions: [
      {
        id: 'm1',
        statement: '분모가 크면 분수가 크다.',
        correction: '전체를 더 많이 나눌수록 한 조각은 작아진다.',
        probes: [
          '피자 8조각 중 1조각과 4조각 중 1조각을 비교하면 어느 쪽이 커요?',
          '같은 크기 피자라면 1/8과 1/4 중 어느 쪽을 더 많이 먹는 거예요?',
        ],
      },
    ],
    checkQuestions: [
      {
        id: 'q1',
        kind: 'choice',
        text: '1/4과 1/8 중 더 큰 수는 무엇일까요?',
        options: ['1/8', '1/4', '같다', '알 수 없다'],
        answerIndex: 1,
        acceptableAnswers: ['1/4'],
        explanation: '전체를 더 많이 나눌수록 한 조각은 작아진다. 그래서 1/4이 1/8보다 크다.',
      },
      {
        id: 'q2',
        kind: 'ox',
        text: '분모가 클수록 한 조각은 작아진다.',
        options: ['O', 'X'],
        answerIndex: 0,
        acceptableAnswers: ['O'],
        explanation: '같은 전체를 더 많은 조각으로 나누면 한 조각의 크기는 작아진다.',
      },
      {
        id: 'q3',
        kind: 'short',
        text: '같은 크기 피자를 5조각으로 나눈 것과 8조각으로 나눈 것 중, 한 조각이 더 큰 쪽은 몇 조각으로 나눈 피자일까요?',
        options: [],
        answerText: '5조각',
        acceptableAnswers: ['5조각', '5조각으로 나눈 피자', '5'],
        explanation: '조각 수가 적을수록 한 조각은 크다.',
      },
    ],
    transferQuestion: {
      id: 't1',
      kind: 'short',
      text: '초콜릿 한 판을 3조각으로 나눈 것과 6조각으로 나눈 것 중, 한 조각이 더 큰 쪽은 어느 쪽일까요? 그 이유도 함께 써 보세요.',
      options: [],
      answerText: '3조각',
      acceptableAnswers: ['3조각', '3조각으로 나눈 것'],
      explanation: '같은 전체를 더 적게 나누면 한 조각이 커진다.',
    },
  },
  {
    id: 'template-korean-main-idea',
    title: '중심 생각을 찾아요',
    grade: 3,
    subject: '국어',
    topic: '문단과 글에서 중심 생각을 파악하고 내용을 간추리기',
    standards: ['[4국02-02]'],
    description: '중심 문장과 뒷받침 문장을 구분하며 글 전체의 중심 생각을 찾습니다.',
    estimatedMinutes: 20,
    keyConcepts: [
      {
        id: 'c1',
        label: '중심 문장',
        description: '문단에서 가장 중요한 생각을 담은 문장이다.',
        keywords: ['중심 문장', '중심문장', '가장 중요', '핵심'],
      },
      {
        id: 'c2',
        label: '뒷받침 문장',
        description: '중심 문장을 자세히 설명하거나 예를 들어 주는 문장이다.',
        keywords: ['뒷받침', '예를', '자세히', '설명'],
      },
      {
        id: 'c3',
        label: '글 전체의 중심 생각',
        description: '여러 문단을 아울러 글쓴이가 가장 전달하고 싶은 생각이다.',
        keywords: ['전체', '글쓴이', '중심 생각', '간추'],
      },
    ],
    misconceptions: [
      {
        id: 'm1',
        statement: '중심 생각은 항상 글의 첫 문장에만 있다.',
        correction: '중심 생각은 첫 문장에 있을 수도 있지만, 중간이나 끝에 있을 수도 있다.',
        probes: [
          '중심 생각이 글의 끝에 있는 경우에는 어떻게 찾을 수 있을까요?',
          '뒷받침 문장만 읽고도 글 전체의 중심 생각을 알 수 있을까요?',
        ],
      },
    ],
    checkQuestions: [
      {
        id: 'q1',
        kind: 'choice',
        text: '문단에서 글쓴이가 가장 전하고 싶은 생각을 담은 문장은 무엇일까요?',
        options: ['중심 문장', '뒷받침 문장', '제목', '날짜'],
        answerIndex: 0,
        acceptableAnswers: ['중심 문장'],
        explanation: '중심 문장은 문단에서 가장 중요한 생각을 담은 문장이다.',
      },
      {
        id: 'q2',
        kind: 'ox',
        text: '중심 생각은 반드시 글의 첫 문장에만 있어야 한다.',
        options: ['O', 'X'],
        answerIndex: 1,
        acceptableAnswers: ['X'],
        explanation: '중심 생각은 글의 처음, 중간, 끝 어디에나 있을 수 있다.',
      },
      {
        id: 'q3',
        kind: 'short',
        text: '중심 문장을 자세히 설명하거나 예를 들어 주는 문장을 무엇이라고 할까요?',
        options: [],
        answerText: '뒷받침 문장',
        acceptableAnswers: ['뒷받침 문장', '뒷받침문장'],
        explanation: '뒷받침 문장은 중심 문장을 더 자세히 설명해 준다.',
      },
    ],
    transferQuestion: {
      id: 't1',
      kind: 'short',
      text: '짧은 글을 읽고, 글쓴이가 가장 전하고 싶은 생각을 한 문장으로 써 보세요.',
      options: [],
      answerText: '글의 중심 생각',
      acceptableAnswers: ['중심 생각', '글쓴이의 생각'],
      explanation: '여러 문장을 아울러 글쓴이가 전하고 싶은 생각을 찾는다.',
    },
  },
  {
    id: 'template-science-plant-life',
    title: '식물은 환경에 어떻게 적응할까요?',
    grade: 4,
    subject: '과학',
    topic: '다양한 환경에 서식하는 식물의 생김새와 생활 방식',
    standards: ['[4과03-02]'],
    description: '사막·연못·숲 등 서로 다른 환경에 사는 식물의 특징을 비교합니다.',
    estimatedMinutes: 20,
    keyConcepts: [
      {
        id: 'c1',
        label: '식물의 생김새',
        description: '잎, 줄기, 뿌리 등의 모양은 사는 환경에 따라 달라진다.',
        keywords: ['잎', '줄기', '뿌리', '생김새', '모양'],
      },
      {
        id: 'c2',
        label: '환경과 생활 방식',
        description: '물, 빛, 온도 등 환경에 맞춰 물을 저장하거나 빛을 많이 받는 방식으로 산다.',
        keywords: ['환경', '물', '빛', '온도', '적응'],
      },
      {
        id: 'c3',
        label: '서식지와 식물의 관계',
        description: '같은 식물도 서식지에 따라 생김새와 사는 방식이 달라질 수 있다.',
        keywords: ['서식지', '사막', '연못', '숲', '관계'],
      },
    ],
    misconceptions: [
      {
        id: 'm1',
        statement: '모든 식물은 어느 환경에서나 똑같이 잘 자란다.',
        correction: '식물마다 물·빛·온도가 맞는 환경이 다르고, 그 환경에 적응한 특징을 가진다.',
        probes: [
          '사막에 사는 선인장과 연못에 사는 식물의 잎 모양은 왜 다를까요?',
          '식물이 사는 곳에 따라 뿌리 모양이 달라지는 이유는 무엇일까요?',
        ],
      },
    ],
    checkQuestions: [
      {
        id: 'q1',
        kind: 'choice',
        text: '식물의 생김새와 생활 방식이 달라지는 가장 큰 이유는 무엇일까요?',
        options: ['사는 환경이 다르기 때문', '이름이 다르기 때문', '키가 다르기 때문', '색깔이 다르기 때문'],
        answerIndex: 0,
        acceptableAnswers: ['사는 환경이 다르기 때문'],
        explanation: '식물은 물·빛·온도 등 환경에 적응하며 생김새와 생활 방식이 달라진다.',
      },
      {
        id: 'q2',
        kind: 'ox',
        text: '모든 식물은 사막에서도 똑같이 잘 자란다.',
        options: ['O', 'X'],
        answerIndex: 1,
        acceptableAnswers: ['X'],
        explanation: '식물마다 알맞은 환경이 다르므로 모든 식물이 사막에서 잘 자라지는 않는다.',
      },
      {
        id: 'q3',
        kind: 'short',
        text: '식물이 사는 곳을 무엇이라고 할까요?',
        options: [],
        answerText: '서식지',
        acceptableAnswers: ['서식지', '사는 곳'],
        explanation: '식물이 사는 곳을 서식지라고 한다.',
      },
    ],
    transferQuestion: {
      id: 't1',
      kind: 'short',
      text: '연못에 사는 식물과 사막에 사는 식물의 잎 모양이 다른 이유를 한 문장으로 설명해 보세요.',
      options: [],
      answerText: '사는 환경에 적응했기 때문',
      acceptableAnswers: ['환경에 적응', '물이 많고 적음', '사는 곳이 달라서'],
      explanation: '식물은 서식지의 물·빛·온도에 맞게 생김새가 달라진다.',
    },
  },
];

export function findLessonTemplate(id: string): LessonTemplate | undefined {
  return LESSON_TEMPLATES.find((template) => template.id === id);
}
