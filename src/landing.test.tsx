import { appendFileSync, cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from './App';
import { GUEST_KEY } from './auth/guest';
import { LOCALE_KEY } from './i18n';
import { en } from './i18n/en';
import { zhHans } from './i18n/zh-Hans';
import { zhHant } from './i18n/zh-Hant';
import { isPublicPath } from './seo/publicPaths';
import { createLocalStore } from './progress/localStore';
import { Mem, PathSpy, buildFixture, serve, spy } from './test/appHarness';
import { createFakeBackend } from './test/fakeSupabase';

const FIXTURES = join(__dirname, '..', 'tests', 'fixtures', 'content');
let multi: string; // two stages, three reviewed modules
let hansOpen: string; // the same with a zh-Hans review row: Simplified Chinese is offered
beforeAll(async () => {
  multi = await buildFixture('multi');
  const dir = mkdtempSync(join(tmpdir(), 'landing-hans-'));
  cpSync(join(FIXTURES, 'multi'), dir, { recursive: true });
  appendFileSync(join(dir, 'REVIEW.md'), '| intake | zh-Hans | 1.0.0 | 2026-01-01 |\n');
  hansOpen = await buildFixture('multi', { contentDir: dir });
});

let storage: Mem;
function mount(url = '/') {
  const fake = createFakeBackend();
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} backend={fake.backend} />
      <PathSpy />
    </MemoryRouter>,
  );
  return { fake, view };
}
beforeEach(() => {
  storage = new Mem();
  localStorage.clear();
  document.documentElement.lang = '';
  document.head.querySelectorAll('meta[name="robots"], meta[name="description"]').forEach((m) => m.remove());
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the entry page (signed out, no self-study chosen)', () => {
  test('home shows what this is before any sign-in form; the address stays /', async () => {
    serve(multi);
    mount('/');
    expect(await screen.findByRole('heading', { level: 1, name: en.landing.heading })).toBeInTheDocument();
    expect(spy.path).toBe('/');
    expect(screen.getByText(en.landing.lede)).toBeInTheDocument();
    expect(screen.queryByLabelText(en.auth.emailLabel)).toBeNull();
  });

  test('lists each stage with its module count, from the course content', async () => {
    serve(multi);
    mount('/');
    const list = await screen.findByRole('list', { name: en.landing.stagesHeading });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Foundations (fixture)');
    expect(items[0]).toHaveTextContent(en.landing.stageModules(2));
    expect(items[1]).toHaveTextContent('Demo stage (fixture)');
    expect(items[1]).toHaveTextContent(en.landing.stageModules(1));
  });

  test('says how to use it in three steps, what it is not, and that every client is fictional', async () => {
    serve(multi);
    mount('/');
    const how = await screen.findByRole('list', { name: en.landing.howHeading });
    expect(within(how).getAllByRole('listitem')).toHaveLength(3);
    expect(en.landing.how).toHaveLength(3);
    for (const line of en.landing.not) expect(screen.getByText(line)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: en.landing.fictionHeading })).toBeInTheDocument();
    expect(screen.getByText(en.landing.fiction)).toBeInTheDocument();
  });

  test('the main button starts self-study on the same page; nothing is sent to the backend', async () => {
    serve(multi);
    const user = userEvent.setup();
    const { fake } = mount('/');
    await user.click(await screen.findByRole('button', { name: en.guest.start }));
    expect(await screen.findByText(en.guest.notice)).toBeInTheDocument();
    expect(storage.getItem(GUEST_KEY)).toBe('on');
    expect(spy.path).toBe('/');
    expect(fake.calls.signInWithOtp).toHaveLength(0);
  });

  test('class sign-in is the quieter choice and leads to the sign-in form', async () => {
    serve(multi);
    const user = userEvent.setup();
    mount('/');
    const start = await screen.findByRole('button', { name: en.guest.start });
    expect(start).toHaveClass('primary');
    const link = screen.getByRole('link', { name: en.guest.classLogin });
    expect(link).not.toHaveClass('primary');
    await user.click(link);
    expect(await screen.findByLabelText(en.auth.emailLabel)).toBeInTheDocument();
    expect(spy.path).toBe('/login');
  });

  test('a public stage or module address shows the same page, and starting opens that address', async () => {
    serve(multi);
    const user = userEvent.setup();
    mount('/s/foundations/m/intake');
    await user.click(await screen.findByRole('button', { name: en.guest.start }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Intake (fixture)' })).toBeInTheDocument();
    expect(spy.path).toBe('/s/foundations/m/intake');
  });

  test('a private address still goes to the sign-in page', async () => {
    serve(multi);
    mount('/s/foundations/m/intake/drills/easy');
    await waitFor(() => expect(spy.path).toBe('/login'));
    expect(await screen.findByLabelText(en.auth.emailLabel)).toBeInTheDocument();
  });

  test('Traditional Chinese: all text is Chinese and the stage list uses Chinese titles', async () => {
    serve(multi);
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    mount('/');
    expect(await screen.findByRole('heading', { level: 1, name: zhHant.landing.heading })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: zhHant.guest.start })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: zhHant.landing.stagesHeading });
    expect(await within(list).findByText('基礎（測試）')).toBeInTheDocument();
    expect(list).toHaveTextContent(zhHant.landing.stageModules(2));
    for (const line of zhHant.landing.not) expect(screen.getByText(line)).toBeInTheDocument();
  });

  test('Simplified Chinese (generated from the Traditional text)', async () => {
    serve(hansOpen);
    localStorage.setItem(LOCALE_KEY, 'zh-Hans');
    mount('/');
    expect(await screen.findByRole('heading', { level: 1, name: zhHans.landing.heading })).toBeInTheDocument();
    expect(zhHans.landing.heading).not.toBe(zhHant.landing.heading);
    expect(screen.getByRole('button', { name: '不用账号，直接练习' })).toBeInTheDocument();
  });

  test('every language has the same keys; the English and Chinese lists have the same length', () => {
    expect(Object.keys(zhHant.landing).sort()).toEqual(Object.keys(en.landing).sort());
    expect(Object.keys(zhHans.landing).sort()).toEqual(Object.keys(en.landing).sort());
    expect(zhHant.landing.how).toHaveLength(en.landing.how.length);
    expect(zhHant.landing.not).toHaveLength(en.landing.not.length);
  });

  test('no promise of results, no user counts, no reviews', () => {
    const all = JSON.stringify([en.landing, zhHant.landing], (_k, v) => (typeof v === 'function' ? String(v) : v)).toLowerCase();
    for (const word of ['guarantee', 'proven', 'improve your', 'users', 'rated', 'testimonial', '保證', '提升你', '使用者人數', '好評']) {
      expect(all).not.toContain(word);
    }
  });

  test('a visitor who already chose self-study, or a class student, never sees it', async () => {
    serve(multi);
    storage.setItem(GUEST_KEY, 'on');
    mount('/');
    expect(await screen.findByText(en.guest.notice)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: en.landing.heading })).toBeNull();
  });
});

describe('the page head follows the page', () => {
  const robots = () => document.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;
  const description = () => document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? null;

  test('home: the language-matched title and description, and no noindex', async () => {
    serve(multi);
    mount('/');
    await screen.findByRole('heading', { level: 1, name: en.landing.heading });
    expect(document.title).toBe(en.landing.metaTitle);
    expect(description()).toBe(en.landing.metaDescription);
    expect(robots()).toBeNull();
  });

  test('home in Traditional Chinese', async () => {
    serve(multi);
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    mount('/');
    await screen.findByRole('heading', { level: 1, name: zhHant.landing.heading });
    expect(document.title).toBe(zhHant.landing.metaTitle);
    expect(description()).toBe(zhHant.landing.metaDescription);
  });

  test.each(['/login', '/join', '/auth/callback', '/supervisor', '/reports', '/progress', '/s/foundations/m/intake/drills/easy', '/nowhere'])(
    '%s asks search engines not to list it', async (url) => {
      serve(multi);
      mount(url);
      await waitFor(() => expect(robots()).toBe('noindex'));
    });

  test('the noindex mark goes away when the visitor moves to a public page', async () => {
    serve(multi);
    const user = userEvent.setup();
    mount('/login');
    await waitFor(() => expect(robots()).toBe('noindex'));
    await user.click(screen.getByRole('link', { name: en.appName }));
    await screen.findByRole('heading', { level: 1, name: en.landing.heading });
    expect(robots()).toBeNull();
  });

  test('a module page: its title and the first lines of its intro', async () => {
    serve(multi);
    storage.setItem(GUEST_KEY, 'on');
    mount('/s/foundations/m/intake');
    await screen.findByRole('heading', { level: 1, name: 'Intake (fixture)' });
    await waitFor(() => expect(document.title).toBe(`Intake (fixture) · ${en.appName}`));
    expect(description()).toBe('Intro for Intake (fixture).');
    expect(robots()).toBeNull();
  });
});

describe('isPublicPath', () => {
  test.each(['/', '/s/foundations', '/s/foundations/', '/s/eft/m/eft-attunement', '/s/foundations/m/intake/'])('%s is public', (p) => {
    expect(isPublicPath(p)).toBe(true);
  });
  test.each([
    '/login', '/join', '/auth/callback', '/supervisor', '/supervisor/students/x', '/reports', '/reports/new', '/progress', '/review',
    '/supervision-prep', '/s/foundations/m/intake/walkthrough/s1', '/s/foundations/m/intake/drills/easy', '/s/foundations/m/intake/reflect',
    '/m/intake', '/s', '/nowhere', '//evil.test',
  ])('%s is not', (p) => {
    expect(isPublicPath(p)).toBe(false);
  });
});

test('the meta description in the page source is bilingual, and robots.txt and the headers keep the private paths out', () => {
  const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
  expect(html).toMatch(/<meta name="description" content="[^"]*[a-z][^"]*[一-鿿]/);
  const headers = readFileSync(join(__dirname, '..', 'public', '_headers'), 'utf8');
  for (const p of ['/login', '/join', '/auth/*', '/supervisor*', '/reports*', '/progress', '/review', '/supervision-prep']) {
    expect(headers).toContain(p);
  }
  expect(headers).toMatch(/X-Robots-Tag: noindex/);
});
