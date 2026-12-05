import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// The manual calibration screen. Port 4177 is the build with the AI switch on; the other builds are the live site's.
// All answers are the invented ones in content/calibration.
const ON = 'http://127.0.0.1:4177';
const t = en.aiManual;

type Sample = { id: string; answer: string };
const samples: Sample[] = readdirSync('content/calibration')
  .filter((f) => f.endsWith('.yaml'))
  .sort()
  .flatMap((f) => (YAML.parse(readFileSync(join('content/calibration', f), 'utf8')) as { samples: Sample[] }).samples);
const reply = (ids: string[]) =>
  JSON.stringify({
    results: ids.map((id) => {
      const s = samples.find((x) => x.id === id)!;
      return { id, criteria: [true, true, false].map((met) => ({ met, evidence: met ? s.answer.slice(0, 6) : '' })) };
    }),
  });

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
const text = (dir: string) => files(dir).filter((p) => /\.(js|html|css|json)$/.test(p));

test.describe('builds without the AI switch: the screen is not there', () => {
  for (const dir of ['dist', 'dist-reports', 'dist-real', 'dist-eft', 'dist-extras']) {
    test(`${dir} holds no calibration screen, no invented answer and no storage key (the interface words are in every build, like the other AI words)`, () => {
      for (const f of text(dir)) {
        const s = readFileSync(f, 'utf8');
        expect(s, f).not.toContain('data-testid="ai-manual-panel"');
        expect(s, f).not.toContain('practice.aiManual');
        expect(s, f).not.toContain('cal-intake-pass-en');
      }
    });
  }
  test('the AI build does hold it, so the check above can fail', () => {
    const all = text('dist-ai').map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(all).toContain('practice.aiManual');
    expect(all).toContain('cal-intake-pass-en');
  });
});

test.describe('AI-on build: supervisor, manual calibration', () => {
  test.use({ baseURL: ON });
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup'));
  });

  test('choose, make the prompt, copy it, paste a reply back, see the comparison, reload, clear', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => { if (!r.url().startsWith(ON)) sent.push(r.url()); });
    await page.goto('/supervisor');
    const panel = page.getByTestId('ai-manual-panel');
    await expect(panel.getByRole('heading', { name: t.heading })).toBeVisible();
    await expect(panel.getByText(t.trainingWarning).first()).toBeVisible();
    await expect(panel.getByRole('checkbox')).toHaveCount(24);
    await expect(panel.getByRole('button', { name: t.makePrompt })).toBeDisabled();

    const ids = ['cal-alliance-pass-zh', 'cal-intake-pass-en'];
    for (const id of ids) await panel.getByRole('checkbox', { name: new RegExp(`^${id}`) }).check();
    await panel.getByRole('button', { name: t.makePrompt }).click();
    const prompt = panel.getByRole('textbox', { name: t.promptLabel });
    await expect(prompt).toHaveValue(/cal-intake-pass-en/);
    await panel.getByRole('button', { name: t.copy }).click();
    await expect(panel.getByRole('status')).toHaveText(t.copied);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await prompt.inputValue());

    // A bad reply first: nothing is kept, and the words say what is wrong.
    await panel.getByRole('textbox', { name: t.replyLabel }).fill('not json at all');
    await panel.getByRole('button', { name: t.check }).click();
    await expect(panel.getByRole('alert')).toContainText(t.problems.not_json());
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.aiManual.v1')!).result)).toBeUndefined();

    await panel.getByRole('textbox', { name: t.replyLabel }).fill('```json\n' + reply(ids) + '\n```');
    await panel.getByRole('button', { name: t.check }).click();
    await expect(panel.getByRole('heading', { name: t.resultHeading })).toBeVisible();
    await expect(panel.getByText(t.pilotNote(6))).toBeVisible();
    await expect(panel.getByText(t.overall(4, 6, 67))).toBeVisible();
    await expect(panel.getByRole('table', { name: t.tableCaption })).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('ai-manual-panel').getByRole('heading', { name: t.resultHeading })).toBeVisible();

    await page.getByTestId('ai-manual-panel').getByRole('button', { name: t.clear }).click();
    await expect(page.getByTestId('ai-manual-panel').getByRole('heading', { name: t.resultHeading })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('practice.aiManual.v1'))).toBeNull();
    expect(sent).toEqual([]); // nothing left the page
  });

  test('works in Traditional Chinese', async ({ page }) => {
    await page.goto('/supervisor');
    await page.getByRole('button', { name: '繁體中文' }).click();
    const panel = page.getByTestId('ai-manual-panel');
    await expect(panel.getByRole('heading', { name: zhHant.aiManual.heading })).toBeVisible();
    await panel.getByRole('button', { name: zhHant.aiManual.selectAll }).click();
    await panel.getByRole('button', { name: zhHant.aiManual.makePrompt }).click();
    await expect(panel.getByRole('textbox', { name: zhHant.aiManual.promptLabel })).toHaveValue(/cal-formulation-borderline-zh/);
  });

  test.describe('at 360px wide', () => {
    test.use({ viewport: { width: 360, height: 740 } });
    test('the screen does not scroll sideways, even with the result table', async ({ page }) => {
      await page.goto('/supervisor');
      const panel = page.getByTestId('ai-manual-panel');
      const ids = ['cal-alliance-pass-zh', 'cal-intake-pass-en'];
      for (const id of ids) await panel.getByRole('checkbox', { name: new RegExp(`^${id}`) }).check();
      await panel.getByRole('button', { name: t.makePrompt }).click();
      await panel.getByRole('textbox', { name: t.replyLabel }).fill(reply(ids));
      await panel.getByRole('button', { name: t.check }).click();
      await expect(panel.getByRole('table', { name: t.tableCaption })).toBeVisible();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over).toBeLessThanOrEqual(0);
    });
  });
});
