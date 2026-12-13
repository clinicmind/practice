import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Accessibility and phone checks on the production build (port 4173, fixture content) and, for the supervisor
// screens, on the e2e build with a seeded stand-in backend (port 4177). All text is fictional.
const SUP = 'http://127.0.0.1:4177';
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
