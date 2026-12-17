import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// The growth screens (docs/design/2026-12-17-growth.md) as students would see them once opened: dist-person
// (e2e/build-variants.sh, port 4183) is built with VITE_PRACTICE_GROWTH=true. Walks the home card, a weekly goal,
// a skills level held (the warm card), an ethics level finished (the calm card, no confetti), the check-in queue,
// the growth page with its badges and then-and-now, and the weekly .ics. Screenshots go to test-results/person-centred/.
// All answers below are made up for the test; no real client or student words.
const BASE = 'http://127.0.0.1:4183';
const SHOTS = 'test-results/person-centred';
test.use({ baseURL: BASE, reducedMotion: 'reduce' });
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 360, height: 740 } } as const;
const LOCALES = { en, 'zh-Hant': zhHant } as const;

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

// As in person-centred.spec.ts: axe (WCAG 2.2 AA and best practice) on every screenshot, and on the phone
// buttons and links that stand alone at least 44px tall.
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
  await noSideScroll(page);
  await accessible(page, name);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

// Fictional practice: intake easy held (8 of 10; the two weaker answers, three days old, come back as the two check-ins),
// intake-e01 answered twice so then-and-now has a pair, and the ethics easy level answered in full. The strong answers are
// two days old, so none of them is due yet (a good answer comes back after three days at the soonest).
const LONG = 'A made-up practice reply that is long enough to count for the test.';
const ago = (days: number, minute = 0) => new Date(Date.now() - days * 86_400_000 + minute * 60_000).toISOString();
const id = (slug: string, i: number) => `${slug}-e${String(i + 1).padStart(2, '0')}`;
const attempts = [
  { id: 'seed-then', itemId: 'intake-e01', response: 'A first made-up try, shorter on feeling than it could be.', criteriaMet: [true, false, false], createdAt: ago(20) },
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `seed-intake-${i}`, itemId: id('intake', i), response: i === 0 ? 'A later made-up try that stays with what the client feels first.' : LONG,
    criteriaMet: i < 8 ? [true, true, true] : [true, false, false], createdAt: i < 8 ? ago(2, i) : ago(3, i),
  })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `seed-ethics-${i}`, itemId: id('ethics', i), response: LONG, criteriaMet: [true, true, true], createdAt: ago(2, 20 + i) })),
];
const STATE = JSON.stringify({ version: 1, attempts, decisions: [], reflections: [] });

async function toLevelEnd(page: Page, s: typeof en) {
  const done = page.getByText(s.drillsPage.levelDone);
  for (let i = 0; i < 12 && !(await done.isVisible()); i++) await page.getByRole('button', { name: s.drill.next }).click();
  await expect(done).toBeVisible();
}

for (const [loc, s] of Object.entries(LOCALES)) {
  const g = s.growth;
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    test.describe(`growth, ${loc}, ${vp}`, () => {
      test.use({ viewport: size });
      test.beforeEach(async ({ page }) => {
        found = [];
        await page.addInitScript(([l, state]) => {
          localStorage.setItem('cm.practice.locale', l);
          if (!localStorage.getItem('cm.practice.v1')) localStorage.setItem('cm.practice.v1', state);
        }, [loc, STATE] as const);
      });
      test.afterEach(() => { expect(found, found.join('\n')).toEqual([]); });

      test('home card, a weekly goal, the warm and the calm completion moments', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto('/');
        const card = page.getByRole('region', { name: g.card.heading });
        await expect(card).toBeVisible();
        await expect(card.getByText(g.card.noGoal)).toBeVisible();
        await expect(card.getByRole('link', { name: g.card.startCheckIns })).toBeVisible();
        await expect(card.locator('a.growth-go')).toBeVisible(); // one next step, as a link
        await shot(page, `${loc}-${vp}-g01-home-card`);

        await card.getByRole('link', { name: g.card.chooseGoal }).click();
        await expect(page.getByRole('heading', { level: 1, name: g.page.heading })).toBeVisible();
        await page.getByRole('radio', { name: g.goal.options.steady }).check();
        await page.getByRole('textbox', { name: g.goal.planLabel }).fill(loc === 'en' ? 'After my Tuesday class, one client in the library.' : '星期二下課後，在圖書館練一位個案。');
        await page.getByRole('button', { name: g.goal.save }).click();
        await expect(page.getByText(g.goal.saved)).toBeVisible();
        await shot(page, `${loc}-${vp}-g02-goal`);

        await page.goto('/');
        const after = page.getByRole('region', { name: g.card.heading });
        await expect(after.getByText(g.card.noGoal)).toHaveCount(0);
        const text = await after.innerText();
        expect(Array.from({ length: 8 }, (_, n) => g.card.sessions(n, 3)).some((line) => text.includes(line)), text).toBe(true);

        // A skills level held: the warm card, the student's own answer, the confetti canvas (hidden under reduced motion).
        await page.goto('/s/foundations/m/intake/drills/easy');
        await toLevelEnd(page, s);
        const warm = page.getByRole('region', { name: g.moment.levelHeading(s.levels.easy) });
        await expect(warm).toBeVisible();
        await expect(warm.locator('figure blockquote')).toBeVisible();
        await expect(warm.locator('canvas.growth-confetti')).toHaveCount(1);
        await expect(warm.locator('canvas.growth-confetti')).toBeHidden();
        await shot(page, `${loc}-${vp}-g03-moment-warm`);

        // An ethics level finished: a quiet card, no confetti, a reflection and supervision.
        await page.goto('/s/foundations/m/ethics/drills/easy');
        await toLevelEnd(page, s);
        const calm = page.getByRole('region', { name: g.moment.calmHeading });
        await expect(calm).toBeVisible();
        await expect(calm.getByText(g.moment.calmSupport)).toBeVisible();
        await expect(calm.getByRole('link', { name: g.moment.calmReflect })).toHaveAttribute('href', '/s/foundations/m/ethics/reflect');
        await expect(page.locator('canvas, .growth-confetti, .growth-moment')).toHaveCount(0);
        await shot(page, `${loc}-${vp}-g04-moment-calm`);
        expect(errors).toEqual([]);
      });

      test('the check-in queue, the growth page with badges and then-and-now, and the weekly .ics', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const r = g.review;
        await page.goto('/practice/review');
        await expect(page.getByRole('heading', { level: 1, name: r.heading })).toBeVisible();
        const first = page.getByRole('article', { name: r.itemOf(1, 2) });
        await expect(first).toBeVisible();
        await shot(page, `${loc}-${vp}-g05-checkin`);
        await first.getByRole('textbox', { name: r.yourAnswer }).fill(loc === 'en' ? 'It sounds like coming here took a lot.' : '聽起來，今天來到這裡並不容易。');
        await first.getByRole('button', { name: r.compare }).click();
        await expect(first.getByRole('heading', { name: r.earlier })).toBeFocused();
        await first.getByRole('group', { name: r.criteriaLegend }).getByRole('checkbox').first().check();
        await shot(page, `${loc}-${vp}-g06-checkin-compare`);
        await first.getByRole('button', { name: r.save }).click();
        const second = page.getByRole('article', { name: r.itemOf(2, 2) });
        await expect(second).toBeVisible();
        await second.getByRole('button', { name: r.skip }).click();
        await expect(page.getByRole('heading', { level: 1, name: r.doneHeading })).toBeFocused();
        await expect(page.getByRole('status').filter({ hasText: r.done(1) })).toBeVisible();
        await shot(page, `${loc}-${vp}-g07-checkin-done`);
        // Only the date and the number ticked are kept; the answer just written is not.
        expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(loc === 'en' ? 'coming here took a lot' : '今天來到這裡');

        await page.goto('/practice/growth');
        await expect(page.getByRole('heading', { level: 1, name: g.page.heading })).toBeVisible();
        const badges = page.getByRole('region', { name: g.badges.heading });
        await expect(badges.getByText(g.badges.names['listening-first'])).toBeVisible();
        await expect(badges.locator('.growth-badge .badge').first()).toHaveText(g.badges.newLabel);
        const thenNow = page.getByRole('region', { name: g.thenNow.heading });
        await expect(thenNow.getByRole('article')).not.toHaveCount(0);
        await expect(thenNow.getByText(/A first made-up try/)).toBeVisible();
        await shot(page, `${loc}-${vp}-g08-growth-page`);

        const reminder = page.getByRole('region', { name: g.reminder.heading });
        await reminder.getByRole('combobox', { name: g.reminder.day }).selectOption({ label: g.reminder.days[1] });
        await reminder.getByLabel(g.reminder.time).fill('19:30');
        const [dl] = await Promise.all([page.waitForEvent('download'), reminder.getByRole('button', { name: g.reminder.download }).click()]);
        expect(dl.suggestedFilename()).toMatch(/\.ics$/);
        const ics = readFileSync((await dl.path())!, 'utf8');
        expect(ics).toContain('BEGIN:VCALENDAR');
        expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU');
        expect(ics).toMatch(/DTSTART:\d{8}T193000\r\n/);
        await expect(reminder.getByText(g.reminder.downloaded)).toBeVisible();
        await shot(page, `${loc}-${vp}-g09-reminder`);

        // Seen once: the "New" mark is gone on the next visit.
        await page.reload();
        await expect(page.getByRole('region', { name: g.badges.heading }).getByText(g.badges.names['listening-first'])).toBeVisible();
        await expect(page.locator('.growth-badge .badge')).toHaveCount(0);
        expect(errors).toEqual([]);
      });
    });
  }
}
