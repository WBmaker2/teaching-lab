import { describe, expect, it } from 'vitest';
import { applyProjectSettings } from './projectSettings';

describe('applyProjectSettings', () => {
  it('운영과 dev에서 App Check를 켜고 한도를 나눈다', () => {
    const prod: NodeJS.ProcessEnv = { GCLOUD_PROJECT: 'teaching-lab-wbmaker2', TRANSCRIPT_RETENTION_DAYS: '999' };
    const dev: NodeJS.ProcessEnv = { GCLOUD_PROJECT: 'teaching-lab-wbmaker2-dev' };
    applyProjectSettings(prod);
    applyProjectSettings(dev);
    expect(prod).toMatchObject({ ENFORCE_APP_CHECK: '1', GEMINI_MODEL: 'gemini-3.5-flash-lite', TRANSCRIPT_RETENTION_DAYS: '30' });
    expect(dev).toMatchObject({ ENFORCE_APP_CHECK: '1', GEMINI_MODEL: 'gemini-3.5-flash-lite', TRANSCRIPT_RETENTION_DAYS: '7' });
  });

  it('모르는 프로젝트는 건드리지 않는다', () => {
    const env: NodeJS.ProcessEnv = { GCLOUD_PROJECT: 'demo', ENFORCE_APP_CHECK: '0' };
    applyProjectSettings(env);
    expect(env).toEqual({ GCLOUD_PROJECT: 'demo', ENFORCE_APP_CHECK: '0' });
  });
});
