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
import { FIVE_P, stepsFor } from './types';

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

describe('studioFlag: off unless the build says "true"', () => {
  test.each([[{}, false], [{ VITE_PRACTICE_STUDIO: 'false' }, false], [{ VITE_PRACTICE_STUDIO: '1' }, false], [{ VITE_PRACTICE_STUDIO: 'true' }, true]])('%j', (env, want) => expect(studioFlag(env)).toBe(want));
});

describe('with the switch off (what students get today)', () => {
  test.each(['/practice/studio', '/practice/studio/m', '/practice/studio/w'])('%s is a page that does not exist', async (url) => {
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
  test('lists three made-up cases and explains why the structure is what it is', async () => {
    mount('/practice/studio');
    expect(await screen.findByRole('heading', { level: 1, name: t.heading })).toBeInTheDocument();
    for (const c of casesEn) expect(screen.getByRole('heading', { level: 2, name: c.title })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: new RegExp(t.open) })).toHaveLength(3);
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

const m = casesEn.find((c) => c.id === 'm')!;
const w = casesEn.find((c) => c.id === 'w')!;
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
  test('only the third case has a risk step', () => {
    expect(casesEn.filter((c) => c.risk).map((c) => c.id)).toEqual(['w']);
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
  test('three cases in both languages, the same shape', () => {
    expect(casesEn.map((c) => c.id)).toEqual(['m', 'l', 'w']);
    expect(casesZhHant.map((c) => c.id)).toEqual(['m', 'l', 'w']);
    for (const c of casesEn) {
      const z = casesZhHant.find((x) => x.id === c.id)!;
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
    expect(casesZhHant.find((x) => x.id === 'w')!.risk!.model.consult).toMatch(/督導/);
    expect(casesZhHant.find((x) => x.id === 'w')!.risk!.model.consult).toMatch(/當天|今天/);
  });
});

