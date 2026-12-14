import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { en } from '../../i18n/en';
import type { ReportsApi, ReportSubmitter, Schedule } from '../../reports/ReportsContext';
import { CLEAN, renderReports } from './reportsTestUtils';

// All names and text here are fictional.
const s = en.reports;
const sub = en.submissions;
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

type User = ReturnType<typeof userEvent.setup>;
const body = () => screen.getByLabelText(s.write.bodyLabel) as HTMLTextAreaElement;

async function open(user: User, api: Partial<ReportsApi> = {}) {
  renderReports('/reports/new', { enabled: true, api });
  await user.click(await screen.findByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: s.guidance.next }));
  await screen.findByLabelText(s.write.bodyLabel);
}
async function fill(user: User, text = CLEAN) {
  await user.type(screen.getByLabelText(s.write.titleLabel, { exact: false }), 'Week 5');
  fireEvent.change(body(), { target: { value: text } });
  await waitFor(() => expect(screen.queryByText(s.write.checking)).toBeNull(), { timeout: 2000 });
}
const schedule: Schedule = { start: '2026-09-07', current: '2026-10-05', termEnd: null };

describe('biweekly submission fields', () => {
  test('the type is required, with nothing chosen at first', async () => {
    const user = userEvent.setup();
    await open(user);
    await fill(user);
    for (const k of ['reflection', 'case_note', 'case_report'] as const) expect(screen.getByRole('radio', { name: sub.kinds[k] })).not.toBeChecked();
    expect(screen.getByRole('button', { name: s.write.next })).toBeDisabled();
    expect(screen.getByText(sub.kindMissing)).toBeVisible();
    await user.click(screen.getByRole('radio', { name: sub.kinds.reflection }));
    expect(screen.getByRole('button', { name: s.write.next })).toBeEnabled();
  });

  test('without a schedule there is no period choice, and the type is sent', async () => {
    const user = userEvent.setup();
    const submit = vi.fn<ReportSubmitter>(async () => ({ ok: true, id: 'r1' }));
    await open(user, { submit });
    expect(screen.getByText(sub.noSchedule)).toBeVisible();
    expect(screen.queryByLabelText(sub.periodLabel)).toBeNull();
    await user.click(screen.getByRole('radio', { name: sub.kinds.case_note }));
    await fill(user);
    await user.click(screen.getByRole('button', { name: s.write.next }));
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: s.confirm.submit }));
    expect(submit).toHaveBeenCalledWith({ title: 'Week 5', body: CLEAN, kind: 'case_note' });
  });

  test('with a schedule the current period is chosen; an earlier one is marked late and the done step says so', async () => {
    const user = userEvent.setup();
    const submit = vi.fn<ReportSubmitter>(async () => ({ ok: true, id: 'r1', late: true }));
    await open(user, { submit, mySchedule: async () => schedule });
    const select = (await screen.findByLabelText(sub.periodLabel)) as HTMLSelectElement;
    expect(select.value).toBe('2026-10-05');
    expect([...select.options].map((o) => o.value)).toEqual(['2026-10-05', '2026-09-21', '2026-09-07']);
    expect(screen.queryByText(sub.lateNote)).toBeNull();
    await user.selectOptions(select, '2026-09-21');
    expect(screen.getByText(sub.lateNote)).toBeVisible();
    await user.click(screen.getByRole('radio', { name: sub.kinds.reflection }));
    await fill(user);
    await user.click(screen.getByRole('button', { name: s.write.next }));
    expect(await screen.findByText(sub.periodOption('2026-09-21', '2026-10-04'), { exact: false })).toBeVisible();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: s.confirm.submit }));
    expect(submit).toHaveBeenCalledWith({ title: 'Week 5', body: CLEAN, kind: 'reflection', period: '2026-09-21' });
    expect(await screen.findByText(sub.doneLate)).toBeVisible();
  });

  test('mask everywhere replaces every place a name appears, from the selected text', async () => {
    const user = userEvent.setup();
    await open(user);
    const text = `${CLEAN} Mr Lam said Mr Lam was tired.`;
    fireEvent.change(body(), { target: { value: text } });
    const start = text.indexOf('Mr Lam');
    body().setSelectionRange(start, start + 'Mr Lam'.length);
    await user.click(screen.getByRole('button', { name: sub.mask.useSelection }));
    expect(screen.getByLabelText(sub.mask.find)).toHaveValue('Mr Lam');
    await user.click(screen.getByRole('button', { name: sub.mask.button }));
    expect(body().value).toBe(`${CLEAN} [masked] said [masked] was tired.`);
    expect(screen.getByText(sub.mask.done(2))).toBeVisible();
  });

  test('mask everywhere uses the replacement given, and says when nothing was found', async () => {
    const user = userEvent.setup();
    await open(user);
    fireEvent.change(body(), { target: { value: `${CLEAN} Ms Wong came.` } });
    await user.type(screen.getByLabelText(sub.mask.find), 'Ms Wong');
    await user.type(screen.getByLabelText(sub.mask.with), 'the client');
    await user.click(screen.getByRole('button', { name: sub.mask.button }));
    expect(body().value).toBe(`${CLEAN} the client came.`);
    await user.click(screen.getByRole('button', { name: sub.mask.button }));
    expect(screen.getByText(sub.mask.done(0))).toBeVisible();
  });

  test('importing a text file adds its text to the box; other types are refused', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await open(user);
    fireEvent.change(body(), { target: { value: 'Already here.' } });
    const input = screen.getByLabelText(sub.importLabel) as HTMLInputElement;
    await user.upload(input, new File(['Imported line.'], 'notes.txt', { type: 'text/plain' }));
    expect(await screen.findByText(sub.imported)).toBeVisible();
    expect(body().value).toBe('Already here.\n\nImported line.');
    await user.upload(input, new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText(sub.importErrors.type)).toBeVisible();
    expect(body().value).toBe('Already here.\n\nImported line.');
  });
});
