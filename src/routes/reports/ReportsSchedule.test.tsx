import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { en } from '../../i18n/en';
import type { ReportRow } from '../../reports/ReportsContext';
import { renderReports } from './reportsTestUtils';

// All titles are fictional. A far-future period stays open whatever today is; 2026-09-07 is past.
const s = en.reports;
const sub = en.submissions;
beforeEach(() => { localStorage.clear(); });

const OPEN = '2099-01-05';
const rows: ReportRow[] = [
  { id: 'a', title: 'Reflection one', createdAt: '2099-01-06T10:00:00Z', kind: 'reflection', periodStart: OPEN, late: false },
  { id: 'b', title: 'Old case note', createdAt: '2026-09-25T10:00:00Z', kind: 'case_note', periodStart: '2026-09-07', late: true },
  { id: 'c', title: 'Older report', createdAt: '2026-08-01T10:00:00Z' },
];

describe('student list with a two-week schedule', () => {
  test('shows this period with what is submitted and what is missing, and the due time', async () => {
    renderReports('/reports', { enabled: true, api: { list: async () => rows, mySchedule: async () => ({ start: '2026-09-07', current: OPEN, termEnd: null }) } });
    const panel = (await screen.findByRole('heading', { name: sub.schedule.heading })).closest('section')!;
    expect(within(panel).getByText(`${sub.kinds.reflection}: ${sub.schedule.submitted}`)).toBeVisible();
    expect(within(panel).getByText(`${sub.kinds.case_note}: ${sub.schedule.missing}`)).toBeVisible();
    expect(within(panel).getByText(`${sub.kinds.case_report}: ${sub.schedule.missing}`)).toBeVisible();
    expect(within(panel).getByText(sub.schedule.due('2099-01-18'), { exact: false })).toBeVisible();
  });

  test('groups by period, newest first, marks late ones, and only lets a student withdraw before the due day', async () => {
    renderReports('/reports', { enabled: true, api: { list: async () => rows, mySchedule: async () => ({ start: '2026-09-07', current: OPEN, termEnd: null }) } });
    await screen.findByText('Reflection one');
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([sub.schedule.heading, sub.schedule.range(OPEN, '2099-01-18'), sub.schedule.range('2026-09-07', '2026-09-20'), sub.schedule.noPeriod]);
    const open = screen.getByText('Reflection one').closest('li')!;
    expect(within(open).getByRole('button', { name: s.list.delete })).toBeVisible();
    const past = screen.getByText('Old case note').closest('li')!;
    expect(within(past).queryByRole('button', { name: s.list.delete })).toBeNull();
    expect(within(past).getByText(sub.pastDue)).toBeVisible();
    expect(within(past).getByText(sub.lateTag, { exact: false })).toBeVisible();
    // A report with no period can still be deleted, as before.
    expect(within(screen.getByText('Older report').closest('li')!).getByRole('button', { name: s.list.delete })).toBeVisible();
  });

  test('without a schedule there is no period panel', async () => {
    renderReports('/reports', { enabled: true, api: { list: async () => [rows[2]!] } });
    await screen.findByText('Older report');
    expect(screen.queryByRole('heading', { name: sub.schedule.heading })).toBeNull();
  });
});
