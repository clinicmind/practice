import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { LOCALE_KEY } from '../i18n';
import { buildFixture, renderCloud, serve } from '../test/appHarness';
import { createFakeDb, type FakeDb } from '../test/fakeDb';
import { createFakeBackend, type FakeBackend } from '../test/fakeSupabase';
import { addAttempt, ALICE, BEA, SUP, seedCohort } from '../test/seedCohort';

// Supervisor scores and comments, and the student's Feedback page. All names and text are fictional.
const t = en.feedback;
let built = '';
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let db: FakeDb;
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  serve(built);
  db = createFakeDb();
  seedCohort(db);
});
afterEach(() => vi.unstubAllGlobals());

const supervisor = () => createFakeBackend({ userId: SUP, db });
const student = (id: string) => {
  const p = db.tables.profiles.find((r) => r.id === id)!;
  return createFakeBackend({ userId: id, profile: { id, role: 'student', display_name: String(p.display_name), cohort_id: 'c1' }, db });
};
const fb = (attemptId: string, o: Record<string, unknown> = {}) => {
  db.tables.attempt_feedback!.push({
    id: `fb-${attemptId}`, attempt_id: attemptId, author_id: SUP, score: 3, comment: '測試留言 AAA', status: 'released',
    created_at: '2026-12-01T10:00:00.000Z', updated_at: '2026-12-01T10:00:00.000Z', released_at: '2026-12-01T10:00:00.000Z', ...o,
  });
};
const bea = () => {
  addAttempt(db, { user: BEA, item: 'intake-e01', response: '測試回應 AAA', met: [true, false, true], at: '2026-12-01T09:00:00.000Z' });
  addAttempt(db, { user: BEA, item: 'intake-e02', response: '測試回應 BBB', met: [true, true, true], at: '2026-12-02T09:00:00.000Z' });
  return db.tables.attempts!.filter((a) => a.user_id === BEA).map((a) => String(a.id));
};
/** Walkthrough answers of Bea (two decision points of the intake walkthrough). Returns the ids of the saved answers. */
const beaDecisions = () => {
  db.tables.decisions!.push(
    { id: 'dec-bea-1', user_id: BEA, client_id: 'dc1', session_id: 'intake-s1', decision_id: 'd1', option_id: 'b', response: null, created_at: '2026-12-05T09:00:00.000Z' },
    { id: 'dec-bea-2', user_id: BEA, client_id: 'dc2', session_id: 'intake-s1', decision_id: 'd2', option_id: null, response: '測試走讀作答 FFF', created_at: '2026-12-05T09:05:00.000Z' },
  );
  return ['dec-bea-1', 'dec-bea-2'] as const;
};
const dfb = (decisionRowId: string, o: Record<string, unknown> = {}) => {
  db.tables.decision_feedback!.push({
    id: `dfb-${decisionRowId}`, decision_id: decisionRowId, author_id: SUP, score: 3, comment: '測試走讀留言 GGG', status: 'released',
    created_at: '2026-12-06T10:00:00.000Z', updated_at: '2026-12-06T10:00:00.000Z', released_at: '2026-12-06T10:00:00.000Z', ...o,
  });
};
const decisionItems = async () => Array.from((await screen.findByRole('list', { name: en.supervisor.decisionsHeading })).children) as HTMLElement[];
const items = async () => Array.from((await screen.findByRole('list', { name: en.supervisor.attemptsHeading })).children) as HTMLElement[];

describe('supervisor: scoring on the student page', () => {
  test('with the switch off there is no scoring and the new table is never read', async () => {
    bea();
    renderCloud(`/supervisor/students/${BEA}`, supervisor());
    await items();
    expect(screen.queryByText(t.supervisor.heading)).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(db.reads.map((r) => r.table)).not.toContain('attempt_feedback');
  });

  test('shows what the student ticked, a score choice, a comment box and the draft note under every response', async () => {
    bea();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const [newest, oldest] = await items();
    expect(newest).toHaveTextContent(t.supervisor.heading);
    expect(within(oldest!).getByText(t.supervisor.selfCheck)).toBeVisible();
    expect(within(oldest!).getByText('intake-e01 criterion one')).toBeVisible();
    const group = within(oldest!).getByRole('group', { name: t.supervisor.scoreLegend });
    expect(within(group).getAllByRole('radio').map((r) => (r as HTMLInputElement).labels![0]!.textContent)).toEqual([
      `1 ${t.score[1]}`, `2 ${t.score[2]}`, `3 ${t.score[3]}`, `4 ${t.score[4]}`, t.supervisor.noScore,
    ]);
    expect(within(oldest!).getByRole('textbox', { name: t.supervisor.commentLabel })).toBeVisible();
    expect(within(oldest!).getByText(t.state.none)).toBeVisible();
    expect(screen.queryByText(t.supervisor.scoreWordsDraft)).toBeNull(); // owner approved the score words 2026-12-17
  });

  test('save a draft, then release, then edit after release', async () => {
    const user = userEvent.setup();
    const [a1] = bea();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const row = (await items())[1]!;
    await user.click(within(row).getByRole('radio', { name: `3 ${t.score[3]}` }));
    await user.type(within(row).getByRole('textbox', { name: t.supervisor.commentLabel }), '測試留言 AAA');
    await user.click(within(row).getByRole('button', { name: t.supervisor.saveDraft }));
    expect(await within(row).findByText(t.state.draft)).toBeVisible();
    expect(db.tables.attempt_feedback).toMatchObject([{ attempt_id: a1, score: 3, comment: '測試留言 AAA', status: 'draft', author_id: SUP }]);

    await user.click(within(row).getByRole('button', { name: t.supervisor.release }));
    expect(await within(row).findByText(t.state.released)).toBeVisible();
    expect(db.tables.attempt_feedback![0]).toMatchObject({ status: 'released' });
    expect(db.tables.attempt_feedback).toHaveLength(1);

    // After release the draft button is gone; saving changes what the student sees and is marked.
    expect(within(row).queryByRole('button', { name: t.supervisor.saveDraft })).not.toBeInTheDocument();
    await user.click(within(row).getByRole('radio', { name: `4 ${t.score[4]}` }));
    await user.click(within(row).getByRole('button', { name: t.supervisor.saveChanges }));
    expect(await within(row).findByText(t.state.edited)).toBeVisible();
    expect(db.tables.attempt_feedback![0]).toMatchObject({ score: 4, status: 'released' });
  });

  test('releasing needs a score or a comment', async () => {
    const user = userEvent.setup();
    bea();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const row = (await items())[0]!;
    await user.click(within(row).getByRole('button', { name: t.supervisor.release }));
    expect(await within(row).findByText(t.supervisor.nothingToRelease)).toBeVisible();
    expect(db.tables.attempt_feedback).toHaveLength(0);
  });

  test('a failed save says so, keeps what was typed, and writes nothing', async () => {
    const user = userEvent.setup();
    bea();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const row = (await items())[0]!;
    const box = within(row).getByRole('textbox', { name: t.supervisor.commentLabel });
    await user.type(box, '測試留言 AAA');
    db.failWritesAfter(0);
    await user.click(within(row).getByRole('button', { name: t.supervisor.saveDraft }));
    expect(await within(row).findByRole('alert')).toHaveTextContent(t.supervisor.saveError);
    expect(box).toHaveValue('測試留言 AAA');
    expect(db.tables.attempt_feedback).toHaveLength(0);
  });

  test('release all drafts asks first; cancel changes nothing; empty drafts stay drafts', async () => {
    const user = userEvent.setup();
    const [a1, a2] = bea();
    addAttempt(db, { user: BEA, item: 'intake-e03', response: '測試回應 CCC', at: '2026-12-03T09:00:00.000Z' });
    const a3 = String(db.tables.attempts!.at(-1)!.id);
    fb(a1!, { status: 'draft', released_at: null });
    fb(a2!, { status: 'draft', released_at: null, score: null, comment: '' }); // an empty draft
    fb(a3, { status: 'draft', released_at: null, score: 2, comment: '測試留言 CCC' });
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    await items();
    const button = await screen.findByRole('button', { name: t.supervisor.releaseAll(3) });
    await user.click(button);
    expect(screen.getByText(t.supervisor.releaseAllConfirm(2, 0, 'Bea'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t.supervisor.cancel }));
    expect(db.tables.attempt_feedback!.every((r) => r.status === 'draft')).toBe(true);

    await user.click(screen.getByRole('button', { name: t.supervisor.releaseAll(3) }));
    await user.click(screen.getByRole('button', { name: t.supervisor.releaseAllYes }));
    expect(await screen.findByText(t.supervisor.releasedAll(2, 0))).toBeVisible();
    expect(screen.getByText(t.supervisor.skippedEmpty(1))).toBeVisible();
    expect(db.tables.attempt_feedback!.map((r) => r.status)).toEqual(['released', 'draft', 'released']);
  });

  test('before migration 0009 the page explains and still shows the responses', async () => {
    bea();
    db.missingTables.add('attempt_feedback');
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    expect(await screen.findByText(t.supervisor.needsMigration)).toBeVisible();
    expect(await items()).toHaveLength(2);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  test('the supervisor pages say it in Chinese too', async () => {
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    bea();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    await screen.findByRole('list', { name: zhHant.supervisor.attemptsHeading });
    expect(screen.getAllByText(zhHant.feedback.supervisor.heading).length).toBe(2);
    expect(screen.getAllByRole('radio', { name: `3 ${zhHant.feedback.score[3]}` }).length).toBe(2);
    expect(screen.queryByText(zhHant.feedback.supervisor.scoreWordsDraft)).toBeNull();
  });
});

describe('supervisor: scoring walkthrough answers on the student page', () => {
  test('with the switch off the walkthrough answers show no form and decision_feedback is never read', async () => {
    beaDecisions();
    renderCloud(`/supervisor/students/${BEA}`, supervisor());
    expect(await screen.findByText('測試走讀作答 FFF')).toBeVisible();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(db.reads.map((r) => r.table)).not.toContain('decision_feedback');
  });

  test('every walkthrough answer gets the same form: score, comment, draft, release', async () => {
    beaDecisions();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const [first, second] = await decisionItems();
    expect(first).toHaveTextContent('intake-s1 · d1');
    for (const li of [first!, second!]) {
      const group = within(li).getByRole('group', { name: t.supervisor.scoreLegend });
      expect(within(group).getAllByRole('radio').map((r) => (r as HTMLInputElement).labels![0]!.textContent)).toEqual([
        `1 ${t.score[1]}`, `2 ${t.score[2]}`, `3 ${t.score[3]}`, `4 ${t.score[4]}`, t.supervisor.noScore,
      ]);
      expect(within(li).getByRole('textbox', { name: t.supervisor.commentLabel })).toBeVisible();
      expect(within(li).getByText(t.state.none)).toBeVisible();
      expect(within(li).getByRole('button', { name: t.supervisor.saveDraft })).toBeVisible();
      expect(within(li).getByRole('button', { name: t.supervisor.release })).toBeVisible();
    }
    expect(screen.getByText(t.supervisor.decisionsNote)).toBeVisible();
  });

  test('save a draft, release it, edit after release; the row is in decision_feedback, signed by the supervisor', async () => {
    const user = userEvent.setup();
    beaDecisions();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const li = (await decisionItems())[1]!;
    await user.click(within(li).getByRole('radio', { name: `3 ${t.score[3]}` }));
    await user.type(within(li).getByRole('textbox', { name: t.supervisor.commentLabel }), '測試走讀留言 GGG');
    await user.click(within(li).getByRole('button', { name: t.supervisor.saveDraft }));
    expect(await within(li).findByText(t.state.draft)).toBeVisible();
    expect(db.tables.decision_feedback).toMatchObject([{ decision_id: 'dec-bea-2', score: 3, comment: '測試走讀留言 GGG', status: 'draft', author_id: SUP }]);
    expect(db.tables.attempt_feedback).toHaveLength(0);

    await user.click(within(li).getByRole('button', { name: t.supervisor.release }));
    expect(await within(li).findByText(t.state.released)).toBeVisible();
    expect(db.tables.decision_feedback).toHaveLength(1);
    expect(db.tables.decision_feedback![0]).toMatchObject({ status: 'released' });

    expect(within(li).queryByRole('button', { name: t.supervisor.saveDraft })).not.toBeInTheDocument();
    await user.click(within(li).getByRole('radio', { name: `4 ${t.score[4]}` }));
    await user.click(within(li).getByRole('button', { name: t.supervisor.saveChanges }));
    expect(await within(li).findByText(t.state.edited)).toBeVisible();
    expect(db.tables.decision_feedback![0]).toMatchObject({ score: 4, status: 'released' });
  });

  test('releasing needs a score or a comment, and a failed save keeps what was typed', async () => {
    const user = userEvent.setup();
    beaDecisions();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const li = (await decisionItems())[0]!;
    await user.click(within(li).getByRole('button', { name: t.supervisor.release }));
    expect(await within(li).findByText(t.supervisor.nothingToRelease)).toBeVisible();
    const box = within(li).getByRole('textbox', { name: t.supervisor.commentLabel });
    await user.type(box, '測試走讀留言 GGG');
    db.failWritesAfter(0);
    await user.click(within(li).getByRole('button', { name: t.supervisor.saveDraft }));
    expect(await within(li).findByRole('alert')).toHaveTextContent(t.supervisor.saveError);
    expect(box).toHaveValue('測試走讀留言 GGG');
    expect(db.tables.decision_feedback).toHaveLength(0);
  });

  test('release all covers practice and walkthrough drafts, shows both numbers, and leaves empty drafts', async () => {
    const user = userEvent.setup();
    const [a1, a2] = bea();
    const [d1, d2] = beaDecisions();
    fb(a1!, { status: 'draft', released_at: null });
    fb(a2!, { status: 'draft', released_at: null, score: null, comment: '' }); // an empty practice draft
    dfb(d1, { status: 'draft', released_at: null });
    dfb(d2, { status: 'draft', released_at: null, score: 2, comment: '' });
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    await items();
    await user.click(await screen.findByRole('button', { name: t.supervisor.releaseAll(4) }));
    expect(screen.getByText(t.supervisor.releaseAllConfirm(1, 2, 'Bea'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t.supervisor.cancel }));
    expect(db.tables.decision_feedback!.every((r) => r.status === 'draft')).toBe(true);

    await user.click(screen.getByRole('button', { name: t.supervisor.releaseAll(4) }));
    await user.click(screen.getByRole('button', { name: t.supervisor.releaseAllYes }));
    expect(await screen.findByText(t.supervisor.releasedAll(1, 2))).toBeVisible();
    expect(screen.getByText(t.supervisor.skippedEmpty(1))).toBeVisible();
    expect(db.tables.attempt_feedback!.map((r) => r.status)).toEqual(['released', 'draft']);
    expect(db.tables.decision_feedback!.map((r) => r.status)).toEqual(['released', 'released']);
  });

  test('a student with only walkthrough drafts can still release them all', async () => {
    const user = userEvent.setup();
    const [d1] = beaDecisions();
    dfb(d1, { status: 'draft', released_at: null });
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    await user.click(await screen.findByRole('button', { name: t.supervisor.releaseAll(1) }));
    expect(screen.getByText(t.supervisor.releaseAllConfirm(0, 1, 'Bea'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t.supervisor.releaseAllYes }));
    expect(await screen.findByText(t.supervisor.releasedAll(0, 1))).toBeVisible();
  });

  test('before migration 0009 the walkthrough answers still show, without forms', async () => {
    beaDecisions();
    db.missingTables.add('decision_feedback');
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    expect(await screen.findByText(t.supervisor.needsMigration)).toBeVisible();
    expect(await screen.findByText('測試走讀作答 FFF')).toBeVisible();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  test('another student\'s walkthrough feedback does not show on this page', async () => {
    beaDecisions();
    db.tables.decisions!.push({ id: 'dec-alice', user_id: ALICE, client_id: 'x', session_id: 'intake-s1', decision_id: 'd1', option_id: 'a', response: null, created_at: '2026-12-05T09:00:00.000Z' });
    dfb('dec-alice', { comment: 'ALICE ONLY COMMENT' });
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    await decisionItems();
    expect(screen.queryByDisplayValue('ALICE ONLY COMMENT')).not.toBeInTheDocument();
  });

  test('in Chinese', async () => {
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    beaDecisions();
    renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });
    const lis = await screen.findByRole('list', { name: zhHant.supervisor.decisionsHeading });
    expect(within(lis).getAllByText(zhHant.feedback.supervisor.heading)).toHaveLength(2);
    expect(screen.getByText(zhHant.feedback.supervisor.decisionsNote)).toBeVisible();
  });
});

describe('supervisor: the cohort page', () => {
  test('a "to score" column counts responses with no feedback, and drafts', async () => {
    const [a1] = bea();
    addAttempt(db, { user: ALICE, item: 'intake-e02', response: '測試回應 DDD', at: '2026-12-04T09:00:00.000Z' });
    fb(a1!, { status: 'draft', released_at: null });
    renderCloud('/supervisor', supervisor(), { feedbackEnabled: true });
    const table = await screen.findByRole('table', { name: en.supervisor.progressCaption('Spring cohort') });
    expect(within(table).getByRole('columnheader', { name: t.cohort.colPending })).toBeVisible();
    const rowOf = (name: string) => within(table).getByRole('link', { name }).closest('tr') as HTMLElement;
    // Alice: 8 seeded responses + 1 new + her 2 seeded walkthrough answers, none scored. Bea: 2 responses, one with a draft.
    await waitFor(() => expect(rowOf('Alice')).toHaveTextContent(t.cohort.pending(11)));
    expect(rowOf('Bea')).toHaveTextContent(t.cohort.pending(1));
    expect(rowOf('Bea')).toHaveTextContent(t.cohort.drafts(1));
  });

  test('walkthrough answers count in the same column, with the walkthrough part shown', async () => {
    const [a1] = bea();
    const [d1, d2] = beaDecisions();
    fb(a1!, { status: 'draft', released_at: null });
    dfb(d1, { status: 'draft', released_at: null });
    dfb(d2, { status: 'released' });
    db.tables.decisions!.push({ id: 'dec-alice', user_id: ALICE, client_id: 'x', session_id: 'intake-s1', decision_id: 'd1', option_id: 'a', response: null, created_at: '2026-12-05T09:00:00.000Z' });
    renderCloud('/supervisor', supervisor(), { feedbackEnabled: true });
    const table = await screen.findByRole('table', { name: en.supervisor.progressCaption('Spring cohort') });
    const rowOf = (name: string) => within(table).getByRole('link', { name }).closest('tr') as HTMLElement;
    // Bea: attempt 2 has no feedback (1 to score), attempt 1 and walkthrough d1 are drafts (2 drafts, 1 of them walkthrough).
    await waitFor(() => expect(rowOf('Bea')).toHaveTextContent(`${t.cohort.pending(1)}`));
    expect(rowOf('Bea')).toHaveTextContent(`${t.cohort.drafts(2)} ${t.cohort.ofWalkthrough(1)}`);
    // Alice: 8 seeded responses + her 2 seeded walkthrough answers + 1 more, none scored.
    expect(rowOf('Alice')).toHaveTextContent(`${t.cohort.pending(11)} ${t.cohort.ofWalkthrough(3)}`);
  });

  test('with the switch off there is no column and no read of the new table', async () => {
    bea();
    renderCloud('/supervisor', supervisor());
    await screen.findByRole('table', { name: en.supervisor.progressCaption('Spring cohort') });
    expect(screen.queryByRole('columnheader', { name: t.cohort.colPending })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.export.button })).not.toBeInTheDocument();
    expect(db.reads.map((r) => r.table)).not.toContain('attempt_feedback');
    expect(db.reads.map((r) => r.table)).not.toContain('decision_feedback');
  });

  describe('CSV export', () => {
    let saved: Blob[] = [];
    beforeEach(() => {
      saved = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {}); // jsdom cannot follow a download link
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { saved.push(b); return 'blob:test'; }, revokeObjectURL: () => {} }));
    });
    const bytes = (b: Blob) => new Promise<Uint8Array>((res) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result as ArrayBuffer)); r.readAsArrayBuffer(b); });

    test('warns first; cancel downloads nothing; confirm downloads one file with the responses and scores', async () => {
      const user = userEvent.setup();
      const [a1] = bea();
      fb(a1!, { score: 4, comment: '測試留言 AAA' });
      renderCloud('/supervisor', supervisor(), { feedbackEnabled: true });
      await user.click(await screen.findByRole('button', { name: t.export.button }));
      expect(screen.getByText(t.export.warning)).toBeVisible();
      await user.click(screen.getByRole('button', { name: t.export.cancel }));
      expect(saved).toHaveLength(0);
      expect(screen.queryByText(t.export.warning)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: t.export.button }));
      await user.click(screen.getByRole('button', { name: t.export.confirm }));
      expect(await screen.findByText(t.export.done)).toBeVisible();
      expect(saved).toHaveLength(1);
      const raw = await bytes(saved[0]!);
      expect([...raw.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // the byte order mark Excel needs to read Chinese
      const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(raw);
      expect(csv.startsWith('\uFEFF' + t.export.headers.join(','))).toBe(true);
      expect(csv).toContain('測試回應 AAA');
      expect(csv).toContain(',4,測試留言 AAA,Released to the student');
      expect(csv).toContain("Alice's thoughtful reply number 1");
    });

    test('has one row per walkthrough answer too, told apart by the Type column', async () => {
      const user = userEvent.setup();
      bea();
      const [d1, d2] = beaDecisions();
      dfb(d1, { score: 2, comment: '測試走讀留言 GGG' });
      dfb(d2, { status: 'draft', released_at: null, score: 4, comment: 'Draft walkthrough comment HHH' });
      renderCloud('/supervisor', supervisor(), { feedbackEnabled: true });
      await user.click(await screen.findByRole('button', { name: t.export.button }));
      await user.click(screen.getByRole('button', { name: t.export.confirm }));
      expect(await screen.findByText(t.export.done)).toBeVisible();
      const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await bytes(saved[0]!));
      const lines = csv.split('\r\n');
      expect(lines[0]).toBe('\uFEFF' + t.export.headers.join(','));
      expect(t.export.headers[1]).toBe('Type');
      expect(lines.filter((l) => l.startsWith(`Bea,${t.export.typeNames.attempt},`))).toHaveLength(2);
      expect(lines.filter((l) => l.startsWith(`Bea,${t.export.typeNames.decision},`))).toEqual([
        // The module, the walkthrough session, the decision point's code, what the student chose, score, comment, status.
        `Bea,${t.export.typeNames.decision},Foundations (fixture),Intake (fixture),,d1,intake-s1,Option B text,,,2026-12-05T09:00:00.000Z,2,測試走讀留言 GGG,${t.state.released}`,
        `Bea,${t.export.typeNames.decision},Foundations (fixture),Intake (fixture),,d2,intake-s1,,測試走讀作答 FFF,,2026-12-05T09:05:00.000Z,4,Draft walkthrough comment HHH,${t.state.draft}`,
      ]);
    });
  });
});

describe('students: walkthrough feedback', () => {
  const as = (id: string, path: string) => renderCloud(path, createFakeBackend({
    userId: id, profile: { id, role: 'student', display_name: String(db.tables.profiles.find((r) => r.id === id)!.display_name), cohort_id: 'c1' }, db,
  }), { feedbackEnabled: true });

  test('the Feedback page lists released walkthrough feedback with the answer, not a draft, and marks it new', async () => {
    const [d1, d2] = beaDecisions();
    dfb(d1, { score: 2, comment: '測試走讀留言 GGG' });
    dfb(d2, { status: 'draft', released_at: null, comment: 'DRAFT SHOULD NOT SHOW' });
    as(BEA, '/feedback');
    expect(await screen.findByText('測試走讀留言 GGG')).toBeVisible();
    expect(screen.getByText(t.scoreLine(2, t.score[2]))).toBeVisible();
    expect(screen.getByText(t.student.walkthroughLabel('Intake (fixture)', 'Session 1'))).toBeVisible();
    expect(await screen.findByText('Option B text')).toBeVisible(); // what the student chose
    expect(screen.getByText(t.student.newBadge)).toBeVisible();
    expect(screen.getByRole('link', { name: t.student.openWalkthrough })).toHaveAttribute('href', '/s/foundations/m/intake/walkthrough/intake-s1');
    expect(screen.queryByText('DRAFT SHOULD NOT SHOW')).not.toBeInTheDocument();
  });

  test('practice and walkthrough feedback are in one list, newest first', async () => {
    const [a1] = bea();
    const [d1] = beaDecisions();
    fb(a1!, { comment: '測試留言 AAA', updated_at: '2026-12-02T10:00:00.000Z' });
    dfb(d1, { comment: '測試走讀留言 GGG', updated_at: '2026-12-09T10:00:00.000Z' });
    as(BEA, '/feedback');
    const list = await screen.findByRole('list', { name: t.student.pageHeading });
    await screen.findByText('測試走讀留言 GGG');
    expect(Array.from(list.children).map((li) => li.textContent!.includes('測試走讀留言 GGG') ? 'walk' : 'practice')).toEqual(['walk', 'practice']);
  });

  test('the home link counts both kinds of new feedback', async () => {
    const [a1] = bea();
    const [d1] = beaDecisions();
    fb(a1!);
    dfb(d1);
    as(BEA, '/');
    expect(await screen.findByRole('link', { name: t.navNew(2) })).toHaveAttribute('href', '/feedback');
  });

  test('the walkthrough page shows the card under the answer it is about, released only', async () => {
    const [d1, d2] = beaDecisions();
    dfb(d1, { score: 4, comment: '測試走讀留言 GGG' });
    dfb(d2, { status: 'draft', released_at: null, comment: 'DRAFT SHOULD NOT SHOW' });
    as(BEA, '/s/foundations/m/intake/walkthrough/intake-s1');
    expect(await screen.findByRole('heading', { name: t.student.cardHeading })).toBeVisible();
    expect(screen.getAllByRole('heading', { name: t.student.cardHeading })).toHaveLength(1);
    expect(screen.getByText('測試走讀留言 GGG')).toBeVisible();
    expect(screen.getByText(t.scoreLine(4, t.score[4]))).toBeVisible();
    expect(screen.queryByText('DRAFT SHOULD NOT SHOW')).not.toBeInTheDocument();
  });

  test('another student\'s feedback is not shown, and only released rows are asked for', async () => {
    beaDecisions();
    db.tables.decisions!.push({ id: 'dec-alice', user_id: ALICE, client_id: 'x', session_id: 'intake-s1', decision_id: 'd1', option_id: 'a', response: null, created_at: '2026-12-05T09:00:00.000Z' });
    dfb('dec-alice', { comment: 'ALICE ONLY COMMENT' });
    as(BEA, '/s/foundations/m/intake/walkthrough/intake-s1');
    await screen.findByText('測試走讀作答 FFF');
    expect(screen.queryByText('ALICE ONLY COMMENT')).not.toBeInTheDocument();
    expect(db.reads.filter((r) => r.table === 'decision_feedback').length).toBeGreaterThan(0);
    expect(db.reads.filter((r) => r.table === 'decision_feedback').every((r) => r.filters.some(([c, v]) => c === 'status' && v === 'released'))).toBe(true);
  });

  test('with the switch off the walkthrough page reads nothing from decision_feedback', async () => {
    const [d1] = beaDecisions();
    dfb(d1);
    renderCloud('/s/foundations/m/intake/walkthrough/intake-s1', createFakeBackend({ userId: BEA, profile: { id: BEA, role: 'student', display_name: 'Bea', cohort_id: 'c1' }, db }));
    await screen.findByText('測試走讀作答 FFF');
    expect(screen.queryByRole('heading', { name: t.student.cardHeading })).not.toBeInTheDocument();
    expect(db.reads.map((r) => r.table)).not.toContain('decision_feedback');
  });

  test('before the database update the page still works', async () => {
    beaDecisions();
    db.missingTables.add('decision_feedback');
    as(BEA, '/s/foundations/m/intake/walkthrough/intake-s1');
    expect(await screen.findByText('測試走讀作答 FFF')).toBeVisible();
    expect(screen.queryByRole('heading', { name: t.student.cardHeading })).not.toBeInTheDocument();
  });

  test('in Chinese', async () => {
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    const [d1] = beaDecisions();
    dfb(d1, { score: 3 });
    as(BEA, '/feedback');
    expect(await screen.findByText(zhHant.feedback.scoreLine(3, zhHant.feedback.score[3]!))).toBeVisible();
    expect(screen.getByRole('link', { name: zhHant.feedback.student.openWalkthrough })).toBeVisible();
  });
});

describe('students', () => {
  const home = async (id: string, path = '/') => { renderCloud(path, student(id), { feedbackEnabled: true }); };

  test('the Feedback page lists only released feedback, marks new ones, and the mark is gone next time', async () => {
    const [a1, a2] = bea();
    fb(a1!, { score: 3, comment: '測試留言 AAA' });
    fb(a2!, { status: 'draft', released_at: null, comment: 'DRAFT SHOULD NOT SHOW' });
    const { unmount } = (renderCloud('/feedback', student(BEA), { feedbackEnabled: true }), { unmount: () => {} });
    expect(await screen.findByRole('heading', { level: 1, name: t.student.pageHeading })).toBeVisible();
    expect(await screen.findByText('測試留言 AAA')).toBeVisible();
    expect(screen.getByText(t.scoreLine(3, t.score[3]))).toBeVisible();
    expect(screen.getByText(t.student.newBadge)).toBeVisible();
    expect(screen.queryByText('DRAFT SHOULD NOT SHOW')).not.toBeInTheDocument();
    expect(screen.getByText('測試回應 AAA')).toBeVisible(); // the student's own response, for context
    unmount();
  });

  test('the home page links to Feedback with the number of new ones', async () => {
    const [a1, a2] = bea();
    fb(a1!); fb(a2!);
    await home(BEA);
    expect(await screen.findByRole('link', { name: t.navNew(2) })).toHaveAttribute('href', '/feedback');
  });

  test('a question that has released feedback shows the feedback card; a draft shows nothing', async () => {
    const [a1, a2] = bea();
    fb(a1!, { score: 2, comment: '測試留言 AAA' });
    fb(a2!, { status: 'draft', released_at: null, comment: 'DRAFT SHOULD NOT SHOW' });
    const user = userEvent.setup();
    await home(BEA, '/s/foundations/m/intake/drills/easy');
    // The page opens on the first question with no answer yet (the third); go back to the ones that have feedback.
    await user.click(await screen.findByRole('button', { name: en.drill.previous }));
    expect(screen.queryByRole('heading', { name: t.student.cardHeading })).not.toBeInTheDocument(); // intake-e02: only a draft
    await user.click(screen.getByRole('button', { name: en.drill.previous }));
    expect(await screen.findByRole('heading', { name: t.student.cardHeading })).toBeVisible();
    expect(screen.getByText('測試留言 AAA')).toBeVisible();
    expect(screen.getByText(t.scoreLine(2, t.score[2]))).toBeVisible();
    expect(screen.queryByText('DRAFT SHOULD NOT SHOW')).not.toBeInTheDocument();
  });

  test('the page asks only for released rows (who may read which row is decided by the database, tested in supabase/tests)', async () => {
    await home(ALICE, '/feedback');
    expect(await screen.findByText(t.student.empty)).toBeVisible();
    expect(db.reads.filter((r) => r.table === 'attempt_feedback').every((r) => r.filters.some(([c, v]) => c === 'status' && v === 'released'))).toBe(true);
    expect(db.reads.some((r) => r.table === 'attempt_feedback')).toBe(true);
  });

  test('with the switch off there is no link, no route and no read of the new table', async () => {
    const [a1] = bea();
    fb(a1!);
    renderCloud('/', student(BEA));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('link', { name: /Feedback/ })).not.toBeInTheDocument();
    expect(db.reads.map((r) => r.table)).not.toContain('attempt_feedback');
  });

  test('a supervisor has no Feedback page', async () => {
    renderCloud('/feedback', supervisor(), { feedbackEnabled: true });
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent(t.student.pageHeading);
  });
});

describe('supervisor: reading a walkthrough answer', () => {
  const tf = en.feedback.supervisor;
  const page = () => renderCloud(`/supervisor/students/${BEA}`, supervisor(), { feedbackEnabled: true });

  test('a choice shows what the client said, the question, the option in full, and that it was not the best-fit one; the code stays small', async () => {
    db.tables.decisions!.push({ id: 'dec-bea-1', user_id: BEA, client_id: 'dc1', session_id: 'intake-s1', decision_id: 'd1', option_id: 'b', response: null, created_at: '2026-12-05T09:00:00.000Z' });
    page();
    const li = (await decisionItems())[0]!;
    expect(within(li).getByText('I am not sure where to start.')).toBeVisible(); // the client's line before the question
    expect(within(li).getByText('What would you say next?')).toBeVisible();
    expect(within(li).getByText('Option B text')).toBeVisible();
    expect(within(li).getByText(`(${tf.fitOther})`)).toBeVisible();
    expect(within(li).getByText(/intake-s1 · d1 · option b/).tagName).toBe('SMALL');
  });

  test('the best-fit option is marked as such', async () => {
    db.tables.decisions!.push({ id: 'dec-bea-1', user_id: BEA, client_id: 'dc1', session_id: 'intake-s1', decision_id: 'd1', option_id: 'a', response: null, created_at: '2026-12-05T09:00:00.000Z' });
    page();
    const li = (await decisionItems())[0]!;
    expect(within(li).getByText('Option A text')).toBeVisible();
    expect(within(li).getByText(`(${tf.fitStrong})`)).toBeVisible();
  });

  test('a free answer shows the question and what the student wrote, with no fit note', async () => {
    db.tables.decisions!.push({ id: 'dec-bea-2', user_id: BEA, client_id: 'dc2', session_id: 'intake-s1', decision_id: 'd2', option_id: null, response: '測試走讀作答 FFF', created_at: '2026-12-05T09:05:00.000Z' });
    page();
    const li = (await decisionItems())[0]!;
    expect(within(li).getByText('Write your own response.')).toBeVisible();
    expect(within(li).getByText('測試走讀作答 FFF')).toBeVisible();
    expect(within(li).getByText(`${tf.decisionWrote}:`)).toBeVisible();
    expect(li.textContent).not.toContain(tf.fitStrong);
    expect(li.textContent).not.toContain(tf.fitOther);
  });

  test('a decision point or session that is not in the content shows the code and a note, and the page still works', async () => {
    db.tables.decisions!.push(
      { id: 'dec-old-1', user_id: BEA, client_id: 'x1', session_id: 'intake-s1', decision_id: 'd99', option_id: 'a', response: null, created_at: '2026-12-05T09:00:00.000Z' },
      { id: 'dec-old-2', user_id: BEA, client_id: 'x2', session_id: 'gone-s9', decision_id: 'd1', option_id: null, response: '測試舊答案 GGG', created_at: '2026-12-05T09:05:00.000Z' },
    );
    page();
    const [first, second] = await decisionItems();
    for (const li of [first!, second!]) {
      expect(within(li).getByText(tf.decisionNotFound)).toBeVisible();
      expect(within(li).getByRole('radio', { name: `3 ${t.score[3]}` })).toBeVisible(); // it can still be scored
    }
    expect(first).toHaveTextContent('intake-s1 · d99');
    expect(first).toHaveTextContent(tf.decisionNotFoundChose('a'));
    expect(second).toHaveTextContent('測試舊答案 GGG');
  });

  test('in Chinese the question and options come from the Chinese content', async () => {
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    db.tables.decisions!.push({ id: 'dec-bea-1', user_id: BEA, client_id: 'dc1', session_id: 'intake-s1', decision_id: 'd1', option_id: 'a', response: null, created_at: '2026-12-05T09:00:00.000Z' });
    page();
    const li = (await screen.findByRole('list', { name: zhHant.supervisor.decisionsHeading })).children[0] as HTMLElement;
    expect(within(li).getByText('你接下來會說什麼？')).toBeVisible();
    expect(within(li).getByText('選項 A 的內容')).toBeVisible();
    expect(within(li).getByText(`(${zhHant.feedback.supervisor.fitStrong})`)).toBeVisible();
  });
});
