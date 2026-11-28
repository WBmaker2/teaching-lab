/**
 * 턴 문서 ID는 `t001-student`, `t001-hani` 형태다.
 * 같은 번호 안에서는 학생 발화가 먼저, 하니 답변이 뒤에 와야 한다.
 * 단순 문자열 정렬은 `hani`가 `student`보다 앞서므로 이 비교자를 쓴다.
 */
export function compareTurnIds(a: string, b: string): number {
  const parse = (id: string): { index: number; order: number } => {
    const match = /^t(\d+)-(student|hani)$/.exec(id);
    if (!match) return { index: Number.MAX_SAFE_INTEGER, order: 0 };
    return { index: Number(match[1]), order: match[2] === 'student' ? 0 : 1 };
  };
  const left = parse(a);
  const right = parse(b);
  if (left.index !== right.index) return left.index - right.index;
  if (left.order !== right.order) return left.order - right.order;
  return a.localeCompare(b);
}
