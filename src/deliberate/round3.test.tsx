import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { LOG_KEY } from './log';

// Third round (docs/design/2026-12-15-person-centred.md): the rest of Rousmaniere's practical chapters as exercises.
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

const mount = (url: string, on: boolean) => render(
  <MemoryRouter initialEntries={[url]}>
    <App store={createLocalStore(storage)} storage={storage} deliberateEnabled={on} />
  </MemoryRouter>,
);
/** Everything both storages hold, as one string, to look for anything typed or chosen on a page. */
const stored = () => JSON.stringify([[...storage.m.entries()], { ...localStorage }, { ...sessionStorage }]);
const NEW_PAGES = ['/practice/inner-game', '/practice/supervision'];

describe('with the switch off', () => {
  test.each(NEW_PAGES)('%s is a page that does not exist, and nothing is stored', async (url) => {
    mount(url, false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
    expect(storage.getItem(LOG_KEY)).toBeNull();
    expect(stored()).not.toMatch(/inner|supervision/i);
  });
});

describe('worksheets: the rest of chapters 10 and 11', () => {
  const ws = d.worksheets;
  const allSheets = ws.groups.flatMap((g) => g.sheets);

  test('grouped under h2, one h3 per sheet, with a list of contents that links to each group', async () => {
    mount('/practice/worksheets', true);
    expect(await screen.findByRole('heading', { level: 1, name: ws.heading })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(ws.groups.map((g) => g.title));
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(allSheets.map((s) => s.title));
    const nav = screen.getByRole('navigation', { name: ws.contents });
    for (const g of ws.groups) {
      const link = within(nav).getByRole('link', { name: g.title });
      const target = document.getElementById(link.getAttribute('href')!.slice(1));
      expect(target).not.toBeNull();
      expect(target).toHaveTextContent(g.title);
    }
    // Following a contents link moves focus to that group's heading.
    const user = userEvent.setup();
    await user.click(within(nav).getByRole('link', { name: ws.groups[2].title }));
    await vi.waitFor(() => expect(screen.getByRole('heading', { level: 2, name: ws.groups[2].title })).toHaveFocus());
  });

  test('what you see and what you hear are separate sheets (exercises 2 and 3)', () => {
    const sources = allSheets.map((s) => s.source);
    expect(sources.some((s) => /exercise 2\b/.test(s))).toBe(true);
    expect(sources.some((s) => /exercise 3\b/.test(s))).toBe(true);
    for (const n of [4, 6, 7, 8, 9]) expect(sources.some((s) => new RegExp(`exercise ${n}\\b`).test(s))).toBe(true);
    // Each source names one exercise only, so a sheet never quietly covers two.
    for (const s of sources) expect(s.match(/exercises? \d/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  test('the endurance ladder uses the course’s own fictional clients, and every line is shown', async () => {
    mount('/practice/worksheets', true);
    await screen.findByRole('heading', { level: 1, name: ws.heading });
    const ladder = allSheets.find((s) => s.lines)!;
    expect(ladder.lines!.length).toBeGreaterThanOrEqual(5);
    expect(new Set(ladder.lines!.map((l) => l.who))).toEqual(new Set(['M', 'R', 'J']));
    for (const l of ladder.lines!) {
      expect(screen.getByText(l.text)).toBeInTheDocument();
      expect(screen.getByText(l.cue)).toBeInTheDocument();
    }
  });

  test('the expert-recordings sheet says recordings need permission', () => {
    const expert = allSheets.find((s) => /exercise 8\b/.test(s.source))!;
    expect(expert.before).toMatch(/permission/i);
    expect(expert.before).toMatch(/consent/i);
  });

  test('the model sheet links to the course’s EFT and DBT stages', async () => {
    mount('/practice/worksheets', true);
    await screen.findByRole('heading', { level: 1, name: ws.heading });
    const model = allSheets.find((s) => s.links)!;
    expect(model.links!.map((l) => l.to)).toEqual(['/s/eft', '/s/dbt']);
    for (const l of model.links!) expect(screen.getByRole('link', { name: l.label })).toHaveAttribute('href', l.to);
  });

  test('the print button and the contents are not printed', async () => {
    mount('/practice/worksheets', true);
    await screen.findByRole('heading', { level: 1, name: ws.heading });
    for (const b of within(screen.getByRole('main')).getAllByRole('button')) expect(b.closest('.no-print')).not.toBeNull();
    expect(screen.getByRole('navigation', { name: ws.contents }).closest('.no-print')).not.toBeNull();
  });
});

describe('the inner game (chapter 12)', () => {
  const g = d.innerGame;
  test('the guide links to it', async () => {
    const user = userEvent.setup();
    mount('/practice', true);
    await user.click(await screen.findByRole('link', { name: g.guideLink }));
    expect(await screen.findByRole('heading', { level: 1, name: g.heading })).toBeInTheDocument();
  });

  test('notice the pull, name it, choose a next step; each step takes focus; nothing is stored', async () => {
    const user = userEvent.setup();
    mount('/practice/inner-game', true);
    expect(await screen.findByRole('heading', { level: 1, name: g.heading })).toBeInTheDocument();

    // Step 1: notice.
    expect(screen.getByRole('heading', { level: 2, name: g.notice.title })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: g.notice.options[0] }));
    await user.type(screen.getByRole('textbox', { name: g.notice.wordLabel }), 'dread-xyz');
    await user.click(screen.getByRole('button', { name: g.next }));

    // Step 2: name it kindly. The answer about how practice feels decides the reply.
    expect(screen.getByRole('heading', { level: 2, name: g.name.title })).toHaveFocus();
    expect(screen.getByText(g.name.frustration)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: g.name.options.must.label }));
    expect(screen.getByText(g.name.options.must.reply)).toBeInTheDocument();
    expect(screen.queryByText(g.name.options.chosen.reply)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: g.next }));

    // Step 3: one small next step.
    expect(screen.getByRole('heading', { level: 2, name: g.step.title })).toHaveFocus();
    expect(screen.getByRole('button', { name: g.finish })).toBeDisabled();
    const warm = g.step.options.find((o) => o.to === '/practice/warmup')!;
    await user.click(screen.getByRole('radio', { name: warm.label }));
    await user.click(screen.getByRole('button', { name: g.finish }));

    // The end: the chosen step, with a link where the step lives on the site.
    expect(screen.getByRole('heading', { level: 2, name: g.done.heading })).toHaveFocus();
    expect(screen.getByText(warm.label)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: g.done.go })).toHaveAttribute('href', '/practice/warmup');
    expect(stored()).not.toContain('dread-xyz');
    expect(stored()).not.toContain(warm.label);
    expect(storage.getItem(LOG_KEY)).toBeNull();
  });

  test('a step in your own words works too, and is not stored', async () => {
    const user = userEvent.setup();
    mount('/practice/inner-game', true);
    await screen.findByRole('heading', { level: 1, name: g.heading });
    await user.click(screen.getByRole('button', { name: g.next }));
    await user.click(screen.getByRole('button', { name: g.next }));
    await user.type(screen.getByRole('textbox', { name: g.step.ownLabel }), 'one item after lunch-xyz');
    await user.click(screen.getByRole('button', { name: g.finish }));
    expect(screen.getByText('one item after lunch-xyz')).toBeInTheDocument();
    expect(stored()).not.toContain('lunch-xyz');
    await user.click(screen.getByRole('button', { name: g.again }));
    expect(screen.getByRole('heading', { level: 2, name: g.notice.title })).toHaveFocus();
  });

  test('it says where to turn when it is more than practice, and how strong the evidence is', async () => {
    mount('/practice/inner-game', true);
    await screen.findByRole('heading', { level: 1, name: g.heading });
    expect(screen.getByText(g.care)).toBeInTheDocument();
    expect(screen.getByText(g.evidence)).toBeInTheDocument();
    expect(g.evidence).toMatch(/^Evidence: (early|indirect|stronger)\b/);
  });
});

describe('bring this to supervision (chapters 13 and 14)', () => {
  const sv = d.supervision;
  test('a printable sheet for the student and a section for supervisors', async () => {
    mount('/practice/supervision', true);
    expect(await screen.findByRole('heading', { level: 1, name: sv.heading })).toBeInTheDocument();
    const h2 = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(h2).toEqual([sv.studentHeading, sv.supervisorHeading]);
    const fields = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    for (const f of sv.fields) expect(fields).toContain(f.title);
    for (const p of sv.supervisorPoints) expect(fields).toContain(p.title);
    // The four things the sheet is for: what to practise, a segment, a role-play skill, how feedback is given.
    expect(sv.fields).toHaveLength(5);
    expect(screen.getByText(sv.boundary)).toBeInTheDocument();
  });

  test('the recording segment says it needs permission and consent', () => {
    expect(sv.fields[1].note).toMatch(/permission/i);
    expect(sv.fields[1].note).toMatch(/consent/i);
  });

  test('print opens the print dialog; the button and the links are not printed; nothing is stored', async () => {
    const user = userEvent.setup();
    mount('/practice/supervision', true);
    await screen.findByRole('heading', { level: 1, name: sv.heading });
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: sv.print }));
    expect(print).toHaveBeenCalled();
    for (const b of within(screen.getByRole('main')).getAllByRole('button')) expect(b.closest('.no-print')).not.toBeNull();
    expect(screen.getByRole('link', { name: sv.back }).closest('.no-print')).not.toBeNull();
    expect(stored()).not.toMatch(/supervision/i);
  });

  test('the guide links to it', async () => {
    const user = userEvent.setup();
    mount('/practice', true);
    await user.click(await screen.findByRole('link', { name: sv.guideLink }));
    expect(await screen.findByRole('heading', { level: 1, name: sv.heading })).toBeInTheDocument();
  });
});

describe('the guide: the longer path (chapters 1 to 7 and 15 to 17)', () => {
  const g = d.guide;
  test('a section after the six ideas, each point with a try-this and an honest evidence label', async () => {
    mount('/practice', true);
    const section = await screen.findByRole('region', { name: g.pathHeading });
    const points = within(section).getAllByRole('heading', { level: 3 });
    expect(points.map((h) => h.textContent)).toEqual(g.path.map((p) => p.title));
    for (const p of g.path) {
      expect(within(section).getByText(p.tryIt)).toBeInTheDocument();
      expect(within(section).getByText(p.evidence)).toBeInTheDocument();
      expect(p.evidence).toMatch(/^Evidence: (early|indirect|stronger)\b/);
    }
    // The six ideas keep their own h2 each; the path adds one h2.
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(g.ideas.length + 1);
  });
  test('the Chinese labels use the same three words as the six ideas', () => {
    for (const p of zhHant.deliberate.guide.path) expect(p.evidence).toMatch(/^證據：(初步|間接|較強)/);
    expect(zhHant.deliberate.innerGame.evidence).toMatch(/^證據：(初步|間接|較強)/);
  });
});

describe('printing', () => {
  const css = readFileSync(join(__dirname, '..', 'styles.css'), 'utf8');
  const printBlocks = [...css.matchAll(/@media print\s*{([\s\S]*?)\n}/g)].map((m) => m[1]).join('\n');
  test('the print style hides .no-print and shows the boxes to write in', () => {
    expect(printBlocks).toMatch(/\.no-print[^{]*{\s*display:\s*none/);
    expect(printBlocks).toMatch(/\.sv-box[^{]*{[^}]*border-color:\s*#000/);
  });
});

test('both languages have the same shape for the new parts', () => {
  const z = zhHant.deliberate;
  expect(z.worksheets.groups.map((g) => g.sheets.map((s) => s.steps.length))).toEqual(d.worksheets.groups.map((g) => g.sheets.map((s) => s.steps.length)));
  expect(z.guide.path).toHaveLength(d.guide.path.length);
  expect(z.innerGame.step.options.map((o) => o.to)).toEqual(d.innerGame.step.options.map((o) => o.to));
  expect(z.supervision.fields).toHaveLength(d.supervision.fields.length);
  expect(z.supervision.supervisorPoints).toHaveLength(d.supervision.supervisorPoints.length);
});
