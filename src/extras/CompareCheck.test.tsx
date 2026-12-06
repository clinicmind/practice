import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { LOCALE_KEY } from '../i18n';
import { STORAGE_KEY, createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { COMPARE_KEY } from './compareCheck';

const t = en.compareCheck;
let built: string;
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let storage: Mem;
beforeEach(() => {
  storage = new Mem(); localStorage.clear(); sessionStorage.clear();
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  serve(built);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount(url: string, extras: boolean) {
  const store = createLocalStore(storage);
  render(<MemoryRouter initialEntries={[url]}><App store={store} storage={storage} extrasEnabled={extras} /></MemoryRouter>);
  return store;
}

describe('compare two responses (fixture module with one choice point)', () => {
  test('with the extras off there is no card', async () => {
    mount('/s/foundations/m/intake', false);
    await screen.findByRole('heading', { name: 'Walkthrough' });
    expect(screen.queryByRole('heading', { name: t.heading })).not.toBeInTheDocument();
  });

  test('runs one round: two options, no rationale before choosing, both reasons after, result kept locally only', async () => {
    const user = userEvent.setup();
    const store = mount('/s/foundations/m/intake', true);
    await screen.findByRole('heading', { name: t.heading });
    expect(screen.getByText(t.intro)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.start }));
    await screen.findByRole('heading', { name: t.questionOf(1, 1) });
    expect(screen.getByText(/I am not sure where to start\./)).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByText('What the therapist actually said (d1).')).not.toBeInTheDocument();
    expect(screen.queryByText('Rationale for d1.')).not.toBeInTheDocument();
    expect(screen.queryByText(/Why A fits|Why C is weak/)).not.toBeInTheDocument();
    expect(screen.queryByText('Option B text')).not.toBeInTheDocument(); // workable is only used when there is no weak
    const confirm = screen.getByRole('button', { name: t.confirm });
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /Option A text/ }));
    await user.click(confirm);
    expect(screen.getByText(t.right)).toBeInTheDocument();
    expect(screen.getByText('Why A fits.')).toBeInTheDocument();
    expect(screen.getByText('Why C is weak.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.finish }));
    expect(await screen.findByText(t.score(1, 1))).toBeInTheDocument();
    expect(screen.getByText(t.resultNote)).toBeInTheDocument();
    expect(JSON.parse(storage.getItem(COMPARE_KEY) ?? localStorage.getItem(COMPARE_KEY) ?? '{}')['foundations/intake']).toMatchObject({ correct: 1, total: 1 });
    // Nothing reached the progress store, so no pass rule can see it.
    expect(await store.listAttempts()).toEqual([]);
    expect(await store.listDecisions()).toEqual([]);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  test('a wrong pick counts 0, and "try again" draws a fresh round', async () => {
    const user = userEvent.setup();
    mount('/s/foundations/m/intake', true);
    await user.click(await screen.findByRole('button', { name: t.start }));
    await user.click(await screen.findByRole('radio', { name: /Option C text/ }));
    await user.click(screen.getByRole('button', { name: t.confirm }));
    expect(screen.getByText(t.wrong)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.finish }));
    expect(await screen.findByText(t.score(0, 1))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.redo }));
    expect(await screen.findByRole('heading', { name: t.questionOf(1, 1) })).toBeInTheDocument();
  });

  test('the last result shows on the card next time', async () => {
    localStorage.setItem(COMPARE_KEY, JSON.stringify({ 'foundations/intake': { correct: 4, total: 5, at: '2026-12-01T00:00:00.000Z' } }));
    mount('/s/foundations/m/intake', true);
    expect(await screen.findByText(t.lastResult(4, 5))).toBeInTheDocument();
  });

  test('a Chinese interface shows the card and the score in Chinese', async () => {
    const user = userEvent.setup();
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    mount('/s/foundations/m/intake', true);
    await user.click(await screen.findByRole('button', { name: zhHant.compareCheck.start }));
    await screen.findByRole('heading', { name: zhHant.compareCheck.questionOf(1, 1) });
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: zhHant.compareCheck.confirm }));
    await user.click(screen.getByRole('button', { name: zhHant.compareCheck.finish }));
    expect(await screen.findByText(/^1 題中 [01] 題$/)).toBeInTheDocument();
  });
});

describe('both languages have the same strings', () => {
  test('same keys under compareCheck', () => {
    expect(Object.keys(zhHant.compareCheck).sort()).toEqual(Object.keys(en.compareCheck).sort());
  });
});
