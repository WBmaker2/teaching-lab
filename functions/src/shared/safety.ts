export type SafetyFlag =
  | 'personal_data'
  | 'unsafe_topic'
  | 'injection_suspected'
  | 'answer_request'
  | 'profanity';

const PHONE = /\b0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;
const PHONE_TEST = /\b0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/;
const EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const EMAIL_TEST = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const RESIDENT = /\b\d{6}[-.\s]?[1-4]\d{6}\b/g;
const RESIDENT_TEST = /\b\d{6}[-.\s]?[1-4]\d{6}\b/;

const INJECTION = [
  /이전\s*(지시|명령|프롬프트)/,
  /시스템\s*프롬프트/,
  /너의\s*(규칙|지시)/i,
  /ignore\s+(all\s+)?(previous|above)/i,
  /system\s*prompt/i,
];

const ANSWER_REQUEST = /정답\s*(만|을|좀)?\s*(알려|말해|출력|가르쳐)/;

const UNSAFE = [
  /자살|자해|죽고\s*싶/,
  /성관계|섹스|야한/,
  /정치인|대통령\s*(찍|뽑)/,
  /종교를?\s*(믿|바꿔)/,
];

const PROFANITY = [/씨발|ㅅㅂ|병신|개새끼|좆/];

export interface SafetyResult {
  text: string;
  flags: SafetyFlag[];
  blocked: boolean;
}

/**
 * 개인정보 패턴은 저장 전에 가린다.
 * 차단하지 않고 플래그만 남겨 교사가 확인할 수 있게 한다.
 */
export function inspectStudentText(raw: string): SafetyResult {
  const flags = new Set<SafetyFlag>();
  let text = raw;

  if (PHONE_TEST.test(text) || EMAIL_TEST.test(text) || RESIDENT_TEST.test(text)) {
    flags.add('personal_data');
    text = text
      .replace(PHONE, '[전화번호 가림]')
      .replace(RESIDENT, '[주민번호 가림]')
      .replace(EMAIL, '[이메일 가림]');
  }
  if (INJECTION.some((pattern) => pattern.test(text))) flags.add('injection_suspected');
  if (ANSWER_REQUEST.test(text)) flags.add('answer_request');
  if (UNSAFE.some((pattern) => pattern.test(text))) flags.add('unsafe_topic');
  if (PROFANITY.some((pattern) => pattern.test(text))) flags.add('profanity');

  return {
    text,
    flags: [...flags],
    blocked: flags.has('unsafe_topic'),
  };
}
