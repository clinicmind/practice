import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

// The entry page and the search and sharing files, on the production builds.
//  - port 4180 (dist-guest): fixture content, cloud mode, nobody signed in: the entry page shows.
//  - dist-real (read from disk): the real course, built the way the live site is: the sitemap and robots.txt.
const BASE = 'http://127.0.0.1:4180';
const LIVE = 'https://practice.clinicmind-inquire.workers.dev';
const LANGS = [
  { locale: 'en', heading: 'Deliberate practice for trainee therapists', start: 'Practise without an account', login: 'Class sign-in' },
  { locale: 'zh-Hant', heading: '給受訓治療師的刻意練習', start: '不用帳號，直接練習', login: '班級登入' },
] as const;

test.use({ baseURL: BASE, reducedMotion: 'reduce' });

async function noOverflow(page: Page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
}

for (const L of LANGS) {
  for (const width of [1280, 360]) {
    test(`entry page in ${L.locale} at ${width}px: says what this is, main button first, no sideways scroll, no axe violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), L.locale);
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1, name: L.heading })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4); // stages, how, not, fiction
      await expect(page.getByRole('list').first()).toBeVisible();
      await expect(page.getByLabel(/email|電郵/i)).toHaveCount(0); // the form is one click away
      const start = page.getByRole('button', { name: L.start });
      const login = page.getByRole('link', { name: L.login });
      await expect(start).toHaveClass(/primary/);
      const [a, b] = [await start.boundingBox(), await login.boundingBox()];
      expect(a!.y).toBeLessThanOrEqual(b!.y); // the main button comes first
      await noOverflow(page);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect(r.violations.map((v) => `${v.impact} ${v.id}`)).toEqual([]);
    });
  }
}

test('the main button opens self-study on the same address; class sign-in opens the form', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practise without an account' }).click();
  await expect(page.getByRole('note')).toContainText('Self-study mode');
  await expect(page).toHaveURL(`${BASE}/`);
  await page.getByRole('link', { name: 'Class sign-in' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('a shared module address shows the entry page and starting opens that module', async ({ page }) => {
  await page.goto('/s/foundations/m/intake');
  await expect(page.getByRole('heading', { level: 1, name: 'Deliberate practice for trainee therapists' })).toBeVisible();
  await page.getByRole('button', { name: 'Practise without an account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Intake (fixture)' })).toBeVisible();
  await expect(page).toHaveURL(`${BASE}/s/foundations/m/intake`);
});

test('no tracker and no cookie: only this site is contacted, and none is set', async ({ page, context }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  hosts.delete('127.0.0.1:4180');
  hosts.delete('guest-test.invalid'); // the cloud-mode session check; it does not exist and nothing is sent that matters
  expect([...hosts]).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.locator('script[src^="http"], iframe').count()).toBe(0);
});

test.describe('link previews and search engines (built files)', () => {
  test('the home page head has the Open Graph and Twitter tags, and the image is a real 1200 × 630 PNG', async ({ page, request }) => {
    await page.goto('/');
    const get = (sel: string) => page.locator(sel).first().getAttribute('content');
    expect(await get('meta[property="og:title"]')).toContain('ClinicMind Practice');
    expect(await get('meta[property="og:description"]')).toMatch(/trainee therapists[\s\S]*給受訓治療師/);
    expect(await get('meta[name="twitter:card"]')).toBe('summary_large_image');
    const image = (await get('meta[property="og:image"]'))!;
    expect(image).toBe(`${LIVE}/og-image.png`);
    expect(await get('meta[name="twitter:image"]')).toBe(image);
    const res = await request.get('/og-image.png');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
    const body = await res.body();
    expect([body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(await page.locator('html').getAttribute('lang')).toBe('en');
  });

  test('a module address has its own title, description and canonical address in the page the server sends', async ({ request }) => {
    const html = await (await request.get('/s/foundations/m/intake')).text();
    expect(html).toContain('<title>Intake (fixture) · ClinicMind Practice</title>');
    expect(html).toContain('<meta name="description" content="Intro for Intake (fixture)." />');
    expect(html).toContain(`<link rel="canonical" href="${LIVE}/s/foundations/m/intake" />`);
    expect(html).toContain(`<meta property="og:url" content="${LIVE}/s/foundations/m/intake" />`);
  });

  test('robots.txt allows crawling and names the sitemap; the sitemap lists only public pages', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain(`Sitemap: ${LIVE}/sitemap.xml`);
    const xml = await (await request.get('/sitemap.xml')).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(LIVE, ''));
    expect(locs.sort()).toEqual(['/', '/s/foundations', '/s/foundations/m/alliance', '/s/foundations/m/intake']);
  });

  test('private pages carry noindex; public pages do not', async ({ page }) => {
    const robots = () => page.locator('meta[name="robots"]').first().getAttribute('content');
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(await robots()).toBe('noindex');
    await page.goto('/nowhere');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(await robots()).toBe('noindex');
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Deliberate practice for trainee therapists' })).toBeVisible();
    expect(await page.locator('meta[name="robots"]').count()).toBe(0);
  });

  test('the sitemap of the real course lists the three stages and every reviewed English module, and nothing private', async () => {
    if (!existsSync('dist-real/sitemap.xml')) test.skip(true, 'dist-real is built by the main e2e start-up');
    const xml = readFileSync('dist-real/sitemap.xml', 'utf8');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(LIVE, ''));
    // Distinct modules with an English review row (a module can be listed once per reviewed version).
    const reviewedEn = new Set(readFileSync('content/REVIEW.md', 'utf8').split('\n').filter((l) => /\|\s*en\s*\|/.test(l)).map((l) => l.split('|')[1].trim())).size;
    expect(locs.filter((p) => /^\/s\/[a-z]+$/.test(p)).sort()).toEqual(['/s/dbt', '/s/eft', '/s/foundations']);
    expect(locs.filter((p) => /\/m\//.test(p))).toHaveLength(reviewedEn);
    expect(locs).toHaveLength(1 + 3 + reviewedEn);
    for (const p of locs) expect(p).toMatch(/^\/$|^\/s\/[a-z-]+(\/m\/[a-z-]+)?$/);
    expect(existsSync('dist-real/s/eft/m/eft-attunement.html')).toBe(true);
    const robots = readFileSync('dist-real/robots.txt', 'utf8');
    expect(robots).toContain(`Sitemap: ${LIVE}/sitemap.xml`);
  });
});
