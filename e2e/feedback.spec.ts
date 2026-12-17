import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// Supervisor scoring and the student's Feedback page, on the build that has them switched on (port 4182) with a stand-in
// backend that lives in the page: move around with links, not page.goto, or what was saved is gone. All text is fictional.
const FB = 'http://127.0.0.1:4182';
const SUP_OLD = 'http://127.0.0.1:4177'; // the AI e2e build: switch off, stand-in supervisor backend
const SHOTS = join(process.cwd(), 'docs', 'screenshots', 'supervisor-feedback');
const TAKE_SHOTS = process.env.FEEDBACK_SHOTS === '1';

test.use({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });

const as = (page: Page, user: 'fb-sup' | 'fb-student', locale: 'en' | 'zh-Hant' = 'en') =>
  page.addInitScript(([u, l]) => { sessionStorage.setItem('e2e-fake-user', u!); localStorage.setItem('cm.practice.locale', l!); }, [user, locale]);

async function noSideways(page: Page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
}
async function shot(page: Page, name: string) {
  if (TAKE_SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

test.describe('the build with the switch on', () => {
  test('a supervisor scores a response, saves a draft, releases it, and releases the rest after a confirmation', async ({ page }) => {
    await as(page, 'fb-sup');
    await page.goto(FB + '/supervisor');
    const t = en.feedback;
    // The column that counts what is waiting.
    await expect(page.getByRole('columnheader', { name: t.cohort.colPending })).toBeVisible();
    await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bea' })).toBeVisible();
    await expect(page.getByText(t.supervisor.scoreWordsDraft)).toHaveCount(0); // owner approved the score words 2026-12-17
    const items = page.locator('.attempt-list > li');
    await expect(items).toHaveCount(3);
    const newest = items.nth(0); // intake-e03, already released then edited
    await expect(newest.getByText(t.state.edited)).toBeVisible();
    const middle = items.nth(1); // intake-e02, a draft
    await expect(middle.getByText(t.state.draft)).toBeVisible();
    const oldest = items.nth(2); // intake-e01, released
    await expect(oldest.getByText(t.state.released, { exact: true })).toBeVisible();
    await shot(page, 'supervisor-student-en-1440');

    // Change the draft to a new score and release everything that is ready.
    await middle.getByRole('radio', { name: `4 ${t.score[4]}` }).check();
    await middle.getByRole('button', { name: t.supervisor.saveDraft }).click();
    await expect(middle.getByText(t.supervisor.saved)).toBeVisible();
    await page.getByRole('button', { name: t.supervisor.releaseAll(2) }).click();
    await expect(page.getByText(t.supervisor.releaseAllConfirm(1, 1, 'Bea'))).toBeVisible();
    await page.getByRole('button', { name: t.supervisor.cancel }).click();
    await expect(middle.getByText(t.state.draft)).toBeVisible();
    await page.getByRole('button', { name: t.supervisor.releaseAll(2) }).click();
    await page.getByRole('button', { name: t.supervisor.releaseAllYes }).click();
    await expect(page.getByText(t.supervisor.releasedAll(1, 1))).toBeVisible();
    await expect(middle.getByText(t.state.released, { exact: true })).toBeVisible();
  });

  test('the cohort page downloads a CSV only after the warning, and the file opens as UTF-8 with a byte order mark', async ({ page }) => {
    await as(page, 'fb-sup');
    await page.goto(FB + '/supervisor');
    const t = en.feedback.export;
    await page.getByRole('button', { name: t.button }).click();
    await expect(page.getByText(t.warning)).toBeVisible();
    await shot(page, 'supervisor-export-warning-en-1440');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: t.confirm }).click()]);
    expect(download.suggestedFilename()).toMatch(/^practice-responses-\d{4}-\d{2}-\d{2}\.csv$/);
    const bytes = readFileSync((await download.path())!);
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = bytes.toString('utf8');
    expect(text).toContain('測試回應 AAA');
    expect(text).toContain('測試留言 AAA');
    expect(text.split('\r\n')[0]).toBe('﻿' + t.headers.join(','));
  });

  test('a student sees only released feedback: a link with the count, the page, the card on the question', async ({ page }) => {
    await as(page, 'fb-student');
    await page.goto(FB + '/');
    const t = en.feedback;
    await expect(page.getByRole('link', { name: t.navNew(2) })).toBeVisible();
    await shot(page, 'student-home-link-en-1440');
    await page.getByRole('link', { name: t.navNew(2) }).click();
    await expect(page.getByRole('heading', { level: 1, name: t.student.pageHeading })).toBeVisible();
    await expect(page.getByText('測試留言 AAA。你問得很開放。')).toBeVisible();
    await expect(page.getByText(t.scoreLine(3, t.score[3])).first()).toBeVisible();
    await expect(page.getByText(t.student.newBadge, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Draft comment BBB')).toHaveCount(0);
    await shot(page, 'student-feedback-page-en-1440');
    // Back home: nothing is new any more.
    await page.getByRole('link', { name: t.student.back }).click();
    await expect(page.getByRole('link', { name: t.nav, exact: true })).toBeVisible();
    // The question that has released feedback shows the card; one with only a draft does not.
    await page.locator('a.module-title', { hasText: 'Intake' }).first().click();
    await page.getByRole('link', { name: new RegExp(en.levels.easy) }).first().click();
    // The question that opens first is the first one with no answer; with all three answered it is the first question.
    const previous = page.getByRole('button', { name: en.drill.previous });
    for (let i = 0; i < 3 && (await page.getByRole('heading', { name: t.student.cardHeading }).count()) === 0 && (await previous.count()) > 0; i++) await previous.click();
    await expect(page.getByRole('heading', { name: t.student.cardHeading })).toBeVisible();
    await expect(page.getByText('Draft comment BBB')).toHaveCount(0);
    await shot(page, 'student-feedback-card-en-1440');
  });

  test('the Chinese interface', async ({ page }) => {
    await as(page, 'fb-student', 'zh-Hant');
    await page.goto(FB + '/');
    await page.getByRole('link', { name: zhHant.feedback.navNew(2) }).click();
    await expect(page.getByRole('heading', { level: 1, name: zhHant.feedback.student.pageHeading })).toBeVisible();
    await expect(page.getByText(zhHant.feedback.scoreLine(3, zhHant.feedback.score[3]!)).first()).toBeVisible();
    await shot(page, 'student-feedback-page-zh-1440');
  });

  test('Chinese supervisor and card screenshots at 1440', async ({ page }) => {
    await as(page, 'fb-sup', 'zh-Hant');
    await page.goto(FB + '/supervisor');
    await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
    await expect(page.locator('.attempt-list > li')).toHaveCount(3);
    await shot(page, 'supervisor-student-zh-1440');
    const p2 = await page.context().newPage();
    await as(p2, 'fb-student', 'zh-Hant');
    await p2.goto(FB + '/s/foundations/m/intake/drills/easy');
    const prev = p2.getByRole('button', { name: zhHant.drill.previous });
    await prev.or(p2.getByRole('heading', { name: zhHant.feedback.student.cardHeading })).first().waitFor();
    for (let i = 0; i < 3 && (await p2.getByRole('heading', { name: zhHant.feedback.student.cardHeading }).count()) === 0 && (await prev.count()) > 0; i++) await prev.click();
    await expect(p2.getByRole('heading', { name: zhHant.feedback.student.cardHeading })).toBeVisible();
    await shot(p2, 'student-feedback-card-zh-1440');
  });

  for (const [locale, T] of [['en', en], ['zh-Hant', zhHant]] as const) {
    test(`phone width, ${locale}: no axe problems, nothing sideways, 44px targets (supervisor and student)`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await as(page, 'fb-sup', locale);
      const problems: string[] = [];
      const scan = async (name: string) => {
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
        for (const v of r.violations) problems.push(`${name}: ${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
        await noSideways(page);
        for (const s of await page.evaluate(() => {
          const bad: string[] = [];
          document.querySelectorAll<HTMLElement>('button, input[type=radio], textarea, summary').forEach((e) => {
            const target = e.matches('input[type=radio]') ? (e.closest('label') as HTMLElement) : e;
            const b = target.getBoundingClientRect();
            if (b.width && b.height && b.height < 43.5) bad.push(`${e.tagName} "${(target.textContent ?? '').trim().slice(0, 20)}" ${Math.round(b.height)}px`);
          });
          return bad;
        })) problems.push(`${name}: small target ${s}`);
      };
      await page.goto(FB + '/supervisor');
      await page.getByRole('columnheader', { name: T.feedback.cohort.colPending }).waitFor();
      await scan('cohort');
      await page.getByRole('button', { name: T.feedback.export.button }).click();
      await scan('cohort, export warning');
      await shot(page, `supervisor-export-warning-${locale === 'en' ? 'en' : 'zh'}-390`);
      await page.getByRole('button', { name: T.feedback.export.cancel }).click();
      await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
      await page.locator('.attempt-list > li').first().waitFor();
      await scan('student page with scoring');
      await page.getByRole('button', { name: T.feedback.supervisor.releaseAll(2) }).click();
      await scan('student page, release-all confirmation');
      await shot(page, `supervisor-student-${locale === 'en' ? 'en' : 'zh'}-390`);
      expect(problems).toEqual([]);
    });

    test(`phone width, ${locale}: the student's feedback page and card`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await as(page, 'fb-student', locale);
      const problems: string[] = [];
      const scan = async (name: string) => {
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
        for (const v of r.violations) problems.push(`${name}: ${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
        await noSideways(page);
      };
      await page.goto(FB + '/');
      await page.getByRole('link', { name: T.feedback.navNew(2) }).click();
      await page.getByRole('heading', { level: 1, name: T.feedback.student.pageHeading }).waitFor();
      await page.getByText(T.feedback.student.newBadge, { exact: true }).first().waitFor();
      await scan('feedback page');
      await shot(page, `student-feedback-page-${locale === 'en' ? 'en' : 'zh'}-390`);
      await page.getByRole('link', { name: T.feedback.student.openQuestion }).click();
      const previous = page.getByRole('button', { name: T.drill.previous });
      await previous.waitFor();
      for (let i = 0; i < 3 && (await page.getByRole('heading', { name: T.feedback.student.cardHeading }).count()) === 0 && (await previous.count()) > 0; i++) await previous.click();
      await page.getByRole('heading', { name: T.feedback.student.cardHeading }).waitFor();
      await scan('drill with the feedback card');
      await shot(page, `student-feedback-card-${locale === 'en' ? 'en' : 'zh'}-390`);
      expect(problems).toEqual([]);
    });
  }
});

test.describe('the normal build (the live site; switch on in the source since 2026-12-17)', () => {
  test('a supervisor sees the scoring, the pending column and the export', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup'));
    await page.goto(SUP_OLD + '/supervisor');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await expect(page.getByRole('columnheader', { name: en.feedback.cohort.colPending })).toHaveCount(1);
    await expect(page.getByRole('button', { name: en.feedback.export.button })).toHaveCount(1);
    await page.getByRole('table').getByRole('link', { name: 'Alice' }).first().click();
    await page.locator('.attempt-list > li').first().waitFor();
    await expect(page.getByText(en.feedback.supervisor.scoreWordsDraft)).toHaveCount(0);
    await expect(page.getByRole('radio').first()).toBeVisible();
  });

  test('the Feedback address does not exist, and the stand-in backend is in no normal bundle', async ({ page }) => {
    await page.goto('/feedback');
    await expect(page.getByRole('heading', { level: 1, name: en.feedback.student.pageHeading })).toHaveCount(0);
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
    for (const dir of ['dist', 'dist-real', 'dist-ai', 'dist-guest', 'dist-extras']) {
      if (!existsSync(dir)) continue;
      for (const f of files(dir).filter((p) => /\.(js|html)$/.test(p))) expect(readFileSync(f, 'utf8'), f).not.toContain('e2e-fake-feedback-backend');
    }
    // The build that has it does carry the marker: the check above can fail.
    expect(files('dist-feedback').some((f) => f.endsWith('.js') && readFileSync(f, 'utf8').includes('e2e-fake-feedback-backend'))).toBe(true);
  });
});
