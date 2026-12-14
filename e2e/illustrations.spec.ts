import { expect, test, type Page } from '@playwright/test';

// The illustrations (public/img/, src/illustrations/). Cloud-mode build (dist-guest, port 4180), fixture content.
// Pictures belong where students orient, wait or have just finished. They never go on a walkthrough or inside a
// practice question, where the client's words and the student's answer are the whole point.
const BASE = 'http://127.0.0.1:4180';
const LONG = 'A response that is long enough to count.';
test.use({ baseURL: BASE, reducedMotion: 'reduce' });

/** Scrolls each /img/ picture into view (they are lazy) and checks that it loaded as a real image. */
async function allPicturesLoad(page: Page, expected: number) {
  const pics = page.locator('main img[src^="/img/"]');
  await expect(pics).toHaveCount(expected);
  for (let i = 0; i < expected; i++) {
    const pic = pics.nth(i);
    if (!(await pic.isVisible())) continue; // e.g. the sign-in picture is hidden on a phone
    await pic.scrollIntoViewIfNeeded();
    await expect.poll(() => pic.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { message: await pic.getAttribute('src') ?? '' }).toBe(true);
  }
}

function watchImages(page: Page) {
  const bad: string[] = [];
  page.on('response', (r) => {
    if (!new URL(r.url()).pathname.startsWith('/img/') || r.status() === 304) return; // 304: already in the browser cache
    if (r.status() !== 200 || !/^image\/webp/.test(r.headers()['content-type'] ?? '')) bad.push(`${r.status()} ${r.url()}`);
  });
  return bad;
}

async function startGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practise without an account' }).click();
  await expect(page.getByRole('note')).toContainText('Self-study mode');
}

test('entry page: hero (eager, with alt), stage cover, three step pictures and the fiction note all load; no 404', async ({ page }) => {
  const bad = watchImages(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What you can practise' })).toBeVisible();
  const hero = page.locator('img[src^="/img/landing-hero-"]');
  await expect(hero).toHaveAttribute('loading', 'eager');
  await expect(hero).toHaveAttribute('alt', /quiet therapy room/);
  await expect(page.locator('main img[loading="lazy"][src^="/img/"]')).toHaveCount(5); // stage cover, 3 steps, fiction note
  await expect(page.locator('main img[src^="/img/"]:not([alt=""])')).toHaveCount(1); // only the hero speaks to a screen reader
  await allPicturesLoad(page, 6);
  expect(bad).toEqual([]);
});

test('stage, module, sign-in, not found and an empty "My progress" show their pictures; all load', async ({ page }) => {
  const bad = watchImages(page);
  await page.goto('/login');
  await allPicturesLoad(page, 1);
  await startGuest(page);
  await page.goto('/s/foundations');
  await expect(page.locator('main img[src^="/img/stage-foundations-"]')).toHaveCount(1);
  await allPicturesLoad(page, 1);
  await page.goto('/s/foundations/m/intake');
  await allPicturesLoad(page, 3); // one stone icon per level
  await page.goto('/progress');
  await expect(page.locator('main img[src^="/img/empty-progress-"]')).toHaveCount(1);
  await allPicturesLoad(page, 1);
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await allPicturesLoad(page, 1);
  expect(bad).toEqual([]);
});

test('no picture on a walkthrough, and none inside a practice question: only the level icon in the page title', async ({ page }) => {
  await startGuest(page);
  await page.goto('/s/foundations/m/intake/walkthrough/intake-s1');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(0);

  await page.goto('/s/foundations/m/intake/drills/easy');
  await expect(page.getByRole('textbox', { name: /your response/i })).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(1);
  await expect(page.locator('main h1 img[src^="/img/level-1-"]')).toHaveCount(1);
  await page.getByRole('textbox', { name: /your response/i }).fill(LONG);
  await page.getByRole('button', { name: /submit response/i }).click();
  await page.getByRole('checkbox').nth(0).check();
  await page.getByRole('checkbox').nth(1).check();
  await page.getByRole('button', { name: /save self-check/i }).click();
  await expect(page.getByText('Example response')).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(1); // the example response and the self-check: still no picture
});

test('the end of a level shows the seedling in its message card', async ({ page }) => {
  await startGuest(page);
  await page.goto('/s/foundations/m/intake/drills/easy');
  for (let i = 0; i < 10; i++) {
    await page.getByRole('textbox', { name: /your response/i }).fill(LONG);
    await page.getByRole('button', { name: /submit response/i }).click();
    await page.getByRole('checkbox').nth(0).check();
    await page.getByRole('checkbox').nth(1).check();
    await page.getByRole('button', { name: /save self-check/i }).click();
    await page.getByRole('button', { name: /next question/i }).click();
  }
  const card = page.locator('.level-done');
  await expect(card).toContainText('You have reached the end of this level.');
  await expect(card.locator('img[src^="/img/level-complete-"]')).toHaveAttribute('alt', '');
  await allPicturesLoad(page, 2); // the level icon and the seedling
});
