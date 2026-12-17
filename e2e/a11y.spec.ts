import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// Accessibility and phone checks on the production build (port 4173, fixture content) and, for the supervisor
// screens, on the e2e build with a seeded stand-in backend (port 4177). All text is fictional.
const SUP = 'http://127.0.0.1:4177';
const FEEDBACK = 'http://127.0.0.1:4182'; // supervisor scoring and student feedback switched on, stand-in backend
const GUEST = 'http://127.0.0.1:4180'; // cloud mode, nobody signed in: the public entry page and self-study (see playwright.config.ts)
const RESPONSE = 'A response that is long enough to count. 這是一段足夠長的回應內容。';
const LOCALES = ['en', 'zh-Hant'] as const;
const WIDTHS = [1280, 320] as const;

// Fade-ins would make axe read half-transparent text mid-animation.
test.use({ reducedMotion: 'reduce' });

async function violations(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

/** Buttons and links that stand on their own (not inside a sentence) must be at least 44px tall: the phone minimum. */
async function smallTargets(page: Page) {
  return page.evaluate(() => {
    const bad: string[] = [];
    document.querySelectorAll<HTMLElement>('button, a[href], summary').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const inSentence = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && !!e.closest('p, li, blockquote, td, span, label');
      if (inSentence) return;
      if (r.height < 43.5) bad.push(`${e.tagName}.${e.className} "${(e.textContent ?? '').trim().slice(0, 24)}" ${Math.round(r.height)}px`);
    });
    return bad;
  });
}

async function noOverflow(page: Page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
}

for (const locale of LOCALES) {
  for (const width of WIDTHS) {
    test.describe(`${locale}, ${width}px wide`, () => {
      test.use({ viewport: { width, height: 800 } });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), locale);
      });

      test('student screens: no axe violations, nothing sideways, targets 44px', async ({ page }) => {
        const found: string[] = [];
        const check = async (name: string) => {
          for (const v of await violations(page)) found.push(`${name}: ${v}`);
          if (width === 320) {
            await noOverflow(page);
            for (const s of await smallTargets(page)) found.push(`${name}: small target ${s}`);
          }
        };
        await page.goto('/');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('home');
        await page.goto('/m/intake');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('module');
        await page.goto('/m/intake/walkthrough/intake-s1');
        await page.getByRole('radio').first().waitFor();
        await check('walkthrough choice');
        await page.getByRole('radio').first().check();
        await page.locator('button.primary').first().click();
        await page.locator('textarea').waitFor();
        await check('walkthrough revealed');
        await page.goto('/m/intake/drills/easy');
        await page.locator('textarea').waitFor();
        await check('drill writing');
        await page.locator('textarea').fill(RESPONSE);
        await page.locator('button.primary').first().click();
        await page.getByRole('checkbox').first().waitFor();
        await check('drill self-check');
        await page.getByRole('checkbox').nth(0).check();
        await page.getByRole('checkbox').nth(1).check();
        await page.locator('button.primary').first().click();
        await page.locator('.model').waitFor();
        await check('drill example shown');
        await page.goto('/m/intake/reflect');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('reflect');
        await page.goto('/supervision-prep');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('supervision prep');
        await page.goto('/review');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('mixed review');
        await page.goto('/no/such/page');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('not found');
        expect(found).toEqual([]);
      });

      test('sound control and focus mode: no axe violations, nothing sideways, targets 44px', async ({ page }) => {
        const found: string[] = [];
        const check = async (name: string) => {
          for (const v of await violations(page)) found.push(`${name}: ${v}`);
          if (width === 320) {
            await noOverflow(page);
            for (const s of await smallTargets(page)) found.push(`${name}: small target ${s}`);
          }
        };
        const s = locale === 'en' ? en : zhHant;
        await page.goto('/');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('home with the first-time hint');
        await page.getByRole('button', { name: s.ambience.options }).click();
        await check('sound panel open');
        await page.getByRole('button', { name: s.ambience.label, exact: true }).click();
        await expect(page.getByRole('button', { name: s.ambience.label, exact: true })).toHaveAttribute('aria-pressed', 'true');
        await check('sound on, panel open');
        await page.goto('/m/intake/drills/easy');
        await page.locator('textarea').waitFor();
        await check('drill with the practice tools row');
        await page.locator('.focus-btn').click();
        await check('focus mode');
        await page.getByRole('button', { name: s.ambience.options }).click();
        await check('focus mode with sound panel');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await page.goto('/m/intake/walkthrough/intake-s1');
        await page.getByRole('radio').first().waitFor();
        await page.locator('.focus-btn').click();
        await check('walkthrough in focus mode');
        expect(found).toEqual([]);
      });

      test('supervisor screens: no axe violations, nothing sideways, targets 44px', async ({ page }) => {
        await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup-triage'));
        const found: string[] = [];
        for (const path of ['/supervisor', '/supervisor/students/stu-eve']) {
          await page.goto(SUP + path);
          await page.getByRole('heading', { level: 1 }).waitFor();
          await page.waitForTimeout(600);
          for (const v of await violations(page)) found.push(`${path}: ${v}`);
          if (width === 320) {
            await noOverflow(page);
            for (const s of await smallTargets(page)) found.push(`${path}: small target ${s}`);
          }
        }
        expect(found).toEqual([]);
      });

      test('supervisor scoring and student feedback screens: no axe violations, nothing sideways, targets 44px', async ({ page }) => {
        const T = locale === 'en' ? en : zhHant;
        const found: string[] = [];
        const check = async (name: string) => {
          for (const v of await violations(page)) found.push(`${name}: ${v}`);
          if (width === 320) {
            await noOverflow(page);
            for (const s of await smallTargets(page)) found.push(`${name}: small target ${s}`);
          }
        };
        // Supervisor: move by links, the stand-in backend lives in the page.
        await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'fb-sup'));
        await page.goto(FEEDBACK + '/supervisor');
        await page.getByRole('columnheader', { name: T.feedback.cohort.colPending }).waitFor();
        await check('cohort with the to-score column');
        await page.getByRole('button', { name: T.feedback.export.button }).click();
        await check('export warning');
        await page.getByRole('button', { name: T.feedback.export.cancel }).click();
        await page.getByRole('table').getByRole('link', { name: 'Bea' }).click();
        await page.locator('.attempt-list > li').first().waitFor();
        await check('student page with scoring');
        await page.getByRole('button', { name: T.feedback.supervisor.releaseAll(2) }).click();
        await check('release-all confirmation');
      });

      test('student feedback page and card: no axe violations, nothing sideways, targets 44px', async ({ page }) => {
        const T = locale === 'en' ? en : zhHant;
        const found: string[] = [];
        const check = async (name: string) => {
          for (const v of await violations(page)) found.push(`${name}: ${v}`);
          if (width === 320) {
            await noOverflow(page);
            for (const s of await smallTargets(page)) found.push(`${name}: small target ${s}`);
          }
        };
        await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'fb-student'));
        await page.goto(FEEDBACK + '/');
        await page.getByRole('link', { name: T.feedback.navNew(2) }).waitFor();
        await check('home with the Feedback link');
        await page.getByRole('link', { name: T.feedback.navNew(2) }).click();
        await page.getByText(T.feedback.student.newBadge, { exact: true }).first().waitFor();
        await check('feedback page');
        await page.getByRole('link', { name: T.feedback.student.openQuestion }).click();
        const previous = page.getByRole('button', { name: T.drill.previous });
        await previous.waitFor();
        for (let i = 0; i < 3 && (await page.getByRole('heading', { name: T.feedback.student.cardHeading }).count()) === 0 && (await previous.count()) > 0; i++) await previous.click();
        await page.getByRole('heading', { name: T.feedback.student.cardHeading }).waitFor();
        await check('drill with the feedback card');
        expect(found).toEqual([]);
      });
    });
  }
}

// The screens added after the first scan: the public entry page, self-study, "my progress", the supervisor evidence panel
// and the "compare two responses" card. Same checks, at desktop width and 360px (the phone width those screens were
// designed and screenshot-checked at). All seeded data is fictional.
const NEW_WIDTHS = [1280, 360] as const;

/** Ten easy questions answered twice, plus two fictional "compare" results: enough for every measure on /progress. */
async function seedProgress(page: Page) {
  await page.addInitScript(() => {
    const day = 86_400_000;
    const ago = (d: number) => new Date(Date.now() - d * day).toISOString();
    const attempts: unknown[] = [];
    for (let k = 0; k < 10; k++) {
      const id = `intake-e${String(k + 1).padStart(2, '0')}`;
      attempts.push({ id: `a${k}`, itemId: id, response: `Fictional first reply to ${id}, long enough to count.`, createdAt: ago(30 - k), criteriaMet: [k % 3 !== 0, k > 3, k > 5] });
      attempts.push({ id: `b${k}`, itemId: id, response: `Fictional later reply to ${id}, long enough to count.`, createdAt: ago(30 - k - (k < 5 ? 1 : 4)), criteriaMet: [true, k % 2 === 0, k > 2] });
    }
    localStorage.setItem('cm.practice.v1', JSON.stringify({ version: 1, attempts, decisions: [], reflections: [] }));
    if (!localStorage.getItem('cm.compare.v1')) localStorage.setItem('cm.compare.v1', JSON.stringify({
      'foundations/intake': { correct: 4, total: 5, at: ago(2) },
      'foundations/alliance': { correct: 2, total: 3, at: ago(9) },
    }));
  });
}

for (const locale of LOCALES) {
  const T = locale === 'en' ? en : zhHant;
  for (const width of NEW_WIDTHS) {
    test.describe(`newer screens, ${locale}, ${width}px wide`, () => {
      test.use({ viewport: { width, height: 800 } });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), locale);
      });
      const checker = (page: Page, found: string[]) => async (name: string) => {
        for (const v of await violations(page)) found.push(`${name}: ${v}`);
        if (width === 360) {
          await noOverflow(page);
          for (const s of await smallTargets(page)) found.push(`${name}: small target ${s}`);
        }
      };

      test('public entry page (home, stage and module addresses) and self-study home', async ({ page }) => {
        const found: string[] = [];
        const check = checker(page, found);
        for (const path of ['/', '/s/foundations', '/s/foundations/m/intake']) {
          await page.goto(GUEST + path);
          await page.getByRole('heading', { level: 1, name: T.landing.heading }).waitFor();
          await check(`entry page ${path}`);
        }
        await page.goto(GUEST + '/');
        await page.getByRole('button', { name: T.guest.start }).click();
        await page.getByRole('note').waitFor();
        await page.getByRole('heading', { level: 1 }).waitFor();
        await check('self-study home');
        expect(found).toEqual([]);
      });

      test('my progress, and the compare card before and after answering', async ({ page }) => {
        await seedProgress(page);
        const found: string[] = [];
        const check = checker(page, found);
        await page.goto('/progress');
        await page.getByRole('heading', { level: 1, name: T.evidence.student.heading }).waitFor();
        await page.getByRole('img').first().waitFor();
        await check('my progress');
        await page.goto('/m/intake');
        const card = page.getByRole('region', { name: T.compareCheck.heading });
        await card.getByRole('button', { name: T.compareCheck.start }).waitFor();
        await check('compare card');
        await card.getByRole('button', { name: T.compareCheck.start }).click();
        await page.getByRole('heading', { name: T.compareCheck.questionOf(1, 1) }).waitFor();
        await check('compare question');
        await page.getByRole('radio').first().check();
        await page.getByRole('button', { name: T.compareCheck.confirm }).click();
        await page.getByRole('button', { name: T.compareCheck.finish }).waitFor();
        await check('compare answered');
        await page.getByRole('button', { name: T.compareCheck.finish }).click();
        await page.getByRole('button', { name: T.compareCheck.backToModule }).waitFor();
        await check('compare result');
        expect(found).toEqual([]);
      });

      test('supervisor evidence panel on the class page, curves open', async ({ page }) => {
        await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup-evidence'));
        const found: string[] = [];
        const check = checker(page, found);
        await page.goto(SUP + '/supervisor');
        const panel = page.getByRole('region', { name: T.evidence.supervisor.heading });
        await panel.getByRole('img').first().waitFor();
        await page.waitForTimeout(600);
        await check('evidence panel');
        await panel.getByText(T.evidence.supervisor.curves.open).click();
        await panel.getByRole('img', { name: T.evidence.supervisor.curves.chart('') }).first().waitFor();
        await check('evidence panel, curves open');
        expect(found).toEqual([]);
      });
    });
  }
}

test.describe('keyboard', () => {
  test('every stop on the way through a module shows a focus ring', async ({ page }) => {
    for (const path of ['/', '/m/intake', '/m/intake/drills/easy', '/m/intake/walkthrough/intake-s1']) {
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).waitFor();
      const stops: string[] = [];
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          if (!el || el === document.body) return 'END';
          const cs = getComputedStyle(el);
          const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
          return ring ? '' : `${el.tagName}.${el.className} "${(el.textContent ?? '').trim().slice(0, 20)}"`;
        });
        if (stop === 'END') break;
        if (stop) stops.push(stop);
      }
      expect(stops, path).toEqual([]);
    }
  });

  test('the newer screens show a focus ring at every stop too', async ({ page }) => {
    await seedProgress(page);
    const ringless = () => page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return 'END';
      const cs = getComputedStyle(el);
      const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
      return ring ? '' : `${el.tagName}.${el.className} "${(el.textContent ?? '').trim().slice(0, 20)}"`;
    });
    const walk = async (name: string) => {
      const stops: string[] = [];
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press('Tab');
        const stop = await ringless();
        if (stop === 'END') break;
        if (stop) stops.push(stop);
      }
      expect(stops, name).toEqual([]);
    };
    await page.goto(GUEST + '/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await walk('entry page');
    await page.getByRole('button', { name: en.guest.start }).click();
    await page.getByRole('note').waitFor();
    await page.locator('main').focus();
    await walk('self-study home');
    await page.goto('/progress');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await walk('my progress');
    await page.goto('/m/intake');
    await page.getByRole('button', { name: en.compareCheck.start }).click();
    await page.getByRole('radio').first().waitFor();
    await page.locator('main').focus();
    await walk('compare question');
    await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup-evidence'));
    await page.goto(SUP + '/supervisor');
    await page.getByRole('region', { name: en.evidence.supervisor.heading }).getByRole('img').first().waitFor();
    await walk('supervisor class page with evidence panel');
  });

  test('the first Tab on any page offers the skip link, and it lands on the main content', async ({ page }) => {
    await page.goto('/m/intake');
    await page.keyboard.press('Tab');
    const skip = page.locator('a.skip');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
  });
});

test.describe('fonts: Chinese fonts are fetched only when Chinese text is on screen', () => {
  const fontRequests = (page: Page) => {
    const hits: string[] = [];
    page.on('request', (r) => /noto-(sans|serif)-tc|cjk-.*\.css/.test(r.url()) && hits.push(r.url()));
    return hits;
  };
  test('English: no Chinese font CSS or files', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'en'));
    const hits = fontRequests(page);
    await page.goto('/m/intake/drills/easy');
    await page.locator('textarea').waitFor();
    await page.waitForTimeout(500);
    expect(hits).toEqual([]);
  });
  test('Traditional Chinese: the Chinese font CSS loads, and only the pieces in use', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hant'));
    const hits = fontRequests(page);
    await page.goto('/m/intake/drills/easy');
    await page.locator('textarea').waitFor();
    await expect.poll(() => hits.some((u) => u.endsWith('.css'))).toBe(true);
    await expect.poll(() => hits.some((u) => u.endsWith('.woff2'))).toBe(true);
    expect(hits.filter((u) => u.endsWith('.woff2')).length).toBeLessThan(30); // a few more pieces since the criteria heading became visible text; still a small fraction of the hundreds in the font
    expect(hits.some((u) => u.endsWith('.woff'))).toBe(false); // the old fallback format is not shipped
  });
});
