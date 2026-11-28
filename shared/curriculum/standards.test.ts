import { describe, expect, it } from 'vitest';
import {
  ENGLISH_STANDARDS_3_4,
  ENGLISH_STANDARDS_5_6,
  findCurriculumStandard,
  getCurriculumStandards,
  KOREAN_STANDARDS_3_4,
  KOREAN_STANDARDS_5_6,
  MATH_STANDARDS_3_4,
  MATH_STANDARDS_5_6,
  SCIENCE_STANDARDS_3_4,
  SCIENCE_STANDARDS_5_6,
  SOCIAL_STANDARDS_3_4,
  SOCIAL_STANDARDS_5_6,
} from './standards';

describe('2022 개정 교육과정 성취기준', () => {
  it('3·4학년은 3~4학년군 성취기준을 보여 준다', () => {
    expect(getCurriculumStandards(3, '국어')).toBe(KOREAN_STANDARDS_3_4);
    expect(getCurriculumStandards(4, '국어')).toBe(KOREAN_STANDARDS_3_4);
    expect(getCurriculumStandards(3, '수학')).toBe(MATH_STANDARDS_3_4);
    expect(getCurriculumStandards(4, '과학')).toBe(SCIENCE_STANDARDS_3_4);
    expect(KOREAN_STANDARDS_3_4.length).toBe(30);
    expect(MATH_STANDARDS_3_4.length).toBe(47);
  });

  it('5·6학년은 같은 5~6학년군 성취기준을 보여 준다', () => {
    expect(getCurriculumStandards(5, '국어')).toBe(KOREAN_STANDARDS_5_6);
    expect(getCurriculumStandards(6, '국어')).toBe(KOREAN_STANDARDS_5_6);
    expect(getCurriculumStandards(5, '수학')).toBe(MATH_STANDARDS_5_6);
    expect(getCurriculumStandards(6, '과학')).toBe(SCIENCE_STANDARDS_5_6);
    expect(KOREAN_STANDARDS_5_6.length).toBe(34);
    expect(MATH_STANDARDS_5_6.length).toBe(45);
  });

  it('국어·수학·사회·과학·영어 5개 과목을 모두 제공한다', () => {
    expect(getCurriculumStandards(3, '사회')).toBe(SOCIAL_STANDARDS_3_4);
    expect(getCurriculumStandards(4, '영어')).toBe(ENGLISH_STANDARDS_3_4);
    expect(getCurriculumStandards(5, '사회')).toBe(SOCIAL_STANDARDS_5_6);
    expect(getCurriculumStandards(6, '영어')).toBe(ENGLISH_STANDARDS_5_6);
    expect(SOCIAL_STANDARDS_3_4.length).toBe(22);
    expect(SOCIAL_STANDARDS_5_6.length).toBe(27);
    expect(ENGLISH_STANDARDS_3_4.length).toBe(20);
    expect(ENGLISH_STANDARDS_5_6.length).toBe(20);
  });

  it('코드로 성취기준을 찾을 수 있다', () => {
    const standard = findCurriculumStandard(4, '수학', '4수01-10');
    expect(standard?.text).toContain('단위분수');
    expect(findCurriculumStandard(4, '수학', '6수01-07')).toBeUndefined();
    expect(findCurriculumStandard(3, '국어', '4국01-01')?.text).toContain('요약');
    expect(findCurriculumStandard(5, '영어', '6영01-01')?.unit).toBe('이해');
  });

  it('모든 성취기준에 코드·내용·영역이 있고 주제 입력 한도 안에 들어간다', () => {
    const all = [
      ...KOREAN_STANDARDS_3_4,
      ...KOREAN_STANDARDS_5_6,
      ...MATH_STANDARDS_3_4,
      ...MATH_STANDARDS_5_6,
      ...SOCIAL_STANDARDS_3_4,
      ...SOCIAL_STANDARDS_5_6,
      ...SCIENCE_STANDARDS_3_4,
      ...SCIENCE_STANDARDS_5_6,
      ...ENGLISH_STANDARDS_3_4,
      ...ENGLISH_STANDARDS_5_6,
    ];
    for (const standard of all) {
      expect(standard.code.length).toBeGreaterThan(5);
      expect(standard.text.length).toBeGreaterThan(5);
      expect(standard.text.length).toBeLessThanOrEqual(120);
      expect(standard.unit.length).toBeGreaterThan(1);
    }
  });
});
