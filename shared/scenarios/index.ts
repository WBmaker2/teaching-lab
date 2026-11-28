import fractionSize from './fraction-size.json';
import type { TeachingScenario } from '../contracts/teaching';

export const FRACTION_SIZE_SCENARIO = fractionSize as unknown as TeachingScenario;

export const DEMO_CLASSROOM = {
  id: 'demo-classroom',
  name: '4학년 1반 (데모)',
  code: 'DEMO01',
  grade: 4,
  memberLimit: 40,
  status: 'active',
} as const;

export const SCENARIOS = [FRACTION_SIZE_SCENARIO];
