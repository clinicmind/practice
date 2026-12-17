import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { deliberateFlag } from './DeliberateContext';
import { LOG_KEY, appendLog, loadLog, weekSummary } from './log';

const d = en.deliberate;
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

async function mount(url: string, on: boolean, seedAll = false) {
  const store = createLocalStore(storage);
  if (seedAll) for (let i = 1; i <= 10; i++) await store.saveAttempt({ itemId: `intake-e${String(i).padStart(2, '0')}`, response: 'I would reflect the worry and ask what it is like to carry it.', criteriaMet: [true, true, false] });
  render(
    <MemoryRouter initialEntries={[url]}>
      <App store={store} storage={storage} deliberateEnabled={on} />
    </MemoryRouter>,
  );
}
const nextAll = async (user: ReturnType<typeof userEvent.setup>) => {
  for (let i = 0; i < 10; i++) await user.click(await screen.findByRole('button', { name: en.drill.next }));
  await screen.findByText(en.drillsPage.levelDone);
};

describe('deliberateFlag: on unless the build says "false" (owner opened it to students 2026-12-17)', () => {
  test.each([[{}, true], [{ VITE_PRACTICE_DELIBERATE: 'false' }, false], [{ VITE_PRACTICE_DELIBERATE: 'true' }, true]])('%j', (env, want) => expect(deliberateFlag(env)).toBe(want));
});

describe('with the switch off (what students get today)', () => {
  test('no aim box on a level, no effort question at the end, nothing stored', async () => {
    const user = userEvent.setup();
    await mount('/s/foundations/m/intake/drills/easy', false, true);
    await screen.findByRole('textbox', { name: /your response/i });
    expect(screen.queryByRole('textbox', { name: d.aim.label })).not.toBeInTheDocument();
    await nextAll(user);
    expect(screen.queryByRole('group', { name: d.effort.legend })).not.toBeInTheDocument();
    expect(storage.getItem(LOG_KEY)).toBeNull();
  });
  test.each(['/practice', '/practice/log'])('%s is a page that does not exist', async (url) => {
    await mount(url, false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });
});

describe('a round of deliberate practice', () => {
  test('set a small aim, finish the level, say how hard it was, and the round goes in the log', async () => {
    const user = userEvent.setup();
    await mount('/s/foundations/m/intake/drills/easy', true, true);
    const aim = await screen.findByRole('textbox', { name: d.aim.label });
    await user.type(aim, 'Reflect the feeling before asking a question.');
    await user.click(screen.getByRole('button', { name: d.aim.set }));
    expect(screen.getByText('Reflect the feeling before asking a question.')).toBeInTheDocument();
    await nextAll(user);

    const effort = screen.getByRole('group', { name: d.effort.legend });
    await user.click(within(effort).getByRole('radio', { name: new RegExp(d.effort.options.stretch.label) }));
    await user.click(screen.getByRole('button', { name: d.effort.save }));
    expect(screen.getByText(d.effort.options.stretch.advice)).toBeInTheDocument();

    const log = loadLog(storage);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ stage: 'foundations', module: 'intake', level: 'easy', aim: 'Reflect the feeling before asking a question.', effort: 'stretch' });

    await user.click(screen.getByRole('link', { name: d.effort.toLog }));
    expect(await screen.findByRole('heading', { name: d.log.heading })).toBeInTheDocument();
    expect(screen.getByText('Reflect the feeling before asking a question.')).toBeInTheDocument();
  });

  test('on a phone the aim box starts folded to one line, and opens on a tap', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 600px'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const user = userEvent.setup();
    await mount('/s/foundations/m/intake/drills/easy', true);
    await screen.findByRole('textbox', { name: /your response/i });
    const box = document.querySelector('details.aim-box') as HTMLDetailsElement;
    expect(box.open).toBe(false);
    await user.click(screen.getByText(d.aim.label, { selector: 'summary' }));
    expect(box.open).toBe(true);
  });

  test('on a wider screen the aim box starts open', async () => {
    await mount('/s/foundations/m/intake/drills/easy', true);
    await screen.findByRole('textbox', { name: d.aim.label });
    expect((document.querySelector('details.aim-box') as HTMLDetailsElement).open).toBe(true);
  });

  test('too easy and too much each give their own advice; the aim is optional', async () => {
    const user = userEvent.setup();
    await mount('/s/foundations/m/intake/drills/easy', true, true);
    await screen.findByRole('textbox', { name: d.aim.label });
    await nextAll(user);
    await user.click(screen.getByRole('radio', { name: new RegExp(d.effort.options.easy.label) }));
    await user.click(screen.getByRole('button', { name: d.effort.save }));
    expect(screen.getByText(d.effort.options.easy.advice)).toBeInTheDocument();
    expect(loadLog(storage)[0].aim).toBe('');
  });
});

describe('the practice pages', () => {
  test('the guide explains six ideas and says how strong the evidence is', async () => {
    await mount('/practice', true);
    expect(await screen.findByRole('heading', { level: 1, name: d.guide.heading })).toBeInTheDocument();
    const ideas = document.querySelector('.dp-ideas') as HTMLElement;
    expect(within(ideas).getAllByRole('heading', { level: 2 })).toHaveLength(d.guide.ideas.length);
    expect(d.guide.ideas).toHaveLength(6);
    for (const idea of d.guide.ideas) expect(screen.getByText(idea.evidence)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: d.guide.toLog })).toHaveAttribute('href', '/practice/log');
  });
  test('an empty log says so', async () => {
    await mount('/practice/log', true);
    expect(await screen.findByText(d.log.empty)).toBeInTheDocument();
  });
  test('the guide has its own picture', async () => {
    await mount('/practice', true);
    await screen.findByRole('heading', { level: 1, name: d.guide.heading });
    expect(document.querySelector('img[src^="/img/practice-guide-"]')).not.toBeNull();
  });
  test('the log has its own picture', async () => {
    await mount('/practice/log', true);
    await screen.findByText(d.log.empty);
    expect(document.querySelector('img[src^="/img/practice-log-"]')).not.toBeNull();
  });
  test('home links to the guide', async () => {
    await mount('/', true);
    expect(await screen.findByRole('link', { name: d.homeLink })).toHaveAttribute('href', '/practice');
  });
});

describe('the log', () => {
  const at = (daysAgo: number) => new Date(Date.UTC(2026, 11, 15) - daysAgo * 86_400_000).toISOString();
  test('keeps the newest 200 rounds and survives damage', () => {
    for (let i = 0; i < 205; i++) appendLog({ at: at(0), stage: 'foundations', module: 'intake', level: 'easy', aim: `aim ${i}`, effort: 'stretch' }, storage);
    const log = loadLog(storage);
    expect(log).toHaveLength(200);
    expect(log[199].aim).toBe('aim 204');
    storage.setItem(LOG_KEY, 'nope');
    expect(loadLog(storage)).toEqual([]);
  });
  test('the week summary counts rounds in the last 7 days and how they felt', () => {
    const now = new Date(Date.UTC(2026, 11, 15, 12));
    const entries = [
      { at: at(1), stage: 'foundations', module: 'intake', level: 'easy', aim: '', effort: 'easy' },
      { at: at(2), stage: 'foundations', module: 'intake', level: 'medium', aim: '', effort: 'stretch' },
      { at: at(3), stage: 'foundations', module: 'intake', level: 'medium', aim: '', effort: 'stretch' },
      { at: at(9), stage: 'foundations', module: 'intake', level: 'hard', aim: '', effort: 'tooMuch' },
    ] as const;
    expect(weekSummary([...entries], now)).toEqual({ rounds: 3, easy: 1, stretch: 2, tooMuch: 0 });
  });
});

test('both languages have the same six ideas and three effort answers', () => {
  expect(zhHant.deliberate.guide.ideas).toHaveLength(6);
  expect(Object.keys(zhHant.deliberate.effort.options)).toEqual(Object.keys(en.deliberate.effort.options));
});
