import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { DrillCard } from '../components/DrillCard';
import type { Drill, Model } from '../content/schema';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { DeliberateProvider } from './DeliberateContext';
import { type LogEntry, practiceDays } from './log';

const d = en.deliberate;
const model: Model = { model_response: 'MODEL', why: 'WHY', avoid: 'AVOID' };
const drillAt = (level: Drill['level']): Drill => ({
  id: `intake-${level[0]}01`, level, skill: 'open-question', context: 'First session.',
  client: "I'm not sure where to start.", criteria: ['Asks an open question', 'Stays brief', 'Invites the client'],
});
function card(level: Drill['level'], on: boolean) {
  render(
    <DeliberateProvider enabled={on} storage={new Mem()}>
      <DrillCard drill={drillAt(level)} attempts={[]} onSubmit={async () => {}} getModel={async () => model} />
    </DeliberateProvider>,
  );
}

describe('say it aloud, then type', () => {
  test('with the switch on, the answer box asks the student to say the reply first', () => {
    card('easy', true);
    const box = screen.getByRole('textbox', { name: /your response/i });
    expect(screen.getByText(d.sayAloud)).toBeInTheDocument();
    expect(box.getAttribute('aria-describedby')).toContain(screen.getByText(d.sayAloud).id);
  });
  test('with the switch off, nothing changes', () => {
    card('easy', false);
    expect(screen.queryByText(d.sayAloud)).not.toBeInTheDocument();
  });
});

describe('a ten-second pause before a hard item', () => {
  test('only on the hard level, and only with the switch on', () => {
    card('medium', true);
    expect(screen.queryByRole('button', { name: d.pause.open })).not.toBeInTheDocument();
  });
  test('opens three things to notice and a word that is never stored', async () => {
    const user = userEvent.setup();
    localStorage.clear();
    card('hard', true);
    await user.click(screen.getByRole('button', { name: d.pause.open }));
    const region = screen.getByRole('region', { name: d.pause.heading });
    // The pause comes before any other heading in the writing phase, so it sits one level under the page title.
    expect(within(region).getByRole('heading', { level: 2, name: d.pause.heading })).toHaveFocus();
    for (const p of d.pause.prompts) expect(within(region).getByText(p)).toBeInTheDocument();
    await user.type(within(region).getByRole('textbox', { name: d.pause.wordLabel }), 'tight');
    await user.click(within(region).getByRole('button', { name: d.pause.done }));
    expect(screen.queryByRole('region', { name: d.pause.heading })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /your response/i })).toHaveFocus();
    expect(JSON.stringify({ ...localStorage })).not.toContain('tight');
  });
  test('with the switch off there is no pause', () => {
    card('hard', false);
    expect(screen.queryByRole('button', { name: d.pause.open })).not.toBeInTheDocument();
  });
});

describe('practice days and the weekly rhythm', () => {
  const now = new Date(Date.UTC(2026, 11, 16, 12));
  const e = (iso: string): LogEntry => ({ at: iso, stage: 'foundations', module: 'intake', level: 'easy', aim: '', effort: 'stretch' });
  test('counts distinct days in the last seven, not rounds', () => {
    const entries = [e('2026-12-16T01:00:00Z'), e('2026-12-16T03:00:00Z'), e('2026-12-14T03:00:00Z'), e('2026-12-01T03:00:00Z')];
    expect(practiceDays(entries, now)).toBe(2);
    expect(practiceDays([], now)).toBe(0);
  });
});

describe('pages', () => {
  let built: string;
  beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
  let storage: Mem;
  beforeEach(() => {
    storage = new Mem();
    localStorage.clear();
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    serve(built);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const mount = (url: string, on: boolean) => render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} deliberateEnabled={on} />
    </MemoryRouter>,
  );

  test('the log suggests a weekly rhythm, with its source, even when empty', async () => {
    mount('/practice/log', true);
    expect(await screen.findByRole('heading', { name: d.rhythm.heading })).toBeInTheDocument();
    expect(screen.getByText(d.rhythm.body)).toBeInTheDocument();
    expect(screen.getByText(d.rhythm.source)).toBeInTheDocument();
  });

  test('worksheets: every sheet and step, a print button, a link from the guide', async () => {
    const user = userEvent.setup();
    mount('/practice', true);
    await user.click(await screen.findByRole('link', { name: d.worksheets.guideLink }));
    expect(await screen.findByRole('heading', { level: 1, name: d.worksheets.heading })).toBeInTheDocument();
    const sheets = d.worksheets.groups.flatMap((g) => g.sheets);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(sheets.length);
    for (const sheet of sheets) for (const step of sheet.steps) expect(screen.getByText(step)).toBeInTheDocument();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: d.worksheets.print }));
    expect(print).toHaveBeenCalled();
  });

  test('worksheets do not exist with the switch off', async () => {
    mount('/practice/worksheets', false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });
});

test('both languages have the same shape', () => {
  const z = zhHant.deliberate;
  expect(z.pause.prompts).toHaveLength(d.pause.prompts.length);
  expect(z.worksheets.groups.flatMap((g) => g.sheets).map((s) => s.steps.length)).toEqual(d.worksheets.groups.flatMap((g) => g.sheets).map((s) => s.steps.length));
  // Third round: chapter 10 exercises 2, 3, 4 and 6, the role-play, and chapter 11 exercises 7, 8 and 9.
  expect(d.worksheets.groups.flatMap((g) => g.sheets)).toHaveLength(8);
});
