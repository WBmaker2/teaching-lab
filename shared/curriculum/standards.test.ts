import { describe, expect, it } from 'vitest';
import {
  findCurriculumStandard,
  getCurriculumStandards,
  MATH_STANDARDS_3_4,
  MATH_STANDARDS_5_6,
  SCIENCE_STANDARDS_3_4,
  SCIENCE_STANDARDS_5_6,
} from './standards';

describe('2022 개정 교육과정 성취기준', () => {
  it('4학년 수학은 3~4학년군 성취기준을 보여 준다', () => {
    const standards = getCurriculumStandards(4, '수학');
    expect(standards).toBe(MATH_STANDARDS_3_4);
    expect(standards.length).toBe(47);
    expect(standards.some((standard) => standard.code === '4수01-10')).toBe(true);
  });

  it('5·6학년 수학은 같은 5~6학년군 성취기준을 보여 준다', () => {
    expect(getCurriculumStandards(5, '수학')).toBe(MATH_STANDARDS_5_6);
    expect(getCurriculumStandards(6, '수학')).toBe(MATH_STANDARDS_5_6);
    expect(MATH_STANDARDS_5_6.length).toBe(45);
    expect(MATH_STANDARDS_5_6.some((standard) => standard.code === '6수01-07')).toBe(true);
  });

  it('4학년 과학과 5·6학년 과학을 구분한다', () => {
    expect(getCurriculumStandards(4, '과학')).toBe(SCIENCE_STANDARDS_3_4);
    expect(getCurriculumStandards(5, '과학')).toBe(SCIENCE_STANDARDS_5_6);
    expect(getCurriculumStandards(6, '과학')).toBe(SCIENCE_STANDARDS_5_6);
    expect(SCIENCE_STANDARDS_3_4.length).toBe(51);
    expect(SCIENCE_STANDARDS_5_6.length).toBe(51);
  });

  it('코드로 성취기준을 찾을 수 있다', () => {
    const standard = findCurriculumStandard(4, '수학', '4수01-10');
    expect(standard?.text).toContain('단위분수');
    expect(findCurriculumStandard(4, '수학', '6수01-07')).toBeUndefined();
  });

  it('모든 성취기준에 코드·내용·영역이 있고 주제 입력 한도 안에 들어간다', () => {
    const all = [
      ...MATH_STANDARDS_3_4,
      ...MATH_STANDARDS_5_6,
      ...SCIENCE_STANDARDS_3_4,
      ...SCIENCE_STANDARDS_5_6,
    ];
    for (const standard of all) {
      expect(standard.code.length).toBeGreaterThan(5);
      expect(standard.text.length).toBeGreaterThan(5);
      expect(standard.text.length).toBeLessThanOrEqual(120);
      expect(standard.unit.length).toBeGreaterThan(1);
    }
  });
});
