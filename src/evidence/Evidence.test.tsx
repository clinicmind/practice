import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { COMPARE_KEY } from '../extras/compareCheck';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { STORAGE_KEY, createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, renderCloud, serve } from '../test/appHarness';
import { createFakeDb, type FakeDb } from '../test/fakeDb';
import { createFakeBackend, type FakeBackend } from '../test/fakeSupabase';
import { addAttempt, SUP, seedCohort } from '../test/seedCohort';

// Everything below is made up.
const e = en.evidence;
const x = e.student;
let built = '';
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

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const LONG = 'A response that is long enough to count.';
type Seed = { itemId: string; ticks: number; ago: number };
function seed(attempts: Seed[]) {
  storage.setItem(STORAGE_KEY, JSON.stringify({
    version: 1,
    attempts: attempts.map((a, i) => ({
      id: `att-${i}`, itemId: a.itemId, response: `${LONG} (${a.itemId})`, createdAt: ago(a.ago),
      criteriaMet: [0, 1, 2].map((k) => k < a.ticks),
    })),
    decisions: [], reflections: [],
  }));
}
function mount(url: string, extras = true) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} extrasEnabled={extras} />
    </MemoryRouter>,
  );
}
const EASY = Array.from({ length: 10 }, (_, i) => `intake-e${String(i + 1).padStart(2, '0')}`);
const section = async (name: string) => within(await screen.findByRole('region', { name }));

describe('my progress (local mode)', () => {
  test('with plenty of data it shows each measure, with sample sizes', async () => {
    seed(EASY.flatMap((id) => [{ itemId: id, ticks: 1, ago: 20 }, { itemId: id, ticks: 3, ago: 19 }]));
    localStorage.setItem(COMPARE_KEY, JSON.stringify({ 'foundations/intake': { correct: 3, total: 5, at: ago(1) } }));
    mount('/progress');
    await screen.findByRole('heading', { level: 1, name: x.heading });

    const ret = await section(x.retention.heading);
    expect(ret.getByText(x.retention.row('1.0', '3.0', 10))).toBeInTheDocument();
    expect(ret.getByRole('img', { name: x.retention.chart(e.windows.d1, '1.0', '3.0') })).toBeInTheDocument();
    expect(ret.getAllByText(x.starter.soFar(0))).toHaveLength(2); // 4 days and 2 weeks have no data

    const cal = await section(x.calibration.heading);
    expect(cal.getByText(x.calibration.summary('40%', 5))).toBeInTheDocument();

    const dis = await section(x.discrimination.heading);
    expect(dis.getByText(x.discrimination.total(3, 5))).toBeInTheDocument();
    expect(dis.queryByRole('img')).not.toBeInTheDocument(); // one week only: no trend line

    const cur = await section(x.curves.heading);
    expect(cur.getByText(x.curves.group('restatement', 'Easy'))).toBeInTheDocument();
    expect(cur.getAllByText(x.curves.enough(5)).length).toBeGreaterThan(0);
  });

  test('with little data it says so and draws no trend', async () => {
    seed([{ itemId: 'intake-e01', ticks: 1, ago: 3 }, { itemId: 'intake-e01', ticks: 3, ago: 2 }]);
    localStorage.setItem(COMPARE_KEY, JSON.stringify({ 'foundations/intake': { correct: 2, total: 3, at: ago(1) } }));
    mount('/progress');
    const ret = await section(x.retention.heading);
    expect(ret.getByText(x.starter.soFar(1))).toBeInTheDocument();
    expect(ret.getByText(x.starter.retention(1))).toBeInTheDocument(); // says what to do, once
    expect(ret.queryByRole('img')).not.toBeInTheDocument();
    const dis = await section(x.discrimination.heading);
    expect(dis.getByText(x.starter.discrimination(3))).toBeInTheDocument();
    expect(dis.queryByRole('img')).not.toBeInTheDocument();
    const cur = await section(x.curves.heading);
    expect(cur.getAllByText(x.curves.thin(1)).length).toBeGreaterThan(0);
  });

  test('a brand new student sees a plain message, not an error', async () => {
    mount('/progress');
    expect(await screen.findByText(x.noAttempts)).toBeInTheDocument();
  });

  test('is reachable from the home page, and does not exist when the extras are off', async () => {
    mount('/');
    expect(await screen.findByRole('link', { name: e.nav })).toHaveAttribute('href', '/progress');
  });
  test('extras off: no link and no page', async () => {
    mount('/', false);
    await screen.findByRole('heading', { name: 'Foundations (fixture)' });
    expect(screen.queryByRole('link', { name: e.nav })).not.toBeInTheDocument();
  });
  test('extras off: /progress is not found', async () => {
    mount('/progress', false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });

  test('works in Traditional Chinese', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-TW']);
    mount('/progress');
    expect(await screen.findByRole('heading', { level: 1, name: zhHant.evidence.student.heading })).toBeInTheDocument();
  });
});

describe('class evidence (supervisor)', () => {
  const sx = e.supervisor;
  let db: FakeDb;
  let fake: FakeBackend;
  beforeEach(() => {
    db = createFakeDb();
    fake = createFakeBackend({ userId: SUP, db });
    seedCohort(db);
  });
  function addStudent(id: string, name: string) {
    db.tables.profiles!.push({ id, role: 'student', display_name: name, cohort_id: 'c1', created_at: ago(60) });
  }
  function practise(ids: string[]) {
    ids.forEach((id) => {
      addAttempt(db, { user: id, item: 'intake-e01', response: `${id} wrote a careful reply here.`, met: [true, false, false], at: ago(10) });
      addAttempt(db, { user: id, item: 'intake-e01', response: `${id} wrote a careful reply here, again.`, met: [true, true, true], at: ago(9) });
    });
  }

  test('with 5 students it shows medians and spread, with no names', async () => {
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5'];
    ids.forEach((id) => addStudent(id, `Pupil ${id}`));
    practise(ids);
    renderCloud('/supervisor', fake, { extrasEnabled: true });
    const panel = within(await screen.findByRole('region', { name: sx.heading }));
    expect(await panel.findByText(sx.retention.summary('+2.0', '+2.0', '+2.0'))).toBeInTheDocument();
    expect(panel.getByText(sx.retention.split(0, 0, 5))).toBeInTheDocument();
    // the five above, plus the seeded student who has older answers
    expect(panel.getByText(sx.participants(6))).toBeInTheDocument();
    expect(panel.queryByText(/Pupil/)).not.toBeInTheDocument();
    expect(panel.getByText(sx.discriminationNote)).toBeInTheDocument();
  });

  test('with fewer than 5 students it says there is not enough data and shows no figures', async () => {
    ['p1', 'p2'].forEach((id) => addStudent(id, `Pupil ${id}`));
    practise(['p1', 'p2']);
    renderCloud('/supervisor', fake, { extrasEnabled: true });
    const panel = within(await screen.findByRole('region', { name: sx.heading }));
    expect(await panel.findByText(sx.tooFew(3))).toBeInTheDocument(); // two new students plus the seeded one
    expect(panel.getAllByText(e.notEnough(2)).length).toBeGreaterThan(0);
    expect(panel.queryByRole('img')).not.toBeInTheDocument();
    expect(panel.getByText(sx.curves.none)).toBeInTheDocument();
  });

  test('the CSV holds summary numbers only', async () => {
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5'];
    ids.forEach((id) => addStudent(id, `Pupil ${id}`));
    practise(ids);
    let blob: Blob | undefined;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return 'blob:test'; }, revokeObjectURL: () => {} }));
    renderCloud('/supervisor', fake, { extrasEnabled: true });
    const panel = within(await screen.findByRole('region', { name: sx.heading }));
    (await panel.findByRole('button', { name: sx.exportButton })).click();
    await waitFor(() => expect(blob).toBeDefined());
    const text = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob!); });
    expect(text.split('\n')[0]).toBe('metric,group,point,students,samples,enough,q1,median,q3,rate');
    expect(text).toContain('retention_change,d1,,5,5,yes,2,2,2,');
    expect(text).not.toMatch(/Pupil|p\d|intake|careful reply/);
  });

  test('extras off: no panel', async () => {
    addStudent('p1', 'Pupil p1');
    renderCloud('/supervisor', fake);
    await screen.findByRole('heading', { name: en.supervisor.heading });
    expect(screen.queryByRole('region', { name: sx.heading })).not.toBeInTheDocument();
  });
});
