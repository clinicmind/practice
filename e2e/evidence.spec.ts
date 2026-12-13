import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// Port 4173: normal build (extras on by default), local mode. Port 4177: stand-in supervisor backend (all data fictional).
const SUP = 'http://127.0.0.1:4177';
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

/** Ten easy questions, each answered, then answered again a few days later with more criteria ticked. */
async function seedStudent(page: Page, opts: { rich: boolean }) {
  await page.addInitScript((rich) => {
    const day = 86_400_000;
    const ago = (d: number) => new Date(Date.now() - d * day).toISOString();
    const ids = Array.from({ length: 10 }, (_, i) => `intake-e${String(i + 1).padStart(2, '0')}`);
    const attempts: unknown[] = [];
    const resp = (id: string, t: string) => `Fictional ${t} reply to ${id}, long enough to count.`;
    ids.forEach((id, k) => {
      if (!rich && k > 1) return;
      attempts.push({ id: `a${k}`, itemId: id, response: resp(id, 'first'), createdAt: ago(30 - k), criteriaMet: [k % 3 !== 0, k > 3, k > 5] });
      const gap = k < 5 ? 1 : 4; // five questions come back after 1 day, five after 4 days, none after 2 weeks
      attempts.push({ id: `b${k}`, itemId: id, response: resp(id, 'later'), createdAt: ago(30 - k - gap), criteriaMet: [true, k % 2 === 0, k > 2] });
    });
    localStorage.setItem('cm.practice.v1', JSON.stringify({ version: 1, attempts, decisions: [], reflections: [] }));
    if (rich) localStorage.setItem('cm.compare.v1', JSON.stringify({
      'foundations/intake': { correct: 4, total: 5, at: ago(2) },
      'foundations/alliance': { correct: 2, total: 3, at: ago(9) },
    }));
  }, opts.rich);
}

for (const { label, viewport } of views) {
  test.describe(`my progress, ${label}`, () => {
    test.use({ viewport });

    test('English: every measure shows sample sizes; thin data says so', async ({ page }) => {
      await seedStudent(page, { rich: true });
      await page.goto('/');
      await page.getByRole('link', { name: en.evidence.nav }).click();
      await expect(page.getByRole('heading', { level: 1, name: en.evidence.student.heading })).toBeVisible();
      await expect(page.getByRole('img', { name: /first time .* later/ }).first()).toBeVisible();
      await expect(page.getByText(en.evidence.student.starter.soFar(0)).first()).toBeVisible();
      await expect(page.getByText(en.evidence.student.retention.shows)).toBeVisible();
      await noOverflow(page);
      await shot(page, `progress-en-${label}`);
    });

    test('Traditional Chinese', async ({ page }) => {
      await seedStudent(page, { rich: true });
      await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hant'));
      await page.goto('/progress');
      await expect(page.getByRole('heading', { level: 1, name: zhHant.evidence.student.heading })).toBeVisible();
      await expect(page.getByText(zhHant.evidence.student.retention.shows)).toBeVisible();
      await noOverflow(page);
      await shot(page, `progress-zh-${label}`);
    });

    test('a student with very little practice is told what to do next, and sees no chart', async ({ page }) => {
      await seedStudent(page, { rich: false });
      await page.goto('/progress');
      await expect(page.getByText(en.evidence.student.starter.retention(2))).toBeVisible();
      await expect(page.getByRole('img', { name: /first time/ })).toHaveCount(0);
      await noOverflow(page);
      await shot(page, `progress-thin-${label}`);
    });
  });

  test.describe(`class evidence, ${label}`, () => {
    test.use({ viewport, baseURL: SUP });
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup-evidence'));
    });

    test('English panel: class figures, curves, and a summary-only CSV', async ({ page }) => {
      await page.goto('/supervisor');
      const panel = page.getByRole('region', { name: en.evidence.supervisor.heading });
      await expect(panel.getByText(en.evidence.supervisor.participants(7))).toBeVisible();
      await expect(panel.getByRole('img', { name: /median change/ }).first()).toBeVisible();
      await expect(panel.getByText('Student 1')).toHaveCount(0);
      await panel.getByText(en.evidence.supervisor.curves.open).click();
      await expect(panel.getByRole('img', { name: /Class curve/ }).first()).toBeVisible();
      await noOverflow(page);
      await panel.scrollIntoViewIfNeeded();
      await shot(page, `evidence-supervisor-en-${label}`);

      const [dl] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: en.evidence.supervisor.exportButton }).click()]);
      expect(dl.suggestedFilename()).toMatch(/^evidence-summary-\d{4}-\d{2}-\d{2}\.csv$/);
      const { readFileSync } = await import('node:fs');
      const text = readFileSync(await dl.path(), 'utf8');
      expect(text.split('\n')[0]).toBe('metric,group,point,students,samples,enough,q1,median,q3,rate');
      expect(text).not.toMatch(/Student|Alice|Bea|intake|Fictional/);
    });

    test('Traditional Chinese panel', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hant'));
      await page.goto('/supervisor');
      const panel = page.getByRole('region', { name: zhHant.evidence.supervisor.heading });
      await expect(panel.getByText(zhHant.evidence.supervisor.participants(7))).toBeVisible();
      await noOverflow(page);
      await shot(page, `evidence-supervisor-zh-${label}`);
    });
  });
}
