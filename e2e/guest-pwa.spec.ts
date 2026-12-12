import { expect, test, type Page } from '@playwright/test';

// The cloud-mode build (dist-guest, port 4180): Supabase is configured, but its address does not exist, so any
// request to it fails. Nobody is signed in. See playwright.config.ts.
const BASE = 'http://127.0.0.1:4180';
const BACKEND_HOST = 'guest-test.invalid';
const LONG = 'A response that is long enough to count.';

async function startGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practise without an account' }).click();
  await expect(page.getByRole('note')).toContainText('Self-study mode');
  await expect(page).toHaveURL(`${BASE}/`);
}

async function answerDrill(page: Page) {
  await page.getByRole('textbox', { name: /your response/i }).fill(LONG);
  await page.getByRole('button', { name: /submit response/i }).click();
  const boxes = page.getByRole('checkbox');
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await page.getByRole('button', { name: /save self-check/i }).click();
  await expect(page.getByText('Example response')).toBeVisible();
}

test.describe('self-study (no account)', () => {
  test.use({ baseURL: BASE });

  test('the sign-in page offers it, and says where progress lives; class sign-in is still the form', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Deliberate practice for trainee therapists' })).toBeVisible(); // the entry page (e2e/landing.spec.ts)
    await page.getByRole('link', { name: 'Class sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Practise without an account' })).toBeVisible();
    await expect(page.getByText(/saved only on this device/)).toBeVisible();
  });

  test('pick it, finish a question, reload: the progress is still there. No request goes to the backend', async ({ page }) => {
    const toBackend: string[] = [];
    page.on('request', (r) => { if (r.url().includes(BACKEND_HOST)) toBackend.push(r.url()); });
    await startGuest(page);
    await expect(page.getByRole('note')).toContainText('Self-study mode');
    await page.goto('/s/foundations/m/intake/drills/easy');
    await answerDrill(page);
    await page.goto('/s/foundations/m/intake');
    await expect(page.getByText('1 / 10 met')).toBeVisible();
    await page.reload();
    await expect(page.getByText('1 / 10 met')).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Self-study mode'); // still a guest after a reload
    expect(toBackend).toEqual([]);
  });

  test('no supervisor, report or AI entry; the supervisor address is not found; sign-in stays reachable', async ({ page }) => {
    await startGuest(page);
    await expect(page.getByRole('link', { name: 'Supervisor' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /reports/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    await page.goto('/supervisor');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await page.goto('/s/foundations/m/intake/drills/easy');
    await answerDrill(page);
    await expect(page.getByText(/AI/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Class sign-in' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('in Traditional Chinese the same notice and button are there', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hant'));
    await page.goto('/');
    await expect(page.getByRole('button', { name: '不用帳號，直接練習' })).toBeVisible();
    await page.getByRole('button', { name: '不用帳號，直接練習' }).click();
    await expect(page.getByRole('note')).toContainText('進度只存在這部裝置');
  });
});

test.describe('offline', () => {
  test.use({ baseURL: BASE, serviceWorkers: 'allow' });

  test('a module opened before opens again with no network, and a question can be answered', async ({ page, context }) => {
    await startGuest(page);
    // Online: open the module and the drill, answer one (this is also what fetches the example responses).
    await page.goto('/s/foundations/m/intake');
    await page.goto('/s/foundations/m/intake/drills/easy');
    await answerDrill(page);
    // The service worker must be installed and in control before the connection goes.
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.goto('/s/foundations/m/intake'); // via the worker, so the module file is cached too
    await expect(page.getByText('1 / 10 met')).toBeVisible();

    await context.setOffline(true);

    // Fresh load of a deep address, offline: the app shell, the module and the saved progress all come from this device.
    await page.goto('/s/foundations/m/intake');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('1 / 10 met')).toBeVisible();
    await page.getByRole('link', { name: /easy/i }).click();
    await answerDrill(page);
    await page.getByRole('button', { name: /next question/i }).click();
    // The answer made offline is saved on this device (two answers now), and shows after a reload with no network.
    const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('cm.practice.v1') ?? '{}').attempts ?? []).length);
    expect(await saved()).toBe(2);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await saved()).toBe(2);
    // The start page works too (stage list from the cache).
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await context.setOffline(false);
  });

  test('what is cached: the app shell, and only the content that was opened', async ({ page }) => {
    await startGuest(page);
    await page.goto('/s/foundations/m/intake');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.goto('/s/foundations/m/intake');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const cached = await page.evaluate(async () => {
      const out: Record<string, string[]> = {};
      for (const name of await caches.keys()) out[name] = (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname);
      return out;
    });
    const names = Object.keys(cached);
    const content = names.find((n) => n.startsWith('cm-content'))!;
    expect(content).toBeTruthy();
    expect(cached[content]).toContain('/content/en/stages.json');
    expect(cached[content]).toContain('/content/en/foundations/intake/module.json');
    expect(cached[content].some((p) => p.includes('/zh-Hant/'))).toBe(false); // nothing that was not opened
    const precache = names.find((n) => n.includes('precache'))!;
    expect(cached[precache].some((p) => p === '/index.html' || p === '/')).toBe(true);
    expect(cached[precache].some((p) => p.endsWith('.js'))).toBe(true);
    expect(cached[precache].some((p) => p.includes('cjk-'))).toBe(false); // the Chinese fonts are not part of the install
    // Nothing from the backend is ever cached.
    expect(Object.values(cached).flat().some((p) => p.includes('/rest/') || p.includes('/auth/v1'))).toBe(false);
    test.info().annotations.push({ type: 'cache', description: JSON.stringify(cached) });
  });
});
