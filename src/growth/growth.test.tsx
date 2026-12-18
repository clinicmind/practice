import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import type { ModuleBundle } from '../content/schema';
import { en } from '../i18n/en';
import { createLocalStore, STORAGE_KEY } from '../progress/localStore';
import type { Attempt } from '../progress/types';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { GrowthProvider, growthFlag } from './GrowthContext';
import { GrowthMoment } from './Moment';
import { StudentFeedbackContext } from '../feedback/FeedbackContext';
import { EventsContext } from '../events/EventsContext';
import type { StudentFeedbackApi } from '../feedback/api';
import type { FeedbackRow } from '../feedback/model';
import { CHECKINS_KEY, GROWTH_PREFIX, MOMENTS_KEY, SETTINGS_KEY } from './storage';

const g = en.growth;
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

const LONG = 'You have been carrying this on your own for a long time, and it sounds tiring.';
const daysAgo = (n: number, h = 10) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
let k = 0;
const a = (itemId: string, criteriaMet: boolean[], createdAt: string, response = LONG): Attempt => ({ id: `seed-${k++}`, itemId, response, criteriaMet, createdAt });
const T = [true, true, true];
const walked = (m: 'intake' | 'alliance', at = daysAgo(20)) => ['d1', 'd2'].map((d) => ({ id: `dec-${m}-${d}`, sessionId: `${m}-s1`, decisionId: d, createdAt: at }));
function seed(attempts: Attempt[], decisions: ReturnType<typeof walked> = [], reflections: unknown[] = []) {
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, attempts, decisions, reflections }));
}
function mount(url: string, growth = true) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} growthEnabled={growth} />
    </MemoryRouter>,
  );
}
const toEnd = async (user: ReturnType<typeof userEvent.setup>) => {
  while (!screen.queryByText(en.drillsPage.levelDone)) await user.click(await screen.findByRole('button', { name: en.drill.next }));
};
const growthKeys = () => [...storage.m.keys(), ...Object.keys(localStorage)].filter((x) => x.startsWith(GROWTH_PREFIX));

describe('growthFlag: on unless the build says "false" (owner opened it to students 2026-12-17)', () => {
  test.each([[{}, true], [{ VITE_PRACTICE_GROWTH: 'false' }, false], [{ VITE_PRACTICE_GROWTH: '1' }, true], [{ VITE_PRACTICE_GROWTH: 'TRUE' }, true], [{ VITE_PRACTICE_GROWTH: 'true' }, true]])('%j', (env, want) => expect(growthFlag(env)).toBe(want));
});

describe('with the switch off (what students get today)', () => {
  test.each(['/practice/growth', '/practice/review'])('%s is a page that does not exist', async (url) => {
    mount(url, false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });
  test('home, stage, module, a finished level and a reflection page look as before, and nothing is read or stored', async () => {
    const user = userEvent.setup();
    seed(Array.from({ length: 10 }, (_, i) => a(`intake-e${String(i + 1).padStart(2, '0')}`, T, daysAgo(1))), walked('intake'));
    const getItem = vi.spyOn(storage, 'getItem');
    mount('/', false);
    await screen.findByRole('link', { name: /Intake \(fixture\)/ });
    expect(screen.queryByRole('heading', { name: g.card.heading })).not.toBeInTheDocument();
    expect(document.querySelector('.growth-rings, .growth-ring')).toBeNull();
    await user.click(screen.getByRole('link', { name: /Intake \(fixture\)/ }));
    await screen.findByRole('heading', { level: 2, name: en.module.practice });
    expect(document.querySelector('.growth-ring')).toBeNull();
    expect(document.querySelectorAll('.levels .meter')).toHaveLength(3);
    await user.click(screen.getByRole('link', { name: en.module.levelLine(en.levels.easy) }));
    for (let i = 0; i < 10; i++) await user.click(await screen.findByRole('button', { name: en.drill.next }));
    await screen.findByText(en.drillsPage.levelDone);
    expect(screen.queryByRole('heading', { name: g.moment.levelHeading(en.levels.easy) })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: en.drillsPage.backToModule }));
    await user.click(await screen.findByRole('link', { name: en.module.reflectLink }));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: g.thenNow.heading })).not.toBeInTheDocument();
    expect(growthKeys()).toEqual([]);
    expect(getItem.mock.calls.map(([key]) => key).filter((key) => key.startsWith(GROWTH_PREFIX))).toEqual([]);
  });
});

describe('the home card', () => {
  test('a new student: no goal yet, and the first step is the intake walkthrough', async () => {
    mount('/');
    const card = await screen.findByRole('region', { name: g.card.heading });
    expect(within(card).getByText(g.card.noGoal, { exact: false })).toBeInTheDocument();
    expect(within(card).getByText(g.next.walkthrough('Intake (fixture)', 'Session 1'))).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: g.next.go('Intake (fixture)') })).toHaveAttribute('href', '/s/foundations/m/intake/walkthrough/intake-s1');
    expect(within(card).getByText(g.next.note)).toBeInTheDocument();
    expect(within(card).queryByText(/check in/)).not.toBeInTheDocument();
  });

  test('sets a weekly goal and an if-then plan on the growth page, then shows this week', async () => {
    const user = userEvent.setup();
    seed([a('intake-e01', T, new Date().toISOString())], walked('intake', new Date().toISOString()));
    mount('/');
    await user.click(await screen.findByRole('link', { name: g.card.chooseGoal }));
    expect(await screen.findByRole('heading', { level: 1, name: g.page.heading })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: g.goal.options.steady }));
    await user.type(screen.getByRole('textbox', { name: g.goal.planLabel }), 'After my Tuesday class, one client in the library.');
    await user.click(screen.getByRole('button', { name: g.goal.save }));
    expect(await screen.findByText(g.goal.saved)).toBeInTheDocument();
    expect(JSON.parse(storage.getItem(SETTINGS_KEY)!)).toEqual({ goal: 3, plan: 'After my Tuesday class, one client in the library.' });
    expect(screen.getByRole('list', { name: g.rhythm.listLabel }).querySelectorAll('li')).toHaveLength(8);
    await user.click(screen.getByRole('link', { name: en.appName }));
    const card = await screen.findByRole('region', { name: g.card.heading });
    expect(within(card).getByText(g.card.sessions(1, 3), { exact: false })).toBeInTheDocument();
  });

  test('says how many clients would like to check in, at most five, with a link to the queue', async () => {
    seed(Array.from({ length: 7 }, (_, i) => a(`intake-e0${i + 1}`, [true, true, false], daysAgo(10))), walked('intake'));
    mount('/');
    expect(await screen.findByText(g.card.checkIns(5))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: g.card.startCheckIns })).toHaveAttribute('href', '/practice/review');
  });
});

describe('the practice map', () => {
  test('rings per level on the module page, and three small rings per module on the stage page', async () => {
    seed(Array.from({ length: 3 }, (_, i) => a(`intake-e0${i + 1}`, T, daysAgo(1))), walked('intake'));
    mount('/s/foundations');
    await screen.findByRole('link', { name: /Intake \(fixture\)/ });
    const rings = document.querySelectorAll('.growth-rings');
    expect(rings.length).toBeGreaterThanOrEqual(1);
    expect(rings[0].textContent).toContain(`${g.rings.label}: ${g.rings.ring(en.levels.easy, 3)}; ${g.rings.ring(en.levels.medium, 0)}`);
    expect(rings[0].querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3);
  });
  test('on the module page a ring replaces the bar, with the count still in words', async () => {
    seed(Array.from({ length: 8 }, (_, i) => a(`intake-e0${i + 1}`.replace('e09', 'e09'), T, daysAgo(1))), walked('intake'));
    mount('/s/foundations/m/intake');
    await screen.findByRole('heading', { level: 2, name: en.module.practice });
    expect(document.querySelectorAll('.levels .growth-ring')).toHaveLength(3);
    expect(document.querySelector('.levels .meter')).toBeNull();
    expect(document.querySelector('.levels .growth-ring.held')).not.toBeNull();
    expect(screen.getByText(en.module.met(8, 10))).toBeInTheDocument();
  });
});

describe('a completion moment', () => {
  test('a skills module: the warm card once, with the student\'s own best answer; confetti only the first time', async () => {
    const user = userEvent.setup();
    const best = 'It sounds like part of you wants to stop, and part of you is still here, still trying.';
    seed([
      ...Array.from({ length: 7 }, (_, i) => a(`intake-e0${i + 1}`, [true, true, false], daysAgo(1))), a('intake-e08', T, daysAgo(1), best),
      a('intake-e09', [true, false, false], daysAgo(1)), a('intake-e10', [true, false, false], daysAgo(1)),
    ], walked('intake'));
    const view = render(<MemoryRouter initialEntries={['/s/foundations/m/intake/drills/easy']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter>);
    await toEnd(user);
    const moment = await screen.findByRole('region', { name: g.moment.levelHeading(en.levels.easy) });
    expect(within(moment).getByText(best)).toBeInTheDocument();
    // The fixture's criteria are all different, so there is no "most consistently" line (real content shares them per skill).
    expect(within(moment).queryByText(/most consistently/)).not.toBeInTheDocument();
    expect(moment.querySelector('canvas.growth-confetti')).not.toBeNull();
    expect(JSON.parse(storage.getItem(MOMENTS_KEY)!)).toEqual(['foundations/intake/easy']);
    view.unmount();
    mount('/s/foundations/m/intake/drills/easy');
    await toEnd(user);
    const again = await screen.findByRole('region', { name: g.moment.levelHeading(en.levels.easy) });
    expect(again.querySelector('canvas')).toBeNull();
  });

  test('not shown for a level that is not held', async () => {
    const user = userEvent.setup();
    seed(Array.from({ length: 10 }, (_, i) => a(`intake-e${String(i + 1).padStart(2, '0')}`, i < 7 ? T : [true, false, false], daysAgo(1))), walked('intake'));
    mount('/s/foundations/m/intake/drills/easy');
    await toEnd(user);
    expect(screen.queryByRole('region', { name: g.moment.levelHeading(en.levels.easy) })).not.toBeInTheDocument();
  });

  test('a calm module: a quiet card, no confetti, pointing to a reflection and to supervision', () => {
    const drills = Array.from({ length: 10 }, (_, i) => ({ id: `ethics-risk-e${String(i + 1).padStart(2, '0')}`, level: 'easy' as const, skill: 'ask-directly', context: 'c', client: 'x', criteria: ['one', 'two', 'three'] as [string, string, string] }));
    const bundle = { meta: { slug: 'ethics-risk', title: 'Risk', version: '1.0.0', intro: 'i', skills: ['ask-directly', 'plan-safety'], reflection_prompts: [{ id: 'r', text: 'r' }] }, sessions: [], drills } as ModuleBundle;
    render(
      <MemoryRouter>
        <GrowthProvider enabled storage={storage}>
          <GrowthMoment stage="foundations" slug="ethics-risk" level="easy" bundle={bundle} attempts={drills.map((d) => a(d.id, T, daysAgo(1)))} />
        </GrowthProvider>
      </MemoryRouter>,
    );
    const card = screen.getByRole('region', { name: g.moment.calmHeading });
    expect(within(card).getByText(g.moment.calmText)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: g.moment.calmReflect })).toHaveAttribute('href', '/s/foundations/m/ethics-risk/reflect');
    expect(within(card).getByText(g.moment.calmSupport)).toBeInTheDocument();
    expect(document.querySelector('canvas, .growth-confetti')).toBeNull();
    expect(screen.queryByText(LONG)).not.toBeInTheDocument();
  });
});

describe('the check-in queue', () => {
  test('nobody waiting: says so plainly, with no count', async () => {
    mount('/practice/review');
    expect(await screen.findByText(g.review.none)).toBeInTheDocument();
  });

  test('answer from memory, compare, tick criteria; only the date and the number ticked are kept', async () => {
    const user = userEvent.setup();
    seed([a('intake-e01', [true, true, false], daysAgo(5), 'What brought you here today?  I would like to hear it.'), a('alliance-e01', [true, false, false], daysAgo(5))], [...walked('intake'), ...walked('alliance')]);
    mount('/practice/review');
    expect(await screen.findByRole('heading', { level: 1, name: g.review.heading })).toBeInTheDocument();
    expect(screen.getByText(g.review.itemOf(1, 2))).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: g.review.yourAnswer }), 'Something brought you in today. Where would you like to start?');
    await user.click(screen.getByRole('button', { name: g.review.compare }));
    expect(await screen.findByRole('heading', { name: g.review.earlier })).toHaveFocus();
    const boxes = within(screen.getByRole('group', { name: g.review.criteriaLegend })).getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    await user.click(boxes[0]);
    await user.click(boxes[2]);
    await user.click(screen.getByRole('button', { name: g.review.save }));
    await user.click(await screen.findByRole('button', { name: g.review.skip }));
    expect(await screen.findByRole('heading', { level: 1, name: g.review.doneHeading })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent(g.review.done(1));
    const saved = JSON.parse(storage.getItem(CHECKINS_KEY)!);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ itemId: 'alliance-e01', met: 2 }); // both waited equally long: alliance first, by id
    expect(JSON.stringify(saved)).not.toContain('Where would you like');
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).attempts).toHaveLength(2); // no attempt saved, so no pass can change
  });
});

describe('the growth page', () => {
  test('points with what they mean, a badge earned, then and now, and the weekly reminder file', async () => {
    const user = userEvent.setup();
    const attempts = [
      ...Array.from({ length: 8 }, (_, i) => a(`intake-e0${i + 1}`, T, daysAgo(3))),
      a('intake-e09', [true, false, false], daysAgo(9), 'Have you thought about why that might be the case for you?'),
      a('intake-e09', T, daysAgo(2), 'It sounds as if you have been asking yourself that for a long while.'),
    ];
    seed(attempts, walked('intake'));
    let blob: Blob | undefined;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return 'blob:x'; }, revokeObjectURL: () => {} }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mount('/practice/growth');
    expect(await screen.findByRole('heading', { level: 1, name: g.page.heading })).toBeInTheDocument();
    const points = screen.getByRole('region', { name: g.points.heading });
    expect(within(points).getByText(/growth points so far/)).toBeInTheDocument();
    for (const r of g.points.rules) expect(within(points).getByText(r)).toBeInTheDocument();
    expect(within(points).getByText(g.points.not)).toBeInTheDocument();
    const badges = screen.getByRole('region', { name: g.badges.heading });
    expect(within(badges).getByText(g.badges.names['listening-first'])).toBeInTheDocument();
    expect(within(badges).getByText(g.badges.newLabel)).toBeInTheDocument();
    expect(within(badges).getByText(g.badges.ahead)).toBeInTheDocument();
    const tn = screen.getByRole('region', { name: g.thenNow.heading });
    expect(within(tn).getByText(/why that might be the case/)).toBeInTheDocument();
    expect(within(tn).getByText(/asking yourself that/)).toBeInTheDocument();
    expect(within(tn).getByRole('link', { name: g.thenNow.reflectLink('Intake (fixture)') })).toHaveAttribute('href', '/s/foundations/m/intake/reflect');

    await user.selectOptions(screen.getByRole('combobox', { name: g.reminder.day }), g.reminder.days[3]);
    const time = screen.getByLabelText(g.reminder.time);
    await user.clear(time);
    await user.type(time, '19:15');
    await user.click(screen.getByRole('button', { name: g.reminder.download }));
    expect(await screen.findByText(g.reminder.downloaded)).toBeInTheDocument();
    expect(click).toHaveBeenCalled();
    const ics = await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsText(blob!); });
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=TH');
    expect(ics).toMatch(/DTSTART:\d{8}T191500\r\n/);
    expect(JSON.parse(storage.getItem(SETTINGS_KEY)!).reminder).toEqual({ weekday: 3, time: '19:15' });
  });

  test('signed in with supervisor feedback: answering again after it earns its own points and a badge', async () => {
    const base = a('intake-e01', [true, true, false], daysAgo(5));
    const rev = a('intake-e01', [true, true, false], daysAgo(0), 'It sounds as if part of you is tired and part of you is still hoping.');
    seed([base, rev]);
    const row: FeedbackRow = { id: 'f1', attemptId: base.id, score: 2, comment: 'Name the feeling first.', status: 'released', createdAt: daysAgo(4), updatedAt: daysAgo(4), releasedAt: daysAgo(4) };
    const api = { listReleased: async () => [row], listReleasedDecisions: async () => [] } as unknown as StudentFeedbackApi;
    render(
      <StudentFeedbackContext.Provider value={api}>
        <MemoryRouter initialEntries={['/practice/growth']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter>
      </StudentFeedbackContext.Provider>,
    );
    const badges = await screen.findByRole('region', { name: g.badges.heading });
    expect(await within(badges).findByText(g.badges.names['used-feedback'])).toBeInTheDocument();
    const points = screen.getByRole('region', { name: g.points.heading });
    expect(within(points).getByText(g.points.feedbackRule)).toBeInTheDocument();
    expect(within(points).getByText(/Today: one answer revised after your supervisor/)).toBeInTheDocument();
  });

  test('a guest or local practice sees no feedback rule and no feedback badge to chase', async () => {
    seed([a('intake-e01', T, daysAgo(3))]);
    mount('/practice/growth');
    const points = await screen.findByRole('region', { name: g.points.heading });
    expect(within(points).queryByText(g.points.feedbackRule)).not.toBeInTheDocument();
    expect(screen.queryByText(g.badges.names['used-feedback'])).not.toBeInTheDocument();
  });

  test('signed in: opening the page, a badge first seen and the reminder file are recorded as events, with a note saying so', async () => {
    const user = userEvent.setup();
    seed(Array.from({ length: 8 }, (_, i) => a(`intake-e0${i + 1}`, T, daysAgo(3))), walked('intake'));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const record = vi.fn();
    const first = render(<EventsContext.Provider value={{ record }}><MemoryRouter initialEntries={['/practice/growth']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter></EventsContext.Provider>);
    await screen.findByText(g.badges.names['listening-first']);
    expect(screen.getByText(g.page.measuring)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: g.reminder.download }));
    const kinds = () => record.mock.calls.map((c) => c[0]);
    expect(kinds()).toEqual(expect.arrayContaining([{ kind: 'growth_view' }, { kind: 'badge_earned', label: 'listening-first' }, { kind: 'reminder_downloaded' }]));
    expect(kinds().filter((e) => e.kind === 'growth_view')).toHaveLength(1);
    first.unmount();
    record.mockClear();
    render(<EventsContext.Provider value={{ record }}><MemoryRouter initialEntries={['/practice/growth']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter></EventsContext.Provider>);
    await screen.findByText(g.badges.names['listening-first']);
    expect(kinds().filter((e) => e.kind === 'badge_earned')).toEqual([]); // already seen
  });

  test('guests and local practice: no note about measuring, since nothing is recorded', async () => {
    seed([a('intake-e01', T, daysAgo(3))]);
    mount('/practice/growth');
    await screen.findByRole('heading', { level: 1, name: g.page.heading });
    expect(screen.queryByText(g.page.measuring)).not.toBeInTheDocument();
  });

  test('badges are "new" only the first time they are seen', async () => {
    seed(Array.from({ length: 8 }, (_, i) => a(`intake-e0${i + 1}`, T, daysAgo(3))), walked('intake'));
    const first = render(<MemoryRouter initialEntries={['/practice/growth']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter>);
    await screen.findByText(g.badges.names['listening-first']);
    expect(screen.getByText(g.badges.newLabel)).toBeInTheDocument();
    first.unmount();
    mount('/practice/growth');
    await screen.findByText(g.badges.names['listening-first']);
    expect(screen.queryByText(g.badges.newLabel)).not.toBeInTheDocument();
  });

  test('pausing this week, and clearing everything growth keeps on this device', async () => {
    const user = userEvent.setup();
    seed([a('intake-e01', T, daysAgo(0))], walked('intake'));
    storage.setItem(SETTINGS_KEY, JSON.stringify({ goal: 2 }));
    mount('/practice/growth');
    await user.click(await screen.findByRole('button', { name: g.rhythm.pause }));
    expect(await screen.findByText(g.rhythm.pausedNow)).toBeInTheDocument();
    expect(JSON.parse(storage.getItem(SETTINGS_KEY)!).paused).toHaveLength(1);
    expect(screen.getByRole('button', { name: g.rhythm.unpause })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: g.page.clear }));
    expect(await screen.findByText(g.page.cleared)).toBeInTheDocument();
    await waitFor(() => expect(growthKeys()).toEqual(['cm.practice.growth.badges-seen.v1'].filter((x) => storage.getItem(x) !== null)));
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
  });
});

describe('then and now on the reflection page', () => {
  test('the first and latest answer side by side, and two notes kept on this device', async () => {
    const user = userEvent.setup();
    seed([a('intake-e02', [false, false, false], daysAgo(20), 'Why do you think you feel that way about her?'), a('intake-e02', T, daysAgo(1), 'You miss her, and you are angry with her too.')], walked('intake'));
    mount('/s/foundations/m/intake/reflect');
    const tn = await screen.findByRole('region', { name: g.thenNow.heading });
    expect(within(tn).getByText('Why do you think you feel that way about her?')).toBeInTheDocument();
    expect(within(tn).getByText('You miss her, and you are angry with her too.')).toBeInTheDocument();
    expect(within(tn).getByText(g.thenNow.criteria(0))).toBeInTheDocument();
    expect(within(tn).getByText(g.thenNow.criteria(3))).toBeInTheDocument();
    await user.type(within(tn).getByRole('textbox', { name: g.thenNow.promptThen }), 'I named the feeling first.');
    await user.click(within(tn).getByRole('button', { name: g.thenNow.save }));
    expect(within(tn).getByRole('status')).toHaveTextContent(g.thenNow.saved);
    expect(JSON.parse(storage.getItem(`${GROWTH_PREFIX}.notes.v1`)!).intake.then).toBe('I named the feeling first.');
  });
});

describe('a completion moment, signed in', () => {
  test('the first time a level is held, the moment is recorded once (module and level only)', async () => {
    const user = userEvent.setup();
    seed(Array.from({ length: 10 }, (_, i) => a(`intake-e${String(i + 1).padStart(2, '0')}`, T, daysAgo(1))), walked('intake'));
    const record = vi.fn();
    const view = render(<EventsContext.Provider value={{ record }}><MemoryRouter initialEntries={['/s/foundations/m/intake/drills/easy']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter></EventsContext.Provider>);
    await toEnd(user);
    await screen.findByRole('region', { name: g.moment.levelHeading(en.levels.easy) });
    expect(record.mock.calls.map((c) => c[0]).filter((e) => e.kind === 'moment_shown')).toEqual([{ kind: 'moment_shown', itemId: 'intake', label: 'easy' }]);
    view.unmount();
    record.mockClear();
    render(<EventsContext.Provider value={{ record }}><MemoryRouter initialEntries={['/s/foundations/m/intake/drills/easy']}><App store={createLocalStore(storage)} storage={storage} growthEnabled /></MemoryRouter></EventsContext.Provider>);
    await toEnd(user);
    await screen.findByRole('region', { name: g.moment.levelHeading(en.levels.easy) });
    expect(record.mock.calls.filter((c) => c[0].kind === 'moment_shown')).toEqual([]);
  });
});
