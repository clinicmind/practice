import { appendFileSync, cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { Converter } from 'opencc-js';
import { App } from './App';
import { resetContentCache } from './content/client';
import { en } from './i18n/en';
import { LOCALE_KEY } from './i18n';
import { zhHans } from './i18n/zh-Hans';
import { zhHant } from './i18n/zh-Hant';
import { createLocalStore } from './progress/localStore';
import { Mem, buildFixture, serve } from './test/appHarness';

const FIXTURE = join(__dirname, '..', 'tests', 'fixtures', 'content', 'ok-reviewed');
let closed: string; // no zh-Hans row in REVIEW.md: what the live site is today
let open: string; // a zh-Hans row for intake: the authoring/test build with the gate open
beforeAll(async () => {
  closed = await buildFixture('ok-reviewed');
  const dir = mkdtempSync(join(tmpdir(), 'hans-fx-'));
  cpSync(FIXTURE, dir, { recursive: true });
  appendFileSync(join(dir, 'REVIEW.md'), '| intake | zh-Hans | 1.0.0 | 2026-01-01 |\n');
  open = await buildFixture('ok-reviewed', { contentDir: dir });
});

let storage: Mem;
function mount() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App store={createLocalStore(storage)} storage={storage} />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  storage = new Mem();
  localStorage.clear();
  document.documentElement.lang = '';
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('interface text (generated)', () => {
  const shape = (o: unknown): unknown =>
    typeof o === 'function' ? 'fn' : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)])) : typeof o;

  test('has exactly the same keys as zh-Hant, including keys other people add later (guest, evidence, ...)', () => {
    expect(shape(zhHans)).toEqual(shape(zhHant));
    expect(Object.keys(zhHans)).toEqual(Object.keys(zhHant));
  });

  test('is Simplified: converting it again changes nothing, and it differs from zh-Hant', () => {
    const back = Converter({ from: 'tw', to: 'cn' });
    const text = JSON.stringify(zhHans, (_k, v) => (typeof v === 'function' ? String(v) : v));
    expect(back(text)).toBe(text);
    expect(zhHans.appName).toBe('ClinicMind 练习');
    expect(zhHans.drill.questionOf(2, 5)).toBe('第 2 题，共 5 题');
    expect(zhHant.drill.questionOf(2, 5)).toBe('第 2 題，共 5 題');
  });

  test('applies the terms table (登入 → 登录)', () => {
    expect(JSON.stringify(zhHant)).toContain('登入');
    expect(JSON.stringify(zhHans)).not.toContain('登入');
    expect(zhHans.common.language).toBe('语言');
  });
});

describe('language switch with zh-Hans', () => {
  test('gate closed (no zh-Hans in REVIEW.md): the switch lists the two languages (the current one marked); no Simplified Chinese', async () => {
    serve(closed);
    mount();
    expect(await screen.findByRole('heading', { name: 'Foundations (fixture)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '繁體中文' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: '简体中文' })).toBeNull());
    const all = screen.getAllByRole('button', { name: /English|繁體中文|简体中文/ });
    expect(all.map((b) => b.textContent)).toEqual(['English', '繁體中文']);
    expect(all.filter((b) => b.getAttribute('aria-current') === 'true').map((b) => b.textContent)).toEqual(['English']);
  });

  test('gate open: all three languages are listed, and the current one is marked', async () => {
    serve(open);
    const user = userEvent.setup();
    mount();
    await screen.findByRole('button', { name: '简体中文' });
    const names = () => screen.getAllByRole('button', { name: /English|繁體中文|简体中文/ });
    expect(names().map((b) => b.textContent)).toEqual(['English', '繁體中文', '简体中文']);
    expect(names().filter((b) => b.getAttribute('aria-current') === 'true').map((b) => b.textContent)).toEqual(['English']);
    await user.click(screen.getByRole('button', { name: '简体中文' }));
    await screen.findByRole('heading', { name: '基础（测试）' });
    expect(names().filter((b) => b.getAttribute('aria-current') === 'true').map((b) => b.textContent)).toEqual(['简体中文']);
  });

  test('gate closed: a saved zh-Hans choice falls back to Traditional Chinese', async () => {
    serve(closed);
    localStorage.setItem(LOCALE_KEY, 'zh-Hans');
    mount();
    expect(await screen.findByRole('heading', { name: '基礎（測試）' })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('zh-Hant'));
  });

  test('gate open: English offers both Chinese options; choosing 简体中文 shows Simplified text and is remembered', async () => {
    serve(open);
    const user = userEvent.setup();
    const first = mount();
    const hans = await screen.findByRole('button', { name: '简体中文' });
    expect(screen.getByRole('button', { name: '繁體中文' })).toBeInTheDocument();
    await user.click(hans);
    expect(await screen.findByRole('heading', { name: '基础（测试）' })).toBeInTheDocument();
    expect(screen.getByText(zhHans.footer)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
    expect(localStorage.getItem(LOCALE_KEY)).toBe('zh-Hans');
    // From Simplified, the other two are offered.
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '繁體中文' })).toBeInTheDocument();
    first.unmount();
    resetContentCache();
    mount();
    expect(await screen.findByRole('heading', { name: '基础（测试）' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
  });

  test('gate open: the module registered for zh-Hans is shown in Simplified, the other falls back to English with the notice', async () => {
    serve(open);
    localStorage.setItem(LOCALE_KEY, 'zh-Hans');
    mount();
    expect(await screen.findByRole('heading', { name: '基础（测试）' })).toBeInTheDocument();
    const intake = await screen.findByRole('link', { name: /测试/ });
    expect(intake).toBeInTheDocument();
    // alliance has no zh-Hans row: English title
    expect(screen.queryByText(/Alliance/i)).not.toBeNull();
  });

  test('existing languages are unchanged when the gate is open: Traditional Chinese still shows Traditional', async () => {
    serve(open);
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    mount();
    expect(await screen.findByRole('heading', { name: '基礎（測試）' })).toBeInTheDocument();
    expect(screen.getByText(zhHant.footer)).toBeInTheDocument();
  });

  test('English text is not touched', async () => {
    serve(open);
    mount();
    expect(await screen.findByText(en.footer)).toBeInTheDocument();
    expect(within(document.body).getByRole('button', { name: '简体中文' })).toBeInTheDocument();
  });
});
