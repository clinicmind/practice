import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { en } from '../../i18n/en';
import { buildFixture, renderCloud, serve } from '../../test/appHarness';
import { createFakeDb } from '../../test/fakeDb';
import { createFakeReviewApi, reviewRow } from '../../test/fakeReviewApi';
import { createFakeBackend, type FakeBackend } from '../../test/fakeSupabase';
import { SUP, seedCohort } from '../../test/seedCohort';

// All names and text are fictional.
const t = en.reportsReview;
const sub = en.submissions;
let built = '';
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let fake: FakeBackend;
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  serve(built);
  const db = createFakeDb();
  seedCohort(db);
  fake = createFakeBackend({ userId: SUP, db });
});
afterEach(() => vi.unstubAllGlobals());

const rows = [
  reviewRow({ id: 'r1', title: 'Reflection A', kind: 'reflection', periodStart: '2026-10-05', late: false }),
  reviewRow({ id: 'r2', title: 'Case note B', kind: 'case_note', periodStart: '2026-09-21', late: true }),
  reviewRow({ id: 'r3', title: 'Old report C' }),
];
const titles = async () => within(await screen.findByRole('table', { name: t.heading })).getAllByRole('link').map((a) => a.textContent);

describe('submissions for the supervisor', () => {
  test('the table shows type and period, and marks late ones', async () => {
    renderCloud('/supervisor/reports', fake, { reportsEnabled: true, reportsApi: createFakeReviewApi({ rows }).api });
    const table = await screen.findByRole('table', { name: t.heading });
    const late = within(table).getByText('Case note B').closest('tr')!;
    expect(within(late).getByText(sub.kinds.case_note)).toBeVisible();
    expect(within(late).getByText(sub.periodOption('2026-09-21', '2026-10-04'), { exact: false })).toBeVisible();
    expect(within(late).getByText(sub.lateTag)).toBeVisible();
    expect(within(within(table).getByText('Reflection A').closest('tr')!).queryByText(sub.lateTag)).toBeNull();
  });

  test('filters by type, by period and to late ones only', async () => {
    const user = userEvent.setup();
    renderCloud('/supervisor/reports', fake, { reportsEnabled: true, reportsApi: createFakeReviewApi({ rows }).api });
    expect(await titles()).toEqual(['Reflection A', 'Case note B', 'Old report C']);
    await user.selectOptions(screen.getByLabelText(sub.review.filterKind), 'reflection');
    expect(await titles()).toEqual(['Reflection A']);
    await user.selectOptions(screen.getByLabelText(sub.review.filterKind), '');
    await user.selectOptions(screen.getByLabelText(sub.review.filterPeriod), '2026-09-21');
    expect(await titles()).toEqual(['Case note B']);
    await user.selectOptions(screen.getByLabelText(sub.review.filterPeriod), '');
    await user.click(screen.getByRole('checkbox', { name: sub.review.filterLate }));
    expect(await titles()).toEqual(['Case note B']);
    await user.selectOptions(screen.getByLabelText(sub.review.filterKind), 'case_report');
    expect(await screen.findByText(sub.review.noneMatch)).toBeVisible();
  });

  test('the supervisor sets a cohort start date; a failure says so', async () => {
    const user = userEvent.setup();
    const f = createFakeReviewApi({ rows, cohorts: [{ id: 'c1', name: 'Group A', start: null }] });
    renderCloud('/supervisor/reports', fake, { reportsEnabled: true, reportsApi: f.api });
    const panel = within(await screen.findByRole('region', { name: sub.review.scheduleHeading }));
    expect(panel.getByText(sub.review.notSet)).toBeVisible();
    const input = panel.getByLabelText(sub.review.startLabel('Group A')) as HTMLInputElement;
    await user.type(input, '2026-09-07');
    await user.click(panel.getByRole('button', { name: sub.review.save }));
    await waitFor(() => expect(f.api.setSubmissionStart).toHaveBeenCalledWith('c1', '2026-09-07'));
    expect(await panel.findByText(sub.review.saved)).toBeVisible();
    expect(f.cohorts[0]!.start).toBe('2026-09-07');
    f.state.scheduleFails = true;
    await user.clear(input);
    await user.click(panel.getByRole('button', { name: sub.review.save }));
    expect(await panel.findByRole('alert')).toHaveTextContent(sub.review.saveError);
  });

  test('no schedule panel when there are no cohorts', async () => {
    renderCloud('/supervisor/reports', fake, { reportsEnabled: true, reportsApi: createFakeReviewApi({ rows }).api });
    await screen.findByRole('table', { name: t.heading });
    expect(screen.queryByRole('region', { name: sub.review.scheduleHeading })).toBeNull();
  });

  test('with Supabase Storage the status panel talks about storage, not Google Drive', async () => {
    const ok = createFakeReviewApi({ rows, store: 'supabase' });
    const view = renderCloud('/supervisor/reports', fake, { reportsEnabled: true, reportsApi: ok.api });
    const region = within(await screen.findByRole('region', { name: sub.storage.heading }));
    expect(await region.findByText(sub.storage.ok)).toBeVisible();
    expect(screen.queryByRole('region', { name: t.drive.heading })).toBeNull();
    expect(screen.getByText(sub.storage.purgeIntro)).toBeVisible();
    view.unmount();
    renderCloud('/supervisor/reports', fake, { reportsEnabled: true, reportsApi: createFakeReviewApi({ rows, store: 'supabase', drive: 'unavailable' }).api });
    const down = within(await screen.findByRole('region', { name: sub.storage.heading }));
    expect(await down.findByRole('alert')).toHaveTextContent(sub.storage.unavailable);
  });
});
