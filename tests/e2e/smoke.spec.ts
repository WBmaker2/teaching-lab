import { expect, test } from '@playwright/test';

test('landing page renders the teaching lab promise', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('하니의');
  await expect(page.getByRole('link', { name: /학급 코드로 입장/ }).first()).toBeVisible();
});

test('student can open the join form', async ({ page }) => {
  await page.goto('/join');
  await expect(page.getByLabel('학급 코드')).toBeVisible();
  await expect(page.getByLabel('내 별명')).toBeVisible();
  await expect(page.getByRole('button', { name: /수업 입장하기/ })).toBeDisabled();
});

test('privacy page explains data deletion', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: /개인정보 수집·이용 안내/ })).toBeVisible();
  await expect(page.getByText(/내 기록을 지우고 싶어요/)).toBeVisible();
});
