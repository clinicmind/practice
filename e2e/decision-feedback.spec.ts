import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// Scoring and feedback on walkthrough answers, on the build with the switch on (port 4182) and the stand-in backend that
// lives in the page: move around with links, not page.goto, or what was saved is gone. All text is fictional.
const FB = 'http://127.0.0.1:4182';
const SHOTS = join(process.cwd(), 'docs', 'screenshots', 'decision-feedback');
const TAKE_SHOTS = process.env.FEEDBACK_SHOTS === '1';
const WALK = '/s/foundations/m/intake/walkthrough/intake-s1';

test.use({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });

const as = (page: Page, user: 'fb-sup' | 'fb-student', locale: 'en' | 'zh-Hant' = 'en') =>
  page.addInitScript(([u, l]) => { sessionStorage.setItem('e2e-fake-user', u!); localStorage.setItem('cm.practice.locale', l!); }, [user, locale]);

const tag = (locale: string) => (locale === 'en' ? 'en' : 'zh');
async function shot(page: Page, name: string, target?: ReturnType<Page['locator']>) {
  if (!TAKE_SHOTS) return;
  if (target) await target.screenshot({ path: join(SHOTS, `${name}.png`) });
  else await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}
async function noSideways(page: Page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
}
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

test.describe('walkthrough feedback: supervisor', () => {
  test('score a walkthrough answer, save a draft, release it, edit it; release all covers practice and walkthrough', async ({ page }) => {
    await as(page, 'fb-sup');
    await page.goto(FB + '/supervisor');
    const t = en.feedback;
    // The cohort page counts walkthrough answers too: Bea has 2 drafts, 1 of them a walkthrough answer.
    const bea = page.getByRole('table').getByRole('link', { name: 'Bea' }).locator('xpath=ancestor::tr');
    await expect(bea).toContainText(`${t.cohort.drafts(2)} ${t.cohort.ofWalkthrough(1)}`);
    await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bea' })).toBeVisible();

    const answers = page.locator('.decision-list > li');
    await expect(answers).toHaveCount(2);
    const choice = answers.nth(0); // d1, released
    const free = answers.nth(1); // d2, a draft
    await expect(choice).toContainText('intake-s1 · d1');
    // The supervisor reads the question and the option in full, and sees it was not the best-fit one.
    await expect(choice).toContainText('I am not sure where to start.');
    await expect(choice).toContainText('What would you say next?');
    await expect(choice).toContainText('Option B text');
    await expect(choice).toContainText(`(${t.supervisor.fitOther})`);
    await expect(free).toContainText('Write your own response.');
    await expect(choice.getByText(t.state.released, { exact: true })).toBeVisible();
    await expect(free.getByText('測試走讀作答 FFF')).toBeVisible();
    await expect(free.getByText(t.state.draft)).toBeVisible();
    await shot(page, 'supervisor-walkthrough-scoring-en-1440', page.locator('section[aria-labelledby="decisions-h"]'));

    // Change the draft, save it, then release everything that is ready (one practice and one walkthrough draft).
    await free.getByRole('radio', { name: `4 ${t.score[4]}` }).check();
    await free.getByRole('button', { name: t.supervisor.saveDraft }).click();
    await expect(free.getByText(t.supervisor.saved)).toBeVisible();
    await page.getByRole('button', { name: t.supervisor.releaseAll(2) }).click();
    await expect(page.getByText(t.supervisor.releaseAllConfirm(1, 1, 'Bea'))).toBeVisible();
    await page.getByRole('button', { name: t.supervisor.cancel }).click();
    await expect(free.getByText(t.state.draft)).toBeVisible();
    await page.getByRole('button', { name: t.supervisor.releaseAll(2) }).click();
    await page.getByRole('button', { name: t.supervisor.releaseAllYes }).click();
    await expect(page.getByText(t.supervisor.releasedAll(1, 1))).toBeVisible();
    await expect(free.getByText(t.state.released, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: t.supervisor.releaseAllNone })).toBeDisabled();

    // After release the draft button is gone; saving changes what the student sees and is marked.
    await expect(free.getByRole('button', { name: t.supervisor.saveDraft })).toHaveCount(0);
    await free.getByRole('radio', { name: `3 ${t.score[3]}` }).check();
    await free.getByRole('button', { name: t.supervisor.saveChanges }).click();
    await expect(free.getByText(t.state.edited)).toBeVisible();
  });

  test('the CSV has a Type column and one row per walkthrough answer', async ({ page }) => {
    await as(page, 'fb-sup');
    await page.goto(FB + '/supervisor');
    const t = en.feedback.export;
    await page.getByRole('button', { name: t.button }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: t.confirm }).click()]);
    const text = readFileSync((await download.path())!).toString('utf8');
    const lines = text.split('\r\n');
    expect(lines[0]).toBe('﻿' + t.headers.join(','));
    expect(t.headers[1]).toBe('Type');
    expect(lines.filter((l) => l.startsWith(`Bea,${t.typeNames.attempt},`))).toHaveLength(3);
    const walk = lines.filter((l) => l.startsWith(`Bea,${t.typeNames.decision},`));
    expect(walk).toHaveLength(2);
    expect(walk[0]).toContain(',d1,intake-s1,Option B text,,');
    expect(walk[0]).toContain(`,3,測試走讀留言 DDD。這個選擇有看見她的不安。,${en.feedback.state.released}`);
    expect(walk[1]).toContain(',d2,intake-s1,,測試走讀作答 FFF。我想先聽她說完。,');
    expect(walk[1]).toContain(`Draft walkthrough comment EEE (the student must not see this).,${en.feedback.state.draft}`);
  });
});

test.describe('walkthrough feedback: student', () => {
  test('the Feedback page lists the released walkthrough feedback, the walkthrough page shows the card, a draft shows nothing', async ({ page }) => {
    await as(page, 'fb-student');
    await page.goto(FB + '/');
    const t = en.feedback;
    await page.getByRole('link', { name: t.navNew(2) }).click();
    await expect(page.getByRole('heading', { level: 1, name: t.student.pageHeading })).toBeVisible();
    await expect(page.getByText('測試走讀留言 DDD。這個選擇有看見她的不安。')).toBeVisible();
    await expect(page.getByText('Option B text')).toBeVisible(); // what the student chose
    await expect(page.getByText(t.student.walkthroughLabel('Intake (fixture)', 'Session 1'))).toBeVisible();
    await expect(page.getByText(t.student.newBadge, { exact: true })).toHaveCount(2);
    await expect(page.getByText('Draft walkthrough comment EEE')).toHaveCount(0);
    await shot(page, 'student-feedback-page-walkthrough-en-1440');

    await page.getByRole('link', { name: t.student.openWalkthrough }).click();
    await expect(page.getByRole('heading', { name: t.student.cardHeading })).toHaveCount(1);
    await expect(page.getByText('測試走讀留言 DDD。這個選擇有看見她的不安。')).toBeVisible();
    await expect(page.getByText(t.scoreLine(3, t.score[3]))).toBeVisible();
    await expect(page.getByText('Draft walkthrough comment EEE')).toHaveCount(0);
    await shot(page, 'student-walkthrough-card-en-1440');
  });

  test('the Chinese interface', async ({ page }) => {
    await as(page, 'fb-student', 'zh-Hant');
    await page.goto(FB + '/');
    await page.getByRole('link', { name: zhHant.feedback.navNew(2) }).click();
    await expect(page.getByText(/療程走讀 · 第一次會談/)).toBeVisible();
    await shot(page, 'student-feedback-page-walkthrough-zh-1440');
    await page.getByRole('link', { name: zhHant.feedback.student.openWalkthrough }).click();
    await expect(page.getByRole('heading', { name: zhHant.feedback.student.cardHeading })).toHaveCount(1);
    await shot(page, 'student-walkthrough-card-zh-1440');
  });
});

test('Chinese supervisor walkthrough scoring screenshot at 1440', async ({ page }) => {
  await as(page, 'fb-sup', 'zh-Hant');
  await page.goto(FB + '/supervisor');
  await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
  await expect(page.locator('.decision-list > li')).toHaveCount(2);
  await shot(page, 'supervisor-walkthrough-scoring-zh-1440', page.locator('section[aria-labelledby="decisions-h"]'));
});

for (const [locale, T] of [['en', en], ['zh-Hant', zhHant]] as const) {
  for (const width of [390, 1440] as const) {
    test(`${locale}, ${width}px: walkthrough scoring and feedback screens have no axe problems, nothing sideways${width === 390 ? ', 44px targets' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const problems: string[] = [];
      const scan = async (name: string) => {
        const r = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        for (const v of r.violations) problems.push(`${name}: ${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
        await noSideways(page);
        if (width !== 390) return;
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
      // Supervisor: the cohort column with its walkthrough part, then the walkthrough answers and the release-all confirmation.
      await as(page, 'fb-sup', locale);
      await page.goto(FB + '/supervisor');
      await page.getByRole('columnheader', { name: T.feedback.cohort.colPending }).waitFor();
      await scan('cohort page');
      await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
      await page.locator('.decision-list > li').first().waitFor();
      await scan('student page, walkthrough answers with scoring');
      await shot(page, `supervisor-walkthrough-scoring-${tag(locale)}-${width}`, page.locator('section[aria-labelledby="decisions-h"]'));
      await page.getByRole('button', { name: T.feedback.supervisor.releaseAll(2) }).click();
      await scan('release-all confirmation (practice and walkthrough)');
      await shot(page, `supervisor-release-all-confirm-${tag(locale)}-${width}`, page.locator('.fb-bulk'));
      expect(problems).toEqual([]);
    });

    test(`${locale}, ${width}px: the student's Feedback page and walkthrough card have no axe problems, nothing sideways${width === 390 ? ', 44px targets' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const problems: string[] = [];
      const scan = async (name: string) => {
        const r = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        for (const v of r.violations) problems.push(`${name}: ${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
        await noSideways(page);
        if (width !== 390) return;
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
      await as(page, 'fb-student', locale);
      await page.goto(FB + '/');
      await page.getByRole('link', { name: T.feedback.navNew(2) }).click();
      await page.getByText(T.feedback.student.newBadge, { exact: true }).first().waitFor();
      await page.getByRole('link', { name: T.feedback.student.openWalkthrough }).waitFor();
      await scan('feedback page with a walkthrough item');
      await shot(page, `student-feedback-page-walkthrough-${tag(locale)}-${width}`);
      await page.getByRole('link', { name: T.feedback.student.openWalkthrough }).click();
      await page.getByRole('heading', { name: T.feedback.student.cardHeading }).waitFor();
      await scan('walkthrough page with the feedback card');
      await shot(page, `student-walkthrough-card-${tag(locale)}-${width}`);
      expect(problems).toEqual([]);
    });
  }
}
