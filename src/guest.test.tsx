import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { buildContent } from '../scripts/build-content';
import { App } from './App';
import { GUEST_KEY } from './auth/guest';
import { resetContentCache } from './content/client';
import { en } from './i18n/en';
import { zhHant } from './i18n/zh-Hant';
import { createLocalStore, STORAGE_KEY } from './progress/localStore';
import { buildFixture, serve } from './test/appHarness';
import { createFakeBackend, type FakeBackend, type ProfileRow } from './test/fakeSupabase';

const FX = join(__dirname, '..', 'tests', 'fixtures', 'content', 'ok-reviewed');
let built = '';
beforeAll(async () => {
  built = mkdtempSync(join(tmpdir(), 'guest-'));
  await buildContent({ contentDir: FX, outDir: built, locale: 'en' });
});

class Mem implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

beforeEach(() => {
  resetContentCache();
  localStorage.clear();
  vi.stubGlobal('fetch', async (url: string) => {
    const m = String(url).match(/content\/(.*)$/);
    const file = m ? join(built, m[1]) : '';
    if (!m || !existsSync(file)) return new Response('not found', { status: 404 });
    return new Response(readFileSync(file, 'utf8'), { status: 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

let path = '';
function PathSpy() { path = useLocation().pathname; return null; }
function renderApp(url: string, fake: FakeBackend, storage: Storage, opts: { reportsEnabled?: boolean } = {}) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} backend={fake.backend} reportsEnabled={opts.reportsEnabled} />
      <PathSpy />
    </MemoryRouter>,
  );
}

const ME = '11111111-1111-4111-8111-111111111111';
const STUDENT: ProfileRow = { id: ME, role: 'student', display_name: 'Pat', cohort_id: 'c1' };
const TEXT = 'I would reflect the worry and then ask what it is like to carry it.';

describe('self-study mode (no account)', () => {
  test('the sign-in page offers practice without an account, and explains where progress lives', async () => {
    const fake = createFakeBackend();
    // The home page is the entry page now (src/landing.test.tsx); the sign-in page is one click away and still offers it.
    renderApp('/login', fake, new Mem());
    expect(await screen.findByRole('heading', { name: en.auth.loginHeading })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.guest.start })).toBeInTheDocument();
    expect(screen.getByText(en.guest.limits)).toBeInTheDocument();
  });

  test('choosing it opens the course with no sign-in; the notice stays on every page', async () => {
    const user = userEvent.setup();
    const fake = createFakeBackend();
    const storage = new Mem();
    renderApp('/', fake, storage);
    await user.click(await screen.findByRole('button', { name: en.guest.start }));
    await waitFor(() => expect(path).toBe('/'));
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByText(en.guest.notice)).toBeInTheDocument();
    expect(storage.getItem(GUEST_KEY)).not.toBeNull();
    expect(fake.calls.signInWithOtp).toHaveLength(0);
  });

  test('the choice is remembered: a fresh load goes straight to the course', async () => {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    renderApp('/', createFakeBackend(), storage);
    expect(await screen.findByText(en.guest.notice)).toBeInTheDocument();
    expect(path).toBe('/');
  });

  test('progress is kept in the browser store, and is still there after a reload', async () => {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    await createLocalStore(storage).saveAttempt({ itemId: 'intake-e01', response: TEXT, criteriaMet: [true, true, true] });
    const first = renderApp('/m/intake', createFakeBackend(), storage);
    await screen.findByText(en.guest.notice);
    first.unmount();
    renderApp('/m/intake', createFakeBackend(), storage);
    expect(await screen.findByText(en.guest.notice)).toBeInTheDocument();
    expect((await createLocalStore(storage).listAttempts())).toHaveLength(1);
  });

  test('no supervisor, report or account entry points; those routes are not found', async () => {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    renderApp('/', createFakeBackend(), storage, { reportsEnabled: true });
    await screen.findByText(en.guest.notice);
    expect(screen.queryByRole('link', { name: en.reports.nav })).toBeNull();
    expect(screen.queryByRole('link', { name: en.auth.supervisorLink })).toBeNull();
    expect(screen.queryByRole('button', { name: en.auth.signOut })).toBeNull();
    expect(screen.getByRole('link', { name: en.guest.classLogin })).toBeInTheDocument();
  });

  test('a guest who opens /supervisor or /reports sees the not-found page', async () => {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    renderApp('/supervisor', createFakeBackend(), storage, { reportsEnabled: true });
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });

  test('every stage is open to a guest (no supervisor to open them)', async () => {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    const fake = createFakeBackend();
    renderApp('/', fake, storage);
    await screen.findByText(en.guest.notice);
    // A guest has no cohort, so the app must not read cohort_stages at all.
    expect(fake.db.reads.filter((r) => r.table === 'cohort_stages' || r.table === 'unlocks')).toHaveLength(0);
  });

  test('a stage no supervisor opened is open to a guest, and its module opens', async () => {
    serve(await buildFixture('multi'));
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    renderApp('/s/demo/m/demo-intro', createFakeBackend(), storage);
    expect(await screen.findByRole('heading', { name: /Demo intro/ })).toBeInTheDocument();
    expect(path).toBe('/s/demo/m/demo-intro');
  });

  test('the class sign-in link goes to the sign-in form, which still offers the guest option', async () => {
    const user = userEvent.setup();
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    renderApp('/', createFakeBackend(), storage);
    await user.click(await screen.findByRole('link', { name: en.guest.classLogin }));
    expect(await screen.findByRole('heading', { name: en.auth.loginHeading })).toBeInTheDocument();
    expect(path).toBe('/login');
  });

  test('Traditional Chinese has the same guest keys', () => {
    expect(Object.keys(zhHant.guest).sort()).toEqual(Object.keys(en.guest).sort());
  });
});

describe('a guest signs in to a class', () => {
  async function guestWithProgress() {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    const l = createLocalStore(storage);
    await l.saveAttempt({ itemId: 'intake-e01', response: TEXT, criteriaMet: [true, true, true] });
    await l.saveAttempt({ itemId: 'intake-e02', response: TEXT, criteriaMet: [true, true, false] });
    return storage;
  }

  test('asks first; "bring it in" copies the answers to the account, then clears this device', async () => {
    const user = userEvent.setup();
    const storage = await guestWithProgress();
    const fake = createFakeBackend();
    fake.profiles.set(ME, STUDENT);
    renderApp('/login', fake, storage);
    await screen.findByRole('button', { name: en.guest.start });
    act(() => fake.emit('SIGNED_IN', ME));
    expect(await screen.findByRole('heading', { name: en.guest.importHeading })).toBeInTheDocument();
    expect(fake.db.tables.attempts).toHaveLength(0); // nothing is written before the student agrees
    await user.click(screen.getByRole('button', { name: en.guest.importYes }));
    await screen.findByRole('heading', { level: 1 });
    expect(fake.db.tables.attempts).toHaveLength(2);
    expect(fake.db.tables.attempts[0]).toMatchObject({ user_id: ME });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(storage.getItem(GUEST_KEY)).toBeNull();
  });

  test('"start fresh" writes nothing, keeps the answers on this device, and does not ask again', async () => {
    const user = userEvent.setup();
    const storage = await guestWithProgress();
    const fake = createFakeBackend();
    fake.profiles.set(ME, STUDENT);
    const first = renderApp('/login', fake, storage);
    await screen.findByRole('button', { name: en.guest.start });
    act(() => fake.emit('SIGNED_IN', ME));
    await user.click(await screen.findByRole('button', { name: en.guest.importNo }));
    await screen.findByRole('heading', { level: 1 });
    expect(fake.db.tables.attempts).toHaveLength(0);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    first.unmount();
    fake.emit('SIGNED_IN', ME);
    renderApp('/', fake, storage);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: en.guest.importHeading })).toBeNull();
  });

  test('a guest with no saved answers is not asked anything', async () => {
    const storage = new Mem();
    storage.setItem(GUEST_KEY, 'on');
    const fake = createFakeBackend();
    fake.profiles.set(ME, STUDENT);
    renderApp('/login', fake, storage);
    await screen.findByRole('button', { name: en.guest.start });
    act(() => fake.emit('SIGNED_IN', ME));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: en.guest.importHeading })).toBeNull();
  });
});
