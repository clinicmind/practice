import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// The person-centred screens (docs/design/2026-12-15-person-centred.md) as students would see them once opened:
// real course content with test-only review rows for the ethics module, prologue and deliberate practice switched on
// (dist-person, see e2e/build-variants.sh). Screenshots go to test-results/person-centred/ for a person to look at.
const BASE = 'http://127.0.0.1:4183';
const SHOTS = 'test-results/person-centred';
test.use({ baseURL: BASE, reducedMotion: 'reduce' });
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 360, height: 740 } } as const;
const LOCALES = { en, 'zh-Hant': zhHant } as const;

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

async function picturesLoaded(page: Page) {
  const pics = page.locator('main img[src^="/img/"]');
  for (let i = 0; i < (await pics.count()); i++) {
    const pic = pics.nth(i);
    if (!(await pic.isVisible())) continue;
    await pic.scrollIntoViewIfNeeded();
    await expect.poll(() => pic.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { message: await pic.getAttribute('src') ?? '' }).toBe(true);
  }
}

// Every screen that gets a screenshot is also checked for accessibility: axe (WCAG 2.2 AA and best practice)
// and, on the phone, buttons and links that stand alone at least 44px tall. Problems are gathered and reported per test.
let found: string[] = [];
async function accessible(page: Page, name: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  for (const v of r.violations) found.push(`${name}: ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  if ((page.viewportSize()?.width ?? 1280) > 400) return;
  const small = await page.evaluate(() => {
    const bad: string[] = [];
    document.querySelectorAll<HTMLElement>('button, a[href], summary').forEach((e) => {
      const b = e.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const inSentence = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && !!e.closest('p, li, blockquote, td, span, label');
      if (!inSentence && b.height < 43.5) bad.push(`${e.tagName}.${e.className} "${(e.textContent ?? '').trim().slice(0, 24)}" ${Math.round(b.height)}px`);
    });
    return bad;
  });
  for (const t of small) found.push(`${name}: small target ${t}`);
}

async function shot(page: Page, name: string) {
  await picturesLoaded(page);
  await noSideScroll(page);
  await accessible(page, name);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

for (const [loc, s] of Object.entries(LOCALES)) {
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    test.describe(`${loc}, ${vp}`, () => {
      test.use({ viewport: size });
      test.beforeEach(async ({ page }) => {
        found = [];
        await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), loc);
      });
      test.afterEach(() => { expect(found, found.join('\n')).toEqual([]); });

      test('the prologue, start to finish, with its pictures and its music', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const p = s.prologue;
        await page.goto('/');
        await expect(page.getByRole('link', { name: p.card.start })).toBeVisible();
        await shot(page, `${loc}-${vp}-01-home`);

        await page.getByRole('link', { name: p.card.start }).click();
        await expect(page.getByRole('heading', { level: 1, name: p.pause.heading })).toBeVisible();
        const music = page.getByRole('button', { name: p.pause.music });
        await expect(music).toHaveAttribute('aria-pressed', 'false');
        await music.click();
        await expect(music).toHaveAttribute('aria-pressed', 'true');
        await shot(page, `${loc}-${vp}-02-pause`);
        await music.click(); // quiet again for the rest of the walk
        await page.getByRole('button', { name: p.next }).click();

        await expect(page.getByRole('heading', { level: 1, name: p.story.heading })).toBeVisible();
        while (await page.getByRole('button', { name: p.story.more }).count()) await page.getByRole('button', { name: p.story.more }).click();
        await expect(page.getByText(p.story.mSays)).toBeVisible();
        await shot(page, `${loc}-${vp}-03-story`);
        await page.getByRole('button', { name: p.next }).click();

        await expect(page.getByRole('heading', { level: 1, name: p.replies.heading })).toBeVisible();
        await page.getByRole('checkbox', { name: p.replies.feelings[0] }).first().check();
        await page.getByRole('button', { name: p.replies.reveal }).click();
        await expect(page.getByText(p.replies.closing)).toBeVisible();
        await shot(page, `${loc}-${vp}-04-replies`);
        await page.getByRole('button', { name: p.next }).click();

        await expect(page.getByRole('heading', { level: 1, name: p.weight.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-05-weight`);
        await page.getByRole('button', { name: p.next }).click();

        await expect(page.getByRole('heading', { level: 1, name: p.letter.heading })).toBeVisible();
        await page.getByRole('textbox', { name: p.letter.label }).fill(loc === 'en' ? 'Slow down and listen.' : '慢一點，先聽。');
        await shot(page, `${loc}-${vp}-06-letter`);
        await page.getByRole('button', { name: p.letter.finish }).click();
        await expect(page.getByRole('link', { name: p.card.again })).toBeVisible();
        expect(errors).toEqual([]);
      });

      test('ethics comes first and is open, and the first chained module is open too', async ({ page }) => {
        await page.goto('/s/foundations');
        const arc = page.locator('.arc > li');
        await expect(arc.first()).toContainText(loc === 'en' ? 'Care and Do No Harm' : '善待與不傷害');
        // The eight standalone foundations modules (ethics first) and the first chained module (intake) are open; the next is locked.
        for (let i = 0; i <= 8; i++) await expect(arc.nth(i)).not.toHaveClass(/arc-locked/);
        await expect(arc.nth(8)).toContainText(loc === 'en' ? /Intake/ : /初次會談/);
        await expect(arc.nth(9)).toHaveClass(/arc-locked/);
        await expect(arc.first().locator('img[src^="/img/module-ethics-"]')).toHaveCount(1);
        await shot(page, `${loc}-${vp}-07-stage`);
        await page.goto('/s/foundations/m/ethics');
        await expect(page.getByRole('heading', { level: 1 })).toContainText(loc === 'en' ? 'Care and Do No Harm' : '善待與不傷害');
        await shot(page, `${loc}-${vp}-08-ethics-module`);
        await page.goto('/s/foundations/m/ethics/walkthrough/ethics-s1');
        await page.getByRole('radio').first().waitFor();
        await shot(page, `${loc}-${vp}-08b-ethics-walkthrough`);
      });

      test('deliberate practice: the aim box on a level, the guide and the log', async ({ page }) => {
        const d = s.deliberate;
        await page.goto('/s/foundations/m/ethics/drills/easy');
        const aimBox = page.locator('details.aim-box');
        if (!(await aimBox.evaluate((e) => (e as HTMLDetailsElement).open))) await aimBox.locator('summary').click(); // folded on a phone
        await expect(page.getByRole('textbox', { name: d.aim.label })).toBeVisible();
        await shot(page, `${loc}-${vp}-09-level-aim`);
        await page.goto('/practice');
        await expect(page.getByRole('heading', { level: 1, name: d.guide.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-10-guide`);
        await page.goto('/practice/log');
        await expect(page.getByRole('heading', { level: 1, name: d.log.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-11-log`);
      });

      test('the five-minute warm-up, from a level and back', async ({ page }) => {
        const w = s.deliberate.warmup;
        await page.goto('/s/foundations/m/ethics/drills/easy');
        await page.getByRole('link', { name: w.levelLink }).click();
        await expect(page.getByRole('heading', { level: 1, name: w.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-12-warmup-step1`);
        for (let i = 0; i < 3; i++) await page.getByRole('button', { name: w.next }).click();
        await page.getByRole('textbox', { name: w.steps[3].title }).fill(loc === 'en' ? 'It sounds like it hurt to be brushed off.' : '聽起來，被這樣帶過讓你有點難受。');
        await page.getByRole('button', { name: w.finish }).click();
        await expect(page.getByText(w.example.reply)).toBeVisible();
        await shot(page, `${loc}-${vp}-13-warmup-reply`);
        await page.getByRole('link', { name: w.back }).click();
        await expect(page).toHaveURL(/\/s\/foundations\/m\/ethics\/drills\/easy$/);
      });

      test('second round: say it aloud, a pause before a hard item, the weekly rhythm and the worksheets', async ({ page }) => {
        const d = s.deliberate;
        // Fictional attempts that pass the easy and medium levels, so the hard level opens.
        const attempts = ['e', 'm'].flatMap((lv) => Array.from({ length: 10 }, (_, i) => ({
          id: `seed-${lv}${i}`, itemId: `ethics-${lv}${String(i + 1).padStart(2, '0')}`,
          response: 'A made-up practice reply that is long enough to count.', criteriaMet: [true, true, true],
          createdAt: new Date(Date.UTC(2026, 11, 1, 9, i)).toISOString(),
        })));
        await page.addInitScript((state) => { if (!localStorage.getItem('cm.practice.v1')) localStorage.setItem('cm.practice.v1', state); },
          JSON.stringify({ version: 1, attempts, decisions: [], reflections: [] }));
        await page.goto('/s/foundations/m/ethics/drills/hard');
        await expect(page.getByText(d.sayAloud)).toBeVisible();
        await page.getByRole('button', { name: d.pause.open }).click();
        await expect(page.getByRole('region', { name: d.pause.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-14-hard-pause`);
        await page.getByRole('button', { name: d.pause.done }).click();
        await expect(page.getByRole('region', { name: d.pause.heading })).toHaveCount(0);
        await page.goto('/practice/log');
        await expect(page.getByRole('heading', { level: 2, name: d.rhythm.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-15-log-rhythm`);
        await page.getByRole('link', { name: d.worksheets.guideLink }).click();
        await expect(page.getByRole('heading', { level: 1, name: d.worksheets.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-16-worksheets`);
        await page.emulateMedia({ media: 'print' });
        await expect(page.getByRole('button', { name: d.worksheets.print })).toBeHidden();
        await page.pdf({ path: `${SHOTS}/${loc}-${vp}-17-worksheets.pdf` }).catch(() => undefined);
        await page.emulateMedia({ media: 'screen' });
      });

      test('third round: the longer path, the new worksheets, the inner game and the supervision sheet', async ({ page }) => {
        const d = s.deliberate;
        await page.goto('/practice');
        const path = page.getByRole('region', { name: d.guide.pathHeading });
        await expect(path.getByRole('heading', { level: 3 })).toHaveCount(d.guide.path.length);
        await path.scrollIntoViewIfNeeded();
        await shot(page, `${loc}-${vp}-18-guide-path`);

        await page.goto('/practice/worksheets');
        await expect(page.getByRole('heading', { level: 3 })).toHaveCount(d.worksheets.groups.flatMap((g) => g.sheets).length);
        const contents = page.getByRole('navigation', { name: d.worksheets.contents });
        await contents.getByRole('link', { name: d.worksheets.groups[2].title }).click();
        await expect(page.getByRole('heading', { level: 2, name: d.worksheets.groups[2].title })).toBeFocused();
        await shot(page, `${loc}-${vp}-19-worksheets-all`);
        await page.emulateMedia({ media: 'print' });
        await expect(contents).toBeHidden();
        await page.emulateMedia({ media: 'screen' });

        const g = d.innerGame;
        await page.goto('/practice');
        await page.getByRole('link', { name: g.guideLink }).click();
        await expect(page.getByRole('heading', { level: 1, name: g.heading })).toBeVisible();
        await page.getByRole('checkbox', { name: g.notice.options[0] }).check();
        await shot(page, `${loc}-${vp}-20-inner-notice`);
        await page.getByRole('button', { name: g.next }).click();
        await expect(page.getByRole('heading', { level: 2, name: g.name.title })).toBeFocused();
        await page.getByRole('radio', { name: g.name.options.must.label }).check();
        await expect(page.getByText(g.name.options.must.reply)).toBeVisible();
        await shot(page, `${loc}-${vp}-21-inner-name`);
        await page.getByRole('button', { name: g.next }).click();
        await expect(page.getByRole('heading', { level: 2, name: g.step.title })).toBeFocused();
        await page.getByRole('radio', { name: g.step.options[1].label }).check();
        await page.getByRole('button', { name: g.finish }).click();
        await expect(page.getByRole('heading', { level: 2, name: g.done.heading })).toBeFocused();
        await shot(page, `${loc}-${vp}-22-inner-done`);
        await page.getByRole('link', { name: g.done.go }).click();
        await expect(page).toHaveURL(/\/practice\/warmup$/);
        // Nothing from the exercise is kept on the device.
        expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(g.step.options[1].label);

        const v = d.supervision;
        await page.goto('/practice');
        await page.getByRole('link', { name: v.guideLink }).click();
        await expect(page.getByRole('heading', { level: 1, name: v.heading })).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: v.supervisorHeading })).toBeVisible();
        await shot(page, `${loc}-${vp}-23-supervision`);
        await page.emulateMedia({ media: 'print' });
        await expect(page.getByRole('button', { name: v.print })).toBeHidden();
        await expect(page.locator('.sv-box').first()).toBeVisible();
        await page.pdf({ path: `${SHOTS}/${loc}-${vp}-24-supervision.pdf` }).catch(() => undefined);
        await page.emulateMedia({ media: 'screen' });
      });
    });
  }
}
