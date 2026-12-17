import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { en } from '../i18n/en';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { casesEn, uiEn } from './content/en';
import { casesZhHant, uiZhHant } from './content/zh-Hant';
import { studioFlag } from './StudioContext';
import { MAX_COPY_CHARS, STUDIO_KEY, deleteCopy, emptyWork, loadCopy, saveCopy } from './storage';
import { CHAIN_PARTS, DBT_LEVELS, EFT_MARKERS, EFT_TASKS, EMOTION_TYPES, FIVE_P, TASK_FOR_MARKER, stepsFor, type DbtCase, type EftCase, type GeneralCase } from './types';

const t = uiEn;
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

function mount(url: string, { studio = true, deliberate = true }: { studio?: boolean; deliberate?: boolean } = {}) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} deliberateEnabled={deliberate} studioEnabled={studio} />
    </MemoryRouter>,
  );
}
const studioKeys = () => [...storage.m.keys(), ...Object.keys(localStorage)].filter((k) => k.startsWith('cm.practice.studio'));

describe('studioFlag: on unless the build says "false" (owner opened it to students 2026-12-17)', () => {
  test.each([[{}, true], [{ VITE_PRACTICE_STUDIO: 'false' }, false], [{ VITE_PRACTICE_STUDIO: '1' }, true], [{ VITE_PRACTICE_STUDIO: 'true' }, true]])('%j', (env, want) => expect(studioFlag(env)).toBe(want));
});

describe('with the switch off (what students get today)', () => {
  test.each(['/practice/studio', '/practice/studio/m', '/practice/studio/w', '/practice/studio/r', '/practice/studio/j'])('%s is a page that does not exist', async (url) => {
    mount(url, { studio: false });
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
    expect(studioKeys()).toEqual([]);
  });
  test('the practice guide has no link to the studio, and nothing is written', async () => {
    mount('/practice', { studio: false });
    await screen.findByRole('heading', { level: 1, name: en.deliberate.guide.heading });
    expect(screen.queryByRole('link', { name: en.deliberate.studioLink })).not.toBeInTheDocument();
    expect(studioKeys()).toEqual([]);
  });
});

describe('the studio index', () => {
  test('the practice guide links to it when the switch is on', async () => {
    const user = userEvent.setup();
    mount('/practice');
    await user.click(await screen.findByRole('link', { name: en.deliberate.studioLink }));
    expect(await screen.findByRole('heading', { level: 1, name: t.heading })).toBeInTheDocument();
  });
  test('lists the made-up cases in three groups (general, EFT, DBT) and explains why the structure is what it is', async () => {
    mount('/practice/studio');
    expect(await screen.findByRole('heading', { level: 1, name: t.heading })).toBeInTheDocument();
    const groups = { general: ['m', 'l', 'w'], eft: ['r'], dbt: ['j'] } as const;
    for (const [kind, ids] of Object.entries(groups) as [keyof typeof groups, readonly string[]][]) {
      const region = screen.getByRole('region', { name: t.groups[kind].heading });
      expect(within(region).getByRole('heading', { level: 2, name: t.groups[kind].heading })).toBeInTheDocument();
      expect(within(region).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(ids.map((id) => casesEn.find((c) => c.id === id)!.title));
    }
    expect(screen.getAllByRole('link', { name: new RegExp(t.open) })).toHaveLength(5);
    for (const c of casesEn) expect(screen.getByRole('link', { name: `${t.open}: ${c.title}` })).toBeInTheDocument();
    expect(screen.getByText(t.fictional)).toBeInTheDocument();
    const why = screen.getByRole('region', { name: t.why.heading });
    expect(within(why).getByText(t.why.evidence)).toBeInTheDocument();
    expect(within(why).getAllByRole('listitem').length).toBeGreaterThanOrEqual(t.why.refs.length);
    expect(studioKeys()).toEqual([]);
  });
  test('an unknown case is a page that does not exist', async () => {
    mount('/practice/studio/nobody');
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });
});

const m = casesEn.find((c) => c.id === 'm')! as GeneralCase;
const w = casesEn.find((c) => c.id === 'w')! as GeneralCase;
const r = casesEn.find((c) => c.id === 'r')! as EftCase;
const j = casesEn.find((c) => c.id === 'j')! as DbtCase;
const next = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: t.next }));
const stepHeading = (title: string) => screen.findByRole('heading', { level: 2, name: title });

describe('a case, one step at a time', () => {
  test('starts with the case file, shows progress, and moves focus to each new step', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/m');
    expect(await screen.findByRole('heading', { level: 1, name: m.title })).toBeInTheDocument();
    expect(await stepHeading(t.steps.file.title)).toBeInTheDocument();
    expect(screen.getByText(t.stepOf(1, 9))).toBeInTheDocument();
    expect(screen.getByText(m.file.measure.score)).toBeInTheDocument();
    for (const ex of m.file.excerpts) expect(screen.getByText(ex.label)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.back })).not.toBeInTheDocument();
    await next(user);
    expect(await stepHeading(t.steps.problems.title)).toHaveFocus();
    expect(screen.getByText(t.stepOf(2, 9))).toBeInTheDocument();
  });

  test('back keeps what was written', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/m');
    await stepHeading(t.steps.file.title);
    await next(user);
    await user.type(screen.getByRole('textbox', { name: t.steps.problems.label(1) }), 'Says "it is probably nothing"; sits at home most evenings');
    await user.click(screen.getByRole('button', { name: t.back }));
    expect(await stepHeading(t.steps.file.title)).toHaveFocus();
    await next(user);
    expect(screen.getByRole('textbox', { name: t.steps.problems.label(1) })).toHaveValue('Says "it is probably nothing"; sits at home most evenings');
  });

  test('the 5P grid: tap a P for each fact (no dragging), the grid follows, and own facts can be added', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/m');
    await stepHeading(t.steps.file.title);
    await next(user); await next(user);
    await stepHeading(t.steps.fivep.title);
    const fact = m.facts[0];
    const group = screen.getByRole('radiogroup', { name: fact.text });
    for (const p of FIVE_P) expect(within(group).getByRole('radio', { name: t.p[p].label })).toBeInTheDocument();
    await user.click(within(group).getByRole('radio', { name: t.p.precipitating.label }));
    const grid = screen.getByRole('region', { name: t.steps.fivep.gridHeading });
    expect(within(within(grid).getByRole('list', { name: t.p.precipitating.label })).getByText(fact.text)).toBeInTheDocument();
    // Keyboard: arrow keys move within one fact's group, as with any radio group.
    await user.keyboard('{ArrowRight}');
    expect(within(within(grid).getByRole('list', { name: t.p.perpetuating.label })).getByText(fact.text)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: t.steps.fivep.addLabel }), 'Her cat needs feeding every morning');
    await user.selectOptions(screen.getByRole('combobox', { name: t.steps.fivep.addP }), 'protective');
    await user.click(screen.getByRole('button', { name: t.steps.fivep.add }));
    expect(within(within(grid).getByRole('list', { name: t.p.protective.label })).getByText('Her cat needs feeding every morning')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(t.steps.fivep.added(t.p.protective.label));
    await user.click(screen.getByRole('button', { name: t.steps.fivep.remove('Her cat needs feeding every morning') }));
    expect(within(grid).queryByText('Her cat needs feeding every morning')).not.toBeInTheDocument();
  });

  test('walks to the end: plan goals link to a part of the cycle, new information, then the model beside my work and a self-check', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/m');
    await stepHeading(t.steps.file.title);
    await next(user);
    await user.type(screen.getByRole('textbox', { name: t.steps.problems.label(1) }), 'Turns down every invitation');
    await next(user);
    await stepHeading(t.steps.fivep.title);
    await next(user);
    await stepHeading(t.steps.mechanism.title);
    await user.type(screen.getByRole('textbox', { name: t.steps.mechanism.cycle }), 'Hurt, then hides it, then alone with it.');
    await user.type(screen.getByRole('textbox', { name: t.steps.mechanism.disconfirm }), 'Sharing with K does not lift her mood.');
    await next(user);
    await stepHeading(t.steps.culture.title);
    await next(user);
    await stepHeading(t.steps.sharing.title);
    expect(screen.getByRole('link', { name: t.steps.sharing.skillLink })).toHaveAttribute('href', '/s/foundations/m/formulation');
    await next(user);
    await stepHeading(t.steps.plan.title);
    await user.type(screen.getByRole('textbox', { name: `${t.steps.plan.goal(1)}: ${t.steps.plan.goalText}` }), 'Text K one true thing');
    await user.selectOptions(screen.getByRole('combobox', { name: `${t.steps.plan.goal(1)}: ${t.steps.plan.part}` }), 'behaviour');
    await user.type(screen.getByRole('textbox', { name: t.steps.plan.review }), 'Session 10');
    await next(user);
    await stepHeading(t.steps.newinfo.title);
    expect(screen.getByText(m.newInfo.label)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: t.steps.newinfo.line }), 'She is afraid of using people up.');
    await next(user);

    expect(await stepHeading(t.steps.review.title)).toHaveFocus();
    expect(screen.getByText(t.stepOf(9, 9))).toBeInTheDocument();
    const yours = screen.getByRole('region', { name: t.steps.review.yours });
    const model = screen.getByRole('region', { name: t.steps.review.model });
    expect(within(yours).getByText('Turns down every invitation')).toBeInTheDocument();
    expect(within(yours).getByText('Text K one true thing')).toBeInTheDocument();
    expect(within(yours).getByText('She is afraid of using people up.')).toBeInTheDocument();
    expect(within(model).getByText(m.model.mechanism)).toBeInTheDocument();
    expect(within(model).getByText(t.steps.review.modelNote)).toBeInTheDocument();
    const checks = screen.getByRole('group', { name: t.steps.review.checkHeading });
    const boxes = within(checks).getAllByRole('checkbox');
    expect(boxes.length).toBeGreaterThanOrEqual(6);
    expect(boxes.length).toBeLessThanOrEqual(8);
    await user.click(boxes[0]);
    expect(boxes[0]).toBeChecked();
    expect(screen.queryByText(/you (got|scored)/i)).not.toBeInTheDocument();
    // Nothing has been stored by walking through.
    expect(studioKeys()).toEqual([]);
  });
});

describe('a copy on this device, and printing', () => {
  test('nothing is stored until the student asks; save, then delete', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/m');
    await stepHeading(t.steps.file.title);
    await next(user);
    await user.type(screen.getByRole('textbox', { name: t.steps.problems.label(1) }), 'Apologises to four people before nine');
    expect(studioKeys()).toEqual([]);
    await user.click(screen.getByRole('button', { name: t.save }));
    expect(screen.getByRole('status')).toHaveTextContent(t.saved);
    const raw = JSON.parse(storage.getItem(STUDIO_KEY)!);
    expect(raw.version).toBe(1);
    expect(raw.cases.m.work.problems[0]).toBe('Apologises to four people before nine');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: t.del }));
    expect(storage.getItem(STUDIO_KEY)).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(t.deleted);
  });

  test('a saved copy can be loaded again when the case is opened', async () => {
    const user = userEvent.setup();
    const work = emptyWork(m);
    work.problems[0] = 'Goes over what she did wrong';
    saveCopy(storage, 'm', work);
    mount('/practice/studio/m');
    await user.click(await screen.findByRole('button', { name: t.load }));
    await next(user);
    expect(screen.getByRole('textbox', { name: t.steps.problems.label(1) })).toHaveValue('Goes over what she did wrong');
  });

  test('print opens the browser print dialog', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/m');
    await stepHeading(t.steps.file.title);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: t.print }));
    expect(print).toHaveBeenCalled();
    expect(document.querySelector('.studio-print')).not.toBeNull();
  });
});

describe('the case with risk', () => {
  test('has a risk step that cannot be skipped empty, and the model says to consult the supervisor that day', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/w');
    await stepHeading(t.steps.file.title);
    expect(screen.getByText(t.stepOf(1, 10))).toBeInTheDocument();
    await next(user);
    await next(user);
    expect(await stepHeading(t.steps.risk.title)).toHaveFocus();
    await next(user);
    expect(screen.getByRole('alert')).toHaveTextContent(t.steps.risk.missing);
    expect(screen.getByRole('textbox', { name: t.steps.risk.risk })).toHaveFocus();
    await user.type(screen.getByRole('textbox', { name: t.steps.risk.risk }), 'Wishes she would not wake up');
    await user.type(screen.getByRole('textbox', { name: t.steps.risk.protective }), 'Her daughter');
    await user.type(screen.getByRole('textbox', { name: t.steps.risk.safety }), 'Medicines out of the house');
    await next(user);
    expect(await stepHeading(t.steps.fivep.title)).toBeInTheDocument();
    expect(w.risk!.model.consult).toMatch(/supervisor/i);
    expect(w.risk!.model.consult).toMatch(/today|same day/i);
  });
  test('only W and J have a risk step', () => {
    expect(casesEn.filter((c) => c.risk).map((c) => c.id)).toEqual(['w', 'j']);
    expect(stepsFor(m)).not.toContain('risk');
    expect(stepsFor(w)).toEqual(['file', 'problems', 'risk', 'fivep', 'mechanism', 'culture', 'sharing', 'plan', 'newinfo', 'review']);
  });
});

describe('Traditional Chinese', () => {
  test('the index and a case read in Chinese', async () => {
    localStorage.setItem('cm.practice.locale', 'zh-Hant');
    mount('/practice/studio/l');
    const c = casesZhHant.find((x) => x.id === 'l')!;
    expect(await screen.findByRole('heading', { level: 1, name: c.title })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: uiZhHant.steps.file.title })).toBeInTheDocument();
  });
});

describe('storage', () => {
  test('versioned, per case, and only what was saved', () => {
    const s = new Mem();
    const a = emptyWork(m); a.mechanism = 'loop A';
    const b = emptyWork(w); b.mechanism = 'loop B';
    expect(saveCopy(s, 'm', a, new Date('2026-12-17T10:00:00Z'))).toBe('saved');
    expect(saveCopy(s, 'w', b)).toBe('saved');
    expect(loadCopy(s, 'm')!.work.mechanism).toBe('loop A');
    expect(loadCopy(s, 'm')!.savedAt).toBe('2026-12-17T10:00:00.000Z');
    expect(loadCopy(s, 'w')!.work.mechanism).toBe('loop B');
    deleteCopy(s, 'm');
    expect(loadCopy(s, 'm')).toBeNull();
    expect(loadCopy(s, 'w')).not.toBeNull();
    deleteCopy(s, 'w');
    expect(s.getItem(STUDIO_KEY)).toBeNull();
  });
  test('refuses a copy that is too big, and keeps the old one', () => {
    const s = new Mem();
    const ok = emptyWork(m); ok.mechanism = 'small';
    saveCopy(s, 'm', ok);
    const big = emptyWork(m); big.mechanism = 'x'.repeat(MAX_COPY_CHARS + 1);
    expect(saveCopy(s, 'm', big)).toBe('tooBig');
    expect(loadCopy(s, 'm')!.work.mechanism).toBe('small');
  });
  test('ignores another version, broken JSON and the wrong shape', () => {
    const s = new Mem();
    s.setItem(STUDIO_KEY, JSON.stringify({ version: 2, cases: { m: { savedAt: 'x', work: {} } } }));
    expect(loadCopy(s, 'm')).toBeNull();
    s.setItem(STUDIO_KEY, '{not json');
    expect(loadCopy(s, 'm')).toBeNull();
    s.setItem(STUDIO_KEY, JSON.stringify({ version: 1, cases: { m: { savedAt: '2026-12-17T10:00:00.000Z', work: { problems: 'no', goals: [{ text: 5 }], sort: { x: 'nonsense' } } } } }));
    const got = loadCopy(s, 'm')!;
    expect(got.work.problems).toEqual(emptyWork(m).problems);
    expect(got.work.goals[0].text).toBe('');
    expect(got.work.sort).toEqual({});
  });
  test('a storage that throws gives an error, not a crash', () => {
    const s = new Mem();
    s.setItem = () => { throw new Error('full'); };
    expect(saveCopy(s, 'm', emptyWork(m))).toBe('error');
  });
});

describe('content', () => {
  test('five cases in both languages; the three general ones have the same shape', () => {
    expect(casesEn.map((c) => [c.id, c.kind])).toEqual([['m', 'general'], ['l', 'general'], ['w', 'general'], ['r', 'eft'], ['j', 'dbt']]);
    expect(casesZhHant.map((c) => [c.id, c.kind])).toEqual(casesEn.map((c) => [c.id, c.kind]));
    for (const c of casesEn.filter((x): x is GeneralCase => x.kind === 'general')) {
      const z = casesZhHant.find((x) => x.id === c.id)! as GeneralCase;
      expect(z.facts.map((f) => [f.id, f.p])).toEqual(c.facts.map((f) => [f.id, f.p]));
      expect(z.file.excerpts.length).toBe(c.file.excerpts.length);
      expect(z.model.problems.length).toBe(c.model.problems.length);
      expect(z.model.goals.map((g) => g.part)).toEqual(c.model.goals.map((g) => g.part));
      expect(Boolean(z.risk)).toBe(Boolean(c.risk));
      expect(c.file.excerpts.length).toBeGreaterThanOrEqual(2);
      expect(c.file.excerpts.length).toBeLessThanOrEqual(3);
      expect(c.model.problems.length).toBeGreaterThanOrEqual(2);
      expect(c.model.problems.length).toBeLessThanOrEqual(4);
      expect(c.model.goals.length).toBeGreaterThanOrEqual(2);
      expect(c.model.goals.length).toBeLessThanOrEqual(3);
      // Every P has at least one given fact, so the grid can be filled.
      for (const p of FIVE_P) expect(c.facts.some((f) => f.p === p), `${c.id} ${p}`).toBe(true);
    }
  });
  test('the self-check has 6 to 8 items in both languages', () => {
    expect(t.steps.review.checks.length).toBeGreaterThanOrEqual(6);
    expect(t.steps.review.checks.length).toBeLessThanOrEqual(8);
    expect(uiZhHant.steps.review.checks).toHaveLength(t.steps.review.checks.length);
    expect(uiZhHant.why.refs).toHaveLength(t.why.refs.length);
  });
  test('the evidence panel says honestly that the evidence on outcome is weak or mixed', () => {
    expect(t.why.evidence).toMatch(/weak|mixed/i);
    expect(t.why.evidence).toMatch(/training/i);
  });
  test('the risk model names risk and protective factors and a safety plan step, in both languages', () => {
    for (const c of [w, casesZhHant.find((x) => x.id === 'w')!]) {
      expect(c.risk!.model.risk.length).toBeGreaterThan(0);
      expect(c.risk!.model.protective.length).toBeGreaterThan(0);
      expect(c.risk!.model.safety.length).toBeGreaterThan(0);
    }
    for (const c of [j, casesZhHant.find((x) => x.id === 'j')!]) {
      expect(c.risk!.model.risk.length).toBeGreaterThan(0);
      expect(c.risk!.model.protective.length).toBeGreaterThan(0);
      expect(c.risk!.model.safety.length).toBeGreaterThan(0);
    }
    expect(j.risk!.model.consult).toMatch(/supervisor/i);
    expect(j.risk!.model.consult).toMatch(/same day/i);
    expect(casesZhHant.find((x) => x.id === 'j')!.risk!.model.consult).toMatch(/督導/);
    expect(casesZhHant.find((x) => x.id === 'j')!.risk!.model.consult).toMatch(/當天/);
    expect(casesZhHant.find((x) => x.id === 'w')!.risk!.model.consult).toMatch(/督導/);
    expect(casesZhHant.find((x) => x.id === 'w')!.risk!.model.consult).toMatch(/當天|今天/);
  });
});


describe('steps per case', () => {
  test('the EFT case: markers, emotion types, core pain and a task plan, then sharing, new information and review', () => {
    expect(stepsFor(r)).toEqual(['file', 'problems', 'markers', 'emotions', 'pain', 'tasks', 'sharing', 'newinfo', 'review']);
  });
  test('the DBT case: risk first, then the biosocial account, targets, a chain, solutions and commitment', () => {
    expect(stepsFor(j)).toEqual(['file', 'risk', 'biosocial', 'targets', 'chain', 'solutions', 'commitment', 'newinfo', 'review']);
  });
  test('the DBT case always has the risk step, and general cases never get the model-specific steps', () => {
    expect(stepsFor({ ...j, risk: undefined } as unknown as DbtCase)).toContain('risk');
    for (const c of [m, w]) for (const k of ['markers', 'emotions', 'pain', 'tasks', 'biosocial', 'targets', 'chain', 'solutions', 'commitment']) expect(stepsFor(c)).not.toContain(k);
  });
  test('each marker has its matching task, and the type lists are in teaching order', () => {
    expect(EFT_MARKERS).toEqual(['feltSense', 'split', 'unfinished', 'puzzling', 'none']);
    expect(EFT_MARKERS.map((k) => TASK_FOR_MARKER[k])).toEqual(['focusing', 'twoChair', 'emptyChair', 'unfolding', 'exploration']);
    expect([...EFT_TASKS].sort()).toEqual(Object.values(TASK_FOR_MARKER).sort());
    expect(EMOTION_TYPES).toEqual(['primaryAdaptive', 'primaryMaladaptive', 'secondary', 'instrumental']);
  });
  test('the target hierarchy is in DBT order: life-threatening, therapy-interfering, quality of life, skills', () => {
    expect(DBT_LEVELS).toEqual(['lifeThreatening', 'therapyInterfering', 'qualityOfLife', 'skills']);
    expect(CHAIN_PARTS).toEqual(['vulnerability', 'prompt', 'link', 'behaviour', 'consequence']);
  });
});

const go = async (user: ReturnType<typeof userEvent.setup>, n: number) => { for (let k = 0; k < n; k++) await next(user); };

describe('the EFT case (Client R)', () => {
  test('markers: sort each session moment by tapping a marker type (keyboard works), the grid follows', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/r');
    expect(await screen.findByRole('heading', { level: 1, name: r.title })).toBeInTheDocument();
    await stepHeading(t.steps.file.title);
    expect(screen.getByText(t.stepOf(1, 9))).toBeInTheDocument();
    await go(user, 2);
    expect(await stepHeading(t.steps.markers.title)).toHaveFocus();
    const moment = r.moments[0];
    const group = screen.getByRole('radiogroup', { name: moment.text });
    for (const k of EFT_MARKERS) expect(within(group).getByRole('radio', { name: t.markers[k].label })).toBeInTheDocument();
    await user.click(within(group).getByRole('radio', { name: t.markers.split.label }));
    const grid = screen.getByRole('region', { name: t.steps.markers.gridHeading });
    expect(within(within(grid).getByRole('list', { name: t.markers.split.label })).getByText(moment.text)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(within(within(grid).getByRole('list', { name: t.markers.unfinished.label })).getByText(moment.text)).toBeInTheDocument();
  });

  test('walks to the review: emotion types, core pain, a task for a marker, and the model with the differences marked', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/r');
    await stepHeading(t.steps.file.title);
    expect(screen.getByRole('heading', { level: 3, name: t.evidenceHeading })).toBeInTheDocument();
    await next(user);
    await user.type(screen.getByRole('textbox', { name: t.steps.problems.label(1) }), 'Shouts at his son, then regrets it');
    await next(user);
    await stepHeading(t.steps.markers.title);
    const wrong = r.moments.find((x) => x.marker !== 'none')!;
    await user.click(within(screen.getByRole('radiogroup', { name: wrong.text })).getByRole('radio', { name: t.markers.none.label }));
    await next(user);
    expect(await stepHeading(t.steps.emotions.title)).toHaveFocus();
    const em = r.emotions[0];
    const eg = screen.getByRole('radiogroup', { name: em.text });
    for (const k of EMOTION_TYPES) expect(within(eg).getByRole('radio', { name: t.emotionTypes[k].label })).toBeInTheDocument();
    await user.click(within(eg).getByRole('radio', { name: t.emotionTypes[em.type].label }));
    await next(user);
    expect(await stepHeading(t.steps.pain.title)).toHaveFocus();
    await user.type(screen.getByRole('textbox', { name: t.steps.pain.core }), 'Something wrong with me');
    await next(user);
    expect(await stepHeading(t.steps.tasks.title)).toHaveFocus();
    const task1 = screen.getByRole('combobox', { name: `${t.steps.tasks.entry(1)}: ${t.steps.tasks.task}` });
    expect(within(task1).getAllByRole('option').slice(1).map((o) => o.textContent)).toEqual(EFT_TASKS.map((k) => t.eftTasks[k]));
    await user.type(screen.getByRole('textbox', { name: `${t.steps.tasks.entry(1)}: ${t.steps.tasks.marker}` }), '"Useless", at midnight');
    await user.selectOptions(task1, 'twoChair');
    await next(user);
    await stepHeading(t.steps.sharing.title);
    expect(screen.getByText(t.eft.sharingIntro)).toBeInTheDocument();
    await next(user);
    await stepHeading(t.steps.newinfo.title);
    expect(screen.getByText(r.newInfo.label)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: t.steps.newinfo.title })).getByText('Something wrong with me')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: t.eft.newinfoGoal }), 'Offer unfolding for the milk');
    await next(user);
    expect(await stepHeading(t.steps.review.title)).toHaveFocus();
    const yours = screen.getByRole('region', { name: t.steps.review.yours });
    const model = screen.getByRole('region', { name: t.steps.review.model });
    expect(within(yours).getByText('Something wrong with me')).toBeInTheDocument();
    expect(within(yours).getByText('"Useless", at midnight')).toBeInTheDocument();
    expect(within(yours).getByText('Offer unfolding for the milk')).toBeInTheDocument();
    expect(within(model).getByText(r.model.core)).toBeInTheDocument();
    expect(within(model).getByText(new RegExp(t.steps.review.sortDiff(t.markers.none.label).replace(/[()]/g, '.')))).toBeInTheDocument();
    const boxes = within(screen.getByRole('group', { name: t.steps.review.checkHeading })).getAllByRole('checkbox');
    expect(boxes.map((b) => b.closest('label')!.textContent)).toEqual(t.eft.checks);
    expect(studioKeys()).toEqual([]);
  });
});

describe('the DBT case (Client J)', () => {
  test('the risk step comes first after the file and cannot be skipped empty; the model says to consult the supervisor the same day', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/j');
    expect(await screen.findByRole('heading', { level: 1, name: j.title })).toBeInTheDocument();
    await stepHeading(t.steps.file.title);
    expect(screen.getByText(t.stepOf(1, 9))).toBeInTheDocument();
    await next(user);
    expect(await stepHeading(t.steps.risk.title)).toHaveFocus();
    expect(screen.getByText(j.risk.intro)).toBeInTheDocument();
    await next(user);
    expect(screen.getByRole('alert')).toHaveTextContent(t.steps.risk.missing);
    expect(screen.getByRole('textbox', { name: t.steps.risk.risk })).toHaveFocus();
    await user.type(screen.getByRole('textbox', { name: t.steps.risk.risk }), 'Acts fast when upset');
    await user.type(screen.getByRole('textbox', { name: t.steps.risk.protective }), 'Came on her own');
    await next(user);
    expect(screen.getByRole('textbox', { name: t.steps.risk.safety })).toHaveFocus();
    await user.type(screen.getByRole('textbox', { name: t.steps.risk.safety }), 'Ask again after a missed session');
    await next(user);
    expect(await stepHeading(t.steps.biosocial.title)).toHaveFocus();
  });

  test('targets are sorted into the hierarchy, shown in hierarchy order', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/j');
    await stepHeading(t.steps.file.title);
    await next(user);
    for (const k of ['risk', 'protective', 'safety'] as const) await user.type(screen.getByRole('textbox', { name: t.steps.risk[k] }), 'x');
    await go(user, 2);
    expect(await stepHeading(t.steps.targets.title)).toHaveFocus();
    const grid = screen.getByRole('region', { name: t.steps.targets.gridHeading });
    expect(within(grid).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(DBT_LEVELS.map((k) => t.levels[k].label));
    const target = j.targets.find((x) => x.level === 'therapyInterfering')!;
    await user.click(within(screen.getByRole('radiogroup', { name: target.text })).getByRole('radio', { name: t.levels.therapyInterfering.label }));
    expect(within(within(grid).getByRole('list', { name: t.levels.therapyInterfering.label })).getByText(target.text)).toBeInTheDocument();
  });

  test('the chain: links can be put in order with move buttons (focus stays, the move is announced) and each link given its part', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/j');
    await stepHeading(t.steps.file.title);
    await next(user);
    for (const k of ['risk', 'protective', 'safety'] as const) await user.type(screen.getByRole('textbox', { name: t.steps.risk[k] }), 'x');
    await go(user, 3);
    expect(await stepHeading(t.steps.chain.title)).toHaveFocus();
    const list = screen.getByRole('list', { name: t.steps.chain.orderHeading });
    const texts = () => within(list).getAllByRole('listitem').map((li) => li.querySelector('.studio-link-text')!.textContent);
    const byId = (id: string) => j.chain.find((x) => x.id === id)!.text;
    expect(texts()).toEqual(j.chainStart.map(byId));
    const second = byId(j.chainStart[1]!);
    const up = screen.getByRole('button', { name: t.steps.chain.up(second) });
    await user.click(up);
    expect(texts()[0]).toBe(second);
    expect(screen.getByRole('button', { name: t.steps.chain.up(second) })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(t.steps.chain.moved(second, 1, j.chain.length));
    const down = screen.getByRole('button', { name: t.steps.chain.down(second) });
    await user.click(down);
    expect(texts()[1]).toBe(second);
    expect(screen.getByRole('button', { name: t.steps.chain.down(second) })).toHaveFocus();
    const link = j.chain[0]!;
    const g = screen.getByRole('radiogroup', { name: link.text });
    for (const k of CHAIN_PARTS) expect(within(g).getByRole('radio', { name: t.chainParts[k].label })).toBeInTheDocument();
    await user.click(within(g).getByRole('radio', { name: t.chainParts.prompt.label }));
    expect(within(g).getByRole('radio', { name: t.chainParts.prompt.label })).toBeChecked();
  });

  test('walks to the review: the model chain is in order with my differences marked, and the self-check is DBT-specific', async () => {
    const user = userEvent.setup();
    mount('/practice/studio/j');
    await stepHeading(t.steps.file.title);
    await next(user);
    for (const k of ['risk', 'protective', 'safety'] as const) await user.type(screen.getByRole('textbox', { name: t.steps.risk[k] }), 'x');
    await next(user);
    await stepHeading(t.steps.biosocial.title);
    await user.type(screen.getByRole('textbox', { name: t.steps.biosocial.sensitivity }), 'Feelings come fast and strong');
    await next(user);
    await stepHeading(t.steps.targets.title);
    await next(user);
    await stepHeading(t.steps.chain.title);
    const link = j.chain.find((x) => x.part === 'behaviour')!;
    await user.click(within(screen.getByRole('radiogroup', { name: link.text })).getByRole('radio', { name: t.chainParts.consequence.label }));
    await next(user);
    expect(await stepHeading(t.steps.solutions.title)).toHaveFocus();
    const linkBox = screen.getByRole('combobox', { name: `${t.steps.solutions.entry(1)}: ${t.steps.solutions.link}` });
    await user.selectOptions(linkBox, j.model.solutions[0]!.link);
    await user.selectOptions(screen.getByRole('combobox', { name: `${t.steps.solutions.entry(1)}: ${t.steps.solutions.skill}` }), 'stopFirst');
    await next(user);
    expect(await stepHeading(t.steps.commitment.title)).toHaveFocus();
    await user.type(screen.getByRole('textbox', { name: t.steps.commitment.step }), 'Phone in another room for two weeks');
    await next(user);
    await stepHeading(t.steps.newinfo.title);
    await next(user);
    expect(await stepHeading(t.steps.review.title)).toHaveFocus();
    const yours = screen.getByRole('region', { name: t.steps.review.yours });
    const model = screen.getByRole('region', { name: t.steps.review.model });
    expect(within(yours).getByText('Feelings come fast and strong')).toBeInTheDocument();
    expect(within(yours).getByText('Phone in another room for two weeks')).toBeInTheDocument();
    const chain = within(model).getByRole('list', { name: t.dbt.model.chain });
    expect(within(chain).getAllByRole('listitem').map((li) => li.querySelector('.studio-link-text')!.textContent)).toEqual(j.chain.map((x) => x.text));
    expect(within(chain).getByText(new RegExp(t.steps.review.sortDiff(t.chainParts.consequence.label).replace(/[()]/g, '.')))).toBeInTheDocument();
    expect(within(model).getByText(j.risk.model.consult)).toBeInTheDocument();
    const boxes = within(screen.getByRole('group', { name: t.steps.review.checkHeading })).getAllByRole('checkbox');
    expect(boxes.map((b) => b.closest('label')!.textContent)).toEqual(t.dbt.checks);
    expect(studioKeys()).toEqual([]);
  });
});

describe('the model-specific cases: content', () => {
  const pairs = [[r, casesZhHant.find((x) => x.id === 'r')! as EftCase], [j, casesZhHant.find((x) => x.id === 'j')! as DbtCase]] as const;
  test('the EFT case has the same shape in both languages, and every marker type but one is used', () => {
    const z = pairs[0][1];
    expect(z.kind).toBe('eft');
    expect(z.moments.map((x) => [x.id, x.marker])).toEqual(r.moments.map((x) => [x.id, x.marker]));
    expect(z.emotions.map((x) => [x.id, x.type])).toEqual(r.emotions.map((x) => [x.id, x.type]));
    expect(z.model.tasks.map((x) => x.task)).toEqual(r.model.tasks.map((x) => x.task));
    expect(r.moments.length).toBeGreaterThanOrEqual(5);
    expect(new Set(r.moments.map((x) => x.marker)).size).toBeGreaterThanOrEqual(4);
    for (const k of ['primaryAdaptive', 'primaryMaladaptive', 'secondary'] as const) expect(r.emotions.some((x) => x.type === k), k).toBe(true);
    expect(r.model.tasks.length).toBeGreaterThanOrEqual(2);
    expect(r.model.tasks.length).toBeLessThanOrEqual(3);
    // Each task in the model answers the marker it is for.
    for (const task of r.model.tasks) expect(Object.values(TASK_FOR_MARKER)).toContain(task.task);
  });
  test('the DBT case has the same shape in both languages; the chain starts shuffled and runs vulnerability → prompt → links → behaviour → consequences', () => {
    const z = pairs[1][1];
    expect(z.kind).toBe('dbt');
    expect(z.targets.map((x) => [x.id, x.level])).toEqual(j.targets.map((x) => [x.id, x.level]));
    expect(z.chain.map((x) => [x.id, x.part])).toEqual(j.chain.map((x) => [x.id, x.part]));
    expect(z.chainStart).toEqual(j.chainStart);
    expect(z.model.solutions.map((x) => [x.link, x.skill])).toEqual(j.model.solutions.map((x) => [x.link, x.skill]));
    for (const level of DBT_LEVELS) expect(j.targets.some((x) => x.level === level), level).toBe(true);
    expect([...j.chainStart].sort()).toEqual(j.chain.map((x) => x.id).sort());
    expect(j.chainStart).not.toEqual(j.chain.map((x) => x.id));
    const parts = j.chain.map((x) => x.part);
    expect(parts[0]).toBe('vulnerability');
    expect(parts.indexOf('prompt')).toBeGreaterThan(parts.lastIndexOf('vulnerability'));
    expect(parts.indexOf('behaviour')).toBeGreaterThan(parts.indexOf('prompt'));
    expect(parts.indexOf('link')).toBeGreaterThan(parts.indexOf('prompt'));
    expect(parts.indexOf('link')).toBeLessThan(parts.indexOf('behaviour'));
    expect(parts[parts.length - 1]).toBe('consequence');
    for (const s of j.model.solutions) expect(j.chain.map((x) => x.id)).toContain(s.link);
  });
  test('self-checks of 6 to 8 items, and evidence notes with real references, in both languages', () => {
    for (const ui of [uiEn, uiZhHant]) {
      for (const list of [ui.eft.checks, ui.dbt.checks]) {
        expect(list.length).toBeGreaterThanOrEqual(6);
        expect(list.length).toBeLessThanOrEqual(8);
      }
    }
    expect(uiZhHant.eft.checks).toHaveLength(uiEn.eft.checks.length);
    expect(uiZhHant.dbt.checks).toHaveLength(uiEn.dbt.checks.length);
    for (const [en, zh] of pairs) {
      expect(zh.evidence!.refs.map((x) => x.verify)).toEqual(en.evidence!.refs.map((x) => x.verify));
      expect(en.evidence!.text).toMatch(/evidence/i);
    }
    expect(r.evidence!.refs.map((x) => x.text).join(' ')).toMatch(/Greenberg, L\. S\., & Goldman, R\. N\. \(2007\)/);
    const dbtRefs = j.evidence!.refs.map((x) => x.text).join(' ');
    expect(dbtRefs).toMatch(/Linehan, M\. M\. \(1993\)/);
    expect(dbtRefs).toMatch(/Linehan, M\. M\. \(2015\)/);
    expect(dbtRefs).toMatch(/Rizvi, S\. L\. \(2019\)/);
  });
  test('the model answers say "one good version, not the answer", through the shared model note', () => {
    expect(t.steps.review.modelNote).toMatch(/one good version, not the answer/i);
    expect(uiZhHant.steps.review.modelNote).toMatch(/不是標準答案/);
  });
  test('names no means or method of self-harm, in either language (the DBT and EFT cases)', () => {
    const EN = /\b(pills?|overdos\w*|tablets?|rope|hang\w*|jump\w*|knife|knives|blade|razor|cut(?:ting|s)?|poison\w*|gun|firearm|bridge\w*|rooftop|charcoal|ledge|wrists?|medication|medicine|burn\w*)\b/i;
    const ZH = /藥|跳樓|跳下|燒炭|上吊|割|刀|安眠|農藥|天台|頂樓|橋上|槍|毒|燙/;
    for (const [en, zh] of pairs) {
      expect(JSON.stringify(en).match(EN)?.[0], en.id).toBeUndefined();
      expect(JSON.stringify(zh).match(ZH)?.[0], zh.id).toBeUndefined();
    }
    expect(JSON.stringify(uiEn.dbt).match(EN)?.[0]).toBeUndefined();
    expect(JSON.stringify(uiZhHant.dbt).match(ZH)?.[0]).toBeUndefined();
  });
});

describe('storage, for the model-specific cases', () => {
  test('still one copy per case; EFT and DBT work come back as saved', () => {
    const s = new Mem();
    const a = emptyWork(r); a.eft.markers = { [r.moments[0]!.id]: 'split' }; a.eft.core = 'not good enough';
    a.eft.tasks[0] = { marker: 'midnight', task: 'twoChair', why: 'a split', hold: 'if overwhelmed' };
    const b = emptyWork(j); b.dbt.targets = { [j.targets[0]!.id]: 'qualityOfLife' }; b.dbt.order = [...j.chainStart].reverse();
    b.dbt.parts = { [j.chain[0]!.id]: 'vulnerability' }; b.dbt.solutions[0] = { link: j.chain[2]!.id, skill: 'stopFirst', what: 'window', why: 'before typing' };
    expect(saveCopy(s, 'r', a)).toBe('saved');
    expect(saveCopy(s, 'j', b)).toBe('saved');
    expect(saveCopy(s, 'm', emptyWork(m))).toBe('saved');
    expect(loadCopy(s, 'r')!.work.eft).toEqual(a.eft);
    expect(loadCopy(s, 'j')!.work.dbt).toEqual(b.dbt);
    expect(loadCopy(s, 'm')!.work.eft).toEqual(emptyWork().eft);
    deleteCopy(s, 'r');
    expect(loadCopy(s, 'r')).toBeNull();
    expect(loadCopy(s, 'j')).not.toBeNull();
  });
  test('broken EFT and DBT parts are cleaned, not trusted', () => {
    const s = new Mem();
    s.setItem(STUDIO_KEY, JSON.stringify({ version: 1, cases: { j: { savedAt: '2026-12-17T10:00:00.000Z', work: {
      eft: { markers: { a: 'nonsense', b: 'split' }, tasks: [{ task: 'hypnosis', why: 3 }] },
      dbt: { targets: { a: 'top' }, order: 'no', parts: { a: 'prompt', b: 7 }, solutions: 'x', reason: 9 },
    } } } }));
    const got = loadCopy(s, 'j')!.work;
    expect(got.eft.markers).toEqual({ b: 'split' });
    expect(got.eft.tasks[0]).toEqual({ marker: '', task: '', why: '', hold: '' });
    expect(got.dbt.targets).toEqual({});
    expect(got.dbt.order).toEqual([]);
    expect(got.dbt.parts).toEqual({ a: 'prompt' });
    expect(got.dbt.solutions).toEqual(emptyWork().dbt.solutions);
    expect(got.dbt.reason).toBe('');
  });
});

describe('Traditional Chinese, the model-specific cases', () => {
  test('the DBT case reads in Chinese', async () => {
    localStorage.setItem('cm.practice.locale', 'zh-Hant');
    mount('/practice/studio/j');
    const c = casesZhHant.find((x) => x.id === 'j')!;
    expect(await screen.findByRole('heading', { level: 1, name: c.title })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: uiZhHant.steps.file.title })).toBeInTheDocument();
  });
});
