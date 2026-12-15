import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { safeReturn } from './WarmupPage';

const w = en.deliberate.warmup;
let built: string;
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let storage: Mem;
beforeEach(() => {
  storage = new Mem();
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  serve(built);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount(url: string, on: boolean) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} deliberateEnabled={on} />
    </MemoryRouter>,
  );
}

describe('the five-minute warm-up, switch off', () => {
  test('/practice/warmup does not exist and a level shows no warm-up link', async () => {
    mount('/practice/warmup', false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });
  test('no warm-up link on a level', async () => {
    mount('/s/foundations/m/intake/drills/easy', false);
    await screen.findByRole('textbox', { name: /your response/i });
    expect(screen.queryByRole('link', { name: w.levelLink })).not.toBeInTheDocument();
  });
});

describe('the five-minute warm-up', () => {
  test('a level offers it before the first question, and comes back to the level', async () => {
    mount('/s/foundations/m/intake/drills/easy', true);
    const link = await screen.findByRole('link', { name: w.levelLink });
    expect(link).toHaveAttribute('href', `/practice/warmup?from=${encodeURIComponent('/s/foundations/m/intake/drills/easy')}`);
  });
  test('the guide links to it', async () => {
    mount('/practice', true);
    expect(await screen.findByRole('link', { name: w.guideLink })).toHaveAttribute('href', '/practice/warmup');
  });

  test('four steps on one moment with M, then one possible reply, and nothing is stored', async () => {
    const user = userEvent.setup();
    mount(`/practice/warmup?from=${encodeURIComponent('/s/foundations/m/intake/drills/easy')}`, true);
    expect(await screen.findByRole('heading', { level: 1, name: w.heading })).toBeInTheDocument();
    for (const line of w.scene) expect(screen.getByText(line.text)).toBeInTheDocument();
    expect(w.steps).toHaveLength(4);
    for (const [i, step] of w.steps.entries()) {
      expect(screen.getByRole('heading', { level: 2, name: step.title })).toBeInTheDocument();
      expect(screen.getByText(w.stepOf(i + 1, 4))).toBeInTheDocument();
      // The minute is a suggestion, never a lock: the next step is always one press away.
      await user.type(screen.getByRole('textbox', { name: step.title }), 'a fictional note');
      await user.click(screen.getByRole('button', { name: i < 3 ? w.next : w.finish }));
    }
    expect(screen.getByRole('heading', { level: 2, name: w.example.heading })).toBeInTheDocument();
    expect(screen.getByText(w.example.reply)).toBeInTheDocument();
    expect(screen.getByText(w.example.yours)).toBeInTheDocument();
    expect(screen.getByText('a fictional note')).toBeInTheDocument();
    expect(screen.getByText(w.example.why)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: w.back })).toHaveAttribute('href', '/s/foundations/m/intake/drills/easy');
    expect(storage.length).toBe(0);
    expect(JSON.stringify({ ...localStorage })).not.toContain('a fictional note');
  });

  test('it can be skipped at any step', async () => {
    const user = userEvent.setup();
    mount('/practice/warmup', true);
    await user.click(await screen.findByRole('button', { name: w.next }));
    expect(screen.getByRole('link', { name: w.skip })).toHaveAttribute('href', '/practice');
  });
});

describe('safeReturn: only a page of this app', () => {
  test.each([
    ['/s/foundations/m/intake/drills/easy', '/s/foundations/m/intake/drills/easy'],
    [null, null],
    ['https://example.com/', null],
    ['//example.com/x', null],
    ['/\\example.com', null],
    ['javascript:alert(1)', null],
  ])('%s', (from, want) => expect(safeReturn(from)).toBe(want));
});

test('both languages have the same scene and four steps', () => {
  expect(zhHant.deliberate.warmup.scene).toHaveLength(en.deliberate.warmup.scene.length);
  expect(zhHant.deliberate.warmup.steps).toHaveLength(4);
});
