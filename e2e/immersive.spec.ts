import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';

// Background sound, focus mode and page changes, in a real browser (the production build on the fixture course, port 4173).
// The sound itself cannot be heard here: these tests check that nothing sounds or loads before the learner asks, that the
// audio graph runs without errors once they do, and that the controls behave. All text is fictional.
const SUP = 'http://127.0.0.1:4177'; // supervisor screens, stand-in backend
const GUEST = 'http://127.0.0.1:4180'; // cloud mode, nobody signed in: sign-in page and the public entry page

/** Counts every AudioContext the page makes, and keeps them so a test can read their state. */
function spyOnAudio() {
  const w = window as unknown as { __ac: AudioContext[]; AudioContext: typeof AudioContext };
  w.__ac = [];
  const Real = w.AudioContext;
  if (!Real) return;
  w.AudioContext = class extends Real { constructor(...a: ConstructorParameters<typeof AudioContext>) { super(...a); w.__ac.push(this); } };
}
const contexts = (page: Page) => page.evaluate(() => (window as unknown as { __ac: AudioContext[] }).__ac.length);
const ctxState = (page: Page) => page.evaluate(() => (window as unknown as { __ac: AudioContext[] }).__ac[0]?.state ?? 'none');
const ctxTime = (page: Page) => page.evaluate(() => (window as unknown as { __ac: AudioContext[] }).__ac[0]?.currentTime ?? 0);

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
const soundButton = (page: Page, s: typeof en.ambience = en.ambience) => page.getByRole('button', { name: s.label, exact: true });

test.describe('background sound', () => {
  test.beforeEach(async ({ page }) => { await page.addInitScript(spyOnAudio); });

  test('nothing is made or downloaded until the button is pressed; then one context runs, quietly and without errors', async ({ page }) => {
    const errors = watchErrors(page);
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await page.goto('/m/intake/drills/easy');
    await page.locator('textarea').fill('Typing before any sound is on.');
    await page.goto('/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    expect(await contexts(page)).toBe(0);
    expect(requested.filter((u) => /\/assets\/engine-[^/]*\.js/.test(u))).toEqual([]);
    await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');

    await soundButton(page).click();
    await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => ctxState(page)).toBe('running');
    expect(await contexts(page)).toBe(1);
    expect(requested.filter((u) => /\/assets\/engine-[^/]*\.js/.test(u))).toHaveLength(1);
    await expect.poll(() => ctxTime(page), { timeout: 8000 }).toBeGreaterThan(1.5); // the graph is really running

    // Moving on inside the app keeps the sound going; writing turns it down (and nothing in the audio graph complains).
    await page.getByRole('link', { name: 'Intake (fixture)', exact: true }).click();
    await page.getByRole('link', { name: /easy/i }).click();
    await page.locator('textarea').focus();
    await page.waitForTimeout(500);
    await page.locator('.focus-btn').focus();
    expect(await ctxState(page)).toBe('running');
    expect(await contexts(page)).toBe(1);
    await soundButton(page).click();
    await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => ctxState(page), { timeout: 8000 }).toBe('suspended');
    expect(errors).toEqual([]);
  });

  test('after a reload the choice is kept, nothing plays by itself, and one press brings it back', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await page.getByRole('button', { name: en.ambience.options }).click();
    await page.getByRole('radio', { name: new RegExp(en.ambience.scene.rain.name) }).check();
    await soundButton(page).click();
    await expect.poll(() => ctxState(page)).toBe('running');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cm-ambience')!))).toMatchObject({ on: true, scene: 'rain' });

    await page.reload();
    await page.getByRole('heading', { level: 1 }).waitFor();
    await page.waitForTimeout(800);
    expect(await contexts(page)).toBe(0);
    await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText(en.ambience.resume)).toBeVisible();
    await soundButton(page).click();
    await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => ctxState(page)).toBe('running');
    expect(await contexts(page)).toBe(1);
    await page.getByRole('button', { name: en.ambience.options }).click();
    await expect(page.getByRole('radio', { name: new RegExp(en.ambience.scene.rain.name) })).toBeChecked();
  });

  test('fades out and pauses when the tab is hidden, and comes back when it returns', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await soundButton(page).click();
    await expect.poll(() => ctxState(page)).toBe('running');
    const hide = (hidden: boolean) => page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await expect.poll(() => ctxTime(page), { timeout: 8000 }).toBeGreaterThan(0.3); // the sound is really playing
    await hide(true);
    await expect.poll(() => ctxState(page), { timeout: 8000 }).toBe('suspended');
    await hide(false);
    await expect.poll(() => ctxState(page), { timeout: 8000 }).toBe('running');
  });

  test('the supervisor pages, the sign-in page and the public entry page have no sound button and make no sound', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('e2e-fake-user', 'sup-triage'));
    await page.goto(`${SUP}/supervisor`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await expect(page.getByRole('button', { name: en.ambience.label, exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: en.ambience.options })).toHaveCount(0);
    for (const url of [`${GUEST}/login`, `${GUEST}/`, `${GUEST}/s/foundations`]) {
      await page.goto(url);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await expect(page.getByRole('button', { name: en.ambience.label, exact: true }), url).toHaveCount(0);
    }
    expect(await contexts(page)).toBe(0);
  });

  test('a self-study learner has the button on practice pages and not on the sign-in page', async ({ page }) => {
    await page.goto(`${GUEST}/`);
    await page.getByRole('button', { name: 'Practise without an account' }).click();
    await expect(page.getByRole('note')).toContainText('Self-study mode');
    await expect(soundButton(page)).toBeVisible();
    expect(await contexts(page)).toBe(0);
    await page.goto(`${GUEST}/login`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await expect(soundButton(page)).toHaveCount(0);
  });

  test('Traditional Chinese labels', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hant'));
    await page.goto('/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await expect(soundButton(page, zhHant.ambience)).toBeVisible();
    await page.getByRole('button', { name: zhHant.ambience.options }).click();
    await expect(page.getByText(zhHant.ambience.note)).toBeVisible();
  });
});

test.describe('focus mode', () => {
  for (const path of ['/m/intake/drills/easy', '/m/intake/walkthrough/intake-s1']) {
    test(`hides the header navigation and footer on ${path}, and Esc brings them back`, async ({ page }) => {
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).waitFor();
      const brand = page.locator('.site-header .brand');
      const footer = page.locator('.site-footer');
      await expect(brand).toBeVisible();
      await expect(footer).toBeVisible();
      const button = page.locator('.focus-btn');
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(brand).toBeHidden();
      await expect(page.locator('.lang-switches')).toBeHidden();
      await expect(footer).toBeHidden();
      await expect(page.locator('html')).toHaveAttribute('data-focus', 'on');
      // A reading column: narrow and centred.
      const box = (await page.locator('main').boundingBox())!;
      expect(box.width).toBeLessThanOrEqual(38 * 16 + 1);
      expect(Math.abs(box.x + box.width / 2 - 1280 / 2)).toBeLessThan(40);
      // The paper turns slightly warm (red above blue by more than the normal near-grey).
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor), { timeout: 3000 }).toBe('rgb(246, 240, 228)');
      await page.keyboard.press('Escape');
      await expect(brand).toBeVisible();
      await expect(footer).toBeVisible();
      await expect(button).toHaveAttribute('aria-pressed', 'false');
      await expect(button).toBeFocused();
    });
  }

  test('the button is not on the module page, and focus mode ends when the learner leaves the questions', async ({ page }) => {
    await page.goto('/m/intake');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await expect(page.locator('.focus-btn')).toHaveCount(0);
    await page.goto('/m/intake/drills/easy');
    await page.locator('.focus-btn').click();
    await page.getByRole('link', { name: /back to module/i }).click();
    await page.getByRole('heading', { level: 1 }).waitFor();
    await expect(page.locator('.site-header .brand')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-focus', 'off');
  });

  test('the header keeps one row: sound control and the exit button; the button changes its name; no soundscape note beside it', async ({ page }) => {
    await page.addInitScript(spyOnAudio);
    await page.goto('/m/intake/drills/easy');
    const toggle = page.locator('.focus-btn');
    await expect(toggle).toHaveText(en.focusMode.label);
    await expect(page.locator('.practice-tools')).toHaveCount(0);
    await expect(page.locator('main').getByText(en.ambience.note)).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveText(en.focusMode.exit);
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await soundButton(page).click();
    await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(en.ambience.note)).toHaveCount(0); // only inside the panel, which is closed
    const [a, b] = await Promise.all([soundButton(page).boundingBox(), toggle.boundingBox()]);
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(10); // same row
    await expect(page.locator('.esc-hint')).toBeVisible(); // mouse and keyboard: the Esc hint shows
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test('no Esc hint, and the client\'s words are on the first screen', async ({ page }) => {
      await page.goto('/m/intake/drills/easy');
      await page.locator('textarea').waitFor();
      const line = (await page.locator('.client-line').boundingBox())!;
      expect(line.y + line.height).toBeLessThan(844); // the client's words are on the first screen
      await page.locator('.focus-btn').click();
      await expect(page.locator('.esc-hint')).toBeHidden();
    });
  });
});

test.describe('page changes', () => {
  const countTransitions = () => {
    const w = window as unknown as { __vt: number };
    w.__vt = 0;
    const doc = document as unknown as { startViewTransition?: (...a: unknown[]) => unknown };
    const real = doc.startViewTransition?.bind(document);
    if (real) doc.startViewTransition = (...a: unknown[]) => { w.__vt++; return real(...a); };
  };
  const transitions = (page: Page) => page.evaluate(() => (window as unknown as { __vt: number }).__vt);

  test('following a link fades between pages with the browser\'s view transition', async ({ page }) => {
    await page.addInitScript(countTransitions);
    await page.goto('/');
    await page.getByRole('link', { name: 'Intake (fixture)', exact: true }).click();
    await expect(page).toHaveURL(/\/s\/foundations\/m\/intake$/);
    await page.getByRole('heading', { level: 1 }).waitFor();
    expect(await transitions(page)).toBeGreaterThanOrEqual(1);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });
    test('startViewTransition is never called, and links still work', async ({ page }) => {
      await page.addInitScript(countTransitions);
      await page.goto('/');
      await page.getByRole('link', { name: 'Intake (fixture)', exact: true }).click();
      await expect(page).toHaveURL(/\/s\/foundations\/m\/intake$/);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.getByRole('link', { name: /session 1/i }).click();
      await expect(page).toHaveURL(/walkthrough/);
      expect(await transitions(page)).toBe(0);
    });
  });
});

// Nothing runs off the side of a phone, with the sound control at its largest: the hint, the panel open, focus mode with sound on.
for (const width of [320, 390]) {
  test.describe(`${width}px wide`, () => {
    test.use({ viewport: { width, height: 800 } });
    const noOverflow = async (page: Page, where: string) => {
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(sw, where).toBeLessThanOrEqual(cw);
    };

    for (const locale of ['en', 'zh-Hant'] as const) {
      test(`${locale}: no sideways scroll with the hint, the panel, and focus mode`, async ({ page }) => {
        await page.addInitScript(spyOnAudio);
        await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), locale);
        const s = locale === 'en' ? en : zhHant;
        await page.goto('/');
        await page.getByRole('heading', { level: 1 }).waitFor();
        await expect(page.locator('.ambience-hint')).toBeVisible();
        await noOverflow(page, 'hint');
        await page.getByRole('button', { name: s.ambience.options }).click();
        await expect(page.locator('.ambience-panel')).toBeVisible();
        await noOverflow(page, 'panel');
        await page.getByRole('button', { name: s.ambience.label, exact: true }).click();
        await page.goto('/m/intake/drills/easy');
        await page.locator('textarea').waitFor();
        await page.locator('.focus-btn').click();
        await page.getByRole('button', { name: s.ambience.label, exact: true }).click();
        await page.getByRole('button', { name: s.ambience.options }).click();
        await noOverflow(page, 'focus mode with panel');
        await page.goto('/m/intake/walkthrough/intake-s1');
        await page.getByRole('radio').first().waitFor();
        await noOverflow(page, 'walkthrough');
      });
    }
  });
}
