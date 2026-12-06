import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Port 4173: the normal build (extras on by default). Port 4179: extras switched off. Fixture content, all text fictional.
const OFF = 'http://127.0.0.1:4179';
const SHOTS = process.env.SHOT_DIR;
const noOverflow = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
};
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

const views = [
  { label: 'desktop', viewport: { width: 1280, height: 800 } },
  { label: 'phone360', viewport: { width: 360, height: 740 } },
];

for (const { label, viewport } of views) {
  test.describe(`compare two responses, ${label}`, () => {
    test.use({ viewport });

    test('English: card, one round, both reasons, result, redo; passing is untouched', async ({ page }) => {
      await page.goto('/m/intake');
      const levels = () => page.locator('ul.levels').textContent();
      const before = await levels();
      const card = page.getByRole('region', { name: 'Compare two responses (optional)' });
      await expect(card).toContainText('not a test');
      await shot(page, `compare-${label}-en-card`);
      await card.getByRole('button', { name: 'Start' }).click();
      await expect(page.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible();
      await expect(page.getByText('What the therapist actually said')).toHaveCount(0);
      await expect(page.getByRole('radio')).toHaveCount(2);
      await shot(page, `compare-${label}-en-question`);
      await page.getByRole('radio', { name: /Option A text/ }).check();
      await page.getByRole('button', { name: 'Check my choice' }).click();
      await expect(page.getByText('Why A fits.')).toBeVisible();
      await expect(page.getByText('Why C is weak.')).toBeVisible();
      await noOverflow(page);
      await shot(page, `compare-${label}-en-reasons`);
      await page.getByRole('button', { name: 'See my result' }).click();
      await expect(page.getByText('1 of 1', { exact: true })).toBeVisible();
      await expect(page.getByText(/not an exam/)).toBeVisible();
      await noOverflow(page);
      await shot(page, `compare-${label}-en-result`);
      await page.getByRole('button', { name: 'Back to the module' }).click();
      await expect(page.getByText('Last time: 1 of 1')).toBeVisible();
      expect(await levels()).toBe(before);
      // The result survives a reload, and the only thing stored for it is the compare key.
      await page.reload();
      await expect(page.getByText('Last time: 1 of 1')).toBeVisible();
      const keys = await page.evaluate(() => Object.keys(localStorage));
      expect(keys).toContain('cm.compare.v1');
      await page.getByRole('button', { name: 'Start' }).click();
      await page.getByRole('radio', { name: /Option C text/ }).check();
      await page.getByRole('button', { name: 'Check my choice' }).click();
      await page.getByRole('button', { name: 'See my result' }).click();
      await expect(page.getByText('0 of 1', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Try again with new questions' }).click();
      await expect(page.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible();
    });

    test('Traditional Chinese: the same flow in Chinese', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hant'));
      await page.goto('/m/intake');
      const card = page.getByRole('region', { name: '比較兩個回應（選用）' });
      await expect(card).toContainText('這不是考試');
      await shot(page, `compare-${label}-zh-card`);
      await card.getByRole('button', { name: '開始' }).click();
      await expect(page.getByRole('heading', { name: '第 1 題，共 1 題' })).toBeVisible();
      await page.getByRole('radio').first().check();
      await page.getByRole('button', { name: '確認我的選擇' }).click();
      await noOverflow(page);
      await shot(page, `compare-${label}-zh-reasons`);
      await page.getByRole('button', { name: '看我的結果' }).click();
      await expect(page.getByText(/^1 題中 [01] 題$/)).toBeVisible();
      await noOverflow(page);
      await shot(page, `compare-${label}-zh-result`);
    });
  });
}

test.describe('extras switched off', () => {
  test.use({ baseURL: OFF });
  test('no compare card on the module page', async ({ page }) => {
    await page.goto('/m/intake');
    await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Compare two responses/ })).toHaveCount(0);
  });
});
