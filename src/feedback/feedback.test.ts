import { describe, expect, test } from 'vitest';
import { feedbackFlag } from './flag';
import { FEEDBACK_ENABLED } from './flag';
import { SCORE_LABELS_REVIEWED } from './scoreLabels';
import { feedbackState, toDecisionFeedback, toFeedback, type DecisionFeedbackRow, type FeedbackRow } from './model';
import { BOM, buildExportCsv, csvCell } from './csv';
import { markSeen, unreadIds } from './unread';
import type { CohortDecision, Course } from '../supervisor/api';
import type { CohortAttempt } from '../supervisor/triage';

const row = (o: Partial<FeedbackRow> = {}): FeedbackRow => ({
  id: 'f1', attemptId: 'a1', score: 3, comment: '測試留言 AAA', status: 'draft',
  createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', releasedAt: null, ...o,
});

describe('the switch', () => {
  test('is on in the source (owner approved 2026-12-17, after 0009 was applied and verified on 2026-12-16)', () => {
    expect(FEEDBACK_ENABLED).toBe(true);
    expect(feedbackFlag({})).toBe(true);
  });
  test('the score words are approved by the owner (2026-12-17)', () => {
    expect(SCORE_LABELS_REVIEWED).toBe(true);
  });
});

describe('feedbackState', () => {
  test('none, draft, released, and released then edited', () => {
    expect(feedbackState(undefined)).toBe('none');
    expect(feedbackState(row())).toBe('draft');
    expect(feedbackState(row({ status: 'released', releasedAt: '2026-12-01T11:00:00.000Z', updatedAt: '2026-12-01T11:00:00.000Z' }))).toBe('released');
    expect(feedbackState(row({ status: 'released', releasedAt: '2026-12-01T11:00:00.000Z', updatedAt: '2026-12-02T08:00:00.000Z' }))).toBe('edited');
  });
  test('toFeedback reads a database row and drops an out-of-range score', () => {
    const f = toFeedback({ id: 'x', attempt_id: 'a', author_id: 's', score: 2, comment: 'c', status: 'released', created_at: '2026-12-01T10:00:00+00:00', updated_at: '2026-12-01T10:00:00+00:00', released_at: '2026-12-01T10:00:00+00:00' });
    expect(f).toMatchObject({ id: 'x', attemptId: 'a', score: 2, status: 'released', releasedAt: '2026-12-01T10:00:00.000Z' });
    expect(toFeedback({ id: 'x', attempt_id: 'a', score: 9, comment: '', status: 'draft', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', released_at: null }).score).toBeNull();
  });
});

describe('csvCell', () => {
  test('quotes commas, quotes and line breaks', () => {
    expect(csvCell('abc')).toBe('abc');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(3)).toBe('3');
  });
  test('a cell a spreadsheet would run as a formula is made plain text', () => {
    for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1']) {
      expect(csvCell(bad).replace(/^"/, '').startsWith("'"), bad).toBe(true);
    }
    expect(csvCell('1 = 1')).toBe('1 = 1');
  });
});

const course = {
  stages: [{ stage: 'foundations', title: 'Foundations', index: { modules: [{ slug: 'intake', title: 'Intake' }] } }],
  bundles: {
    intake: {
      drills: [{ id: 'intake-e01', level: 'easy', criteria: ['Open question', 'Reflects feeling', 'No advice'] }],
      sessions: [{ id: 'intake-s1', title: 'Session 1', turns: [
        { id: 't1', speaker: 'client', text: 'Hello' },
        { id: 'd1', type: 'choice', prompt: 'Say what?', options: [{ id: 'a', text: 'Option A text' }, { id: 'b', text: 'Option B, with a comma' }] },
        { id: 'd2', type: 'free', prompt: 'Write your own' },
      ] }],
    },
  },
  stageOf: { intake: 'foundations' },
} as unknown as Course;
const attempt = (o: Partial<CohortAttempt> = {}): CohortAttempt => ({
  id: 'a1', userId: 'u1', itemId: 'intake-e01', response: '測試回應 AAA, "引號"\n第二行', criteriaMet: [true, false, true], createdAt: '2026-12-01T09:00:00.000Z', ...o,
});
const labels = {
  headers: ['Student', 'Type', 'Stage', 'Module', 'Level', 'Item', 'Session', 'Option text', 'Response', 'Self-check', 'Submitted', 'Score', 'Comment', 'Status'],
  typeName: (k: string) => (k === 'attempt' ? 'Practice' : 'Walkthrough'),
  level: (l: string) => (l === 'easy' ? 'Easy' : l),
  state: (s: string) => ({ none: 'Not scored', draft: 'Draft', released: 'Released', edited: 'Edited after release' })[s] ?? s,
  criterionN: (n: number) => `Criterion ${n}`,
};

describe('buildExportCsv', () => {
  test('starts with a byte order mark, has the header and one row per response', () => {
    const csv = buildExportCsv({ students: [{ id: 'u1', displayName: '測試生甲' }], attempts: [attempt()], feedback: [row({ status: 'released', releasedAt: '2026-12-01T11:00:00.000Z', updatedAt: '2026-12-01T11:00:00.000Z' })], decisions: [], decisionFeedback: [], course, labels });
    expect(csv.startsWith(BOM)).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe(labels.headers.join(','));
    expect(csv).toContain('測試生甲,Practice,Foundations,Intake,Easy,intake-e01,,');
    expect(csv).toContain('"測試回應 AAA, ""引號""\n第二行"');
    expect(csv).toContain('Open question / No advice'); // the criteria the student ticked, by their words
    expect(csv).toContain(',3,測試留言 AAA,Released');
    expect(lines[lines.length - 1]).toBe(''); // ends with a line break
  });
  test('a response with no feedback shows an empty score and comment and "Not scored"; other cohorts are left out', () => {
    const csv = buildExportCsv({
      students: [{ id: 'u1', displayName: 'S1' }],
      attempts: [attempt(), attempt({ id: 'a2', userId: 'other', response: 'Not in this cohort ZZZ' })],
      feedback: [], decisions: [], decisionFeedback: [], course, labels,
    });
    expect(csv).toContain(',,,Not scored');
    expect(csv).not.toContain('ZZZ');
  });
  test('an item this build does not know still exports, with the id', () => {
    const csv = buildExportCsv({ students: [{ id: 'u1', displayName: 'S1' }], attempts: [attempt({ itemId: 'gone-e09' })], feedback: [], decisions: [], decisionFeedback: [], course, labels });
    expect(csv).toContain('S1,Practice,,,,gone-e09,,');
    expect(csv).toContain('Criterion 1 / Criterion 3');
  });
  test('rows are ordered by student name, then time', () => {
    const csv = buildExportCsv({
      students: [{ id: 'u2', displayName: 'Bea' }, { id: 'u1', displayName: 'Ann' }],
      attempts: [attempt({ id: 'x', userId: 'u2', response: 'R2' }), attempt({ id: 'y', userId: 'u1', response: 'R1b', createdAt: '2026-12-02T09:00:00.000Z' }), attempt({ id: 'z', userId: 'u1', response: 'R1a' })],
      feedback: [], decisions: [], decisionFeedback: [], course, labels,
    });
    expect(csv.indexOf('R1a')).toBeLessThan(csv.indexOf('R1b'));
    expect(csv.indexOf('R1b')).toBeLessThan(csv.indexOf('R2'));
  });
});

const dec = (o: Partial<CohortDecision> = {}): CohortDecision => ({ id: 'd-row-1', userId: 'u1', sessionId: 'intake-s1', decisionId: 'd1', optionId: 'b', createdAt: '2026-12-02T10:00:00.000Z', ...o });
const decRow = (o: Partial<DecisionFeedbackRow> = {}): DecisionFeedbackRow => ({
  id: 'df1', decisionRowId: 'd-row-1', score: 2, comment: '測試走讀留言 DDD', status: 'released',
  createdAt: '2026-12-02T11:00:00.000Z', updatedAt: '2026-12-02T11:00:00.000Z', releasedAt: '2026-12-02T11:00:00.000Z', ...o,
});

describe('buildExportCsv: walkthrough answers', () => {
  const run = (decisions: CohortDecision[], decisionFeedback: DecisionFeedbackRow[], attempts = [attempt()]) =>
    buildExportCsv({ students: [{ id: 'u1', displayName: 'S1' }], attempts, feedback: [], decisions, decisionFeedback, course, labels });

  test('one row per decision point answer: type, module, session, decision code, the chosen option, score, comment, status', () => {
    const lines = run([dec()], [decRow()]).slice(1).split('\r\n');
    expect(lines).toContain('S1,Walkthrough,Foundations,Intake,,d1,intake-s1,"Option B, with a comma",,,2026-12-02T10:00:00.000Z,2,測試走讀留言 DDD,Released');
  });
  test('a free answer exports what the student wrote; an unscored one is "Not scored" with no score or comment', () => {
    const csv = run([dec({ id: 'd-row-2', decisionId: 'd2', optionId: undefined, response: '測試作答 EEE' })], []);
    expect(csv).toContain('S1,Walkthrough,Foundations,Intake,,d2,intake-s1,,測試作答 EEE,,2026-12-02T10:00:00.000Z,,,Not scored');
  });
  test('an option or session this build does not know still exports, with the ids', () => {
    const csv = run([dec({ sessionId: 'gone-s9', optionId: 'z' })], []);
    expect(csv).toContain('S1,Walkthrough,,,,d1,gone-s9,z,,');
  });
  test("walkthrough rows follow the student's practice rows; another cohort's answers are left out", () => {
    const csv = run([dec(), dec({ id: 'x', userId: 'other', response: 'Not in this cohort ZZZ' })], [], [attempt({ createdAt: '2026-12-09T09:00:00.000Z' })]);
    expect(csv.indexOf('Practice')).toBeLessThan(csv.indexOf('Walkthrough'));
    expect(csv).not.toContain('ZZZ');
  });
  test('a comment that starts like a formula is made plain text here too', () => {
    expect(run([dec()], [decRow({ comment: '=HYPERLINK("x")' })])).toContain(`"'=HYPERLINK(""x"")"`);
  });
  test('toDecisionFeedback reads the database row', () => {
    expect(toDecisionFeedback({ id: 'x', decision_id: 'dr', score: 4, comment: 'c', status: 'draft', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', released_at: null }))
      .toMatchObject({ id: 'x', decisionRowId: 'dr', score: 4, status: 'draft' });
  });
});

describe('unread', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage; };
  test('everything is unread until seen; an edit after release is unread again', () => {
    const st = mem();
    const a = row({ id: 'f1', status: 'released', releasedAt: '2026-12-01T11:00:00.000Z', updatedAt: '2026-12-01T11:00:00.000Z' });
    const b = row({ id: 'f2', status: 'released', releasedAt: '2026-12-01T12:00:00.000Z', updatedAt: '2026-12-01T12:00:00.000Z' });
    expect(unreadIds(st, 'u1', [a, b])).toEqual(['f1', 'f2']);
    markSeen(st, 'u1', [a]);
    expect(unreadIds(st, 'u1', [a, b])).toEqual(['f2']);
    expect(unreadIds(st, 'u2', [a, b])).toEqual(['f1', 'f2']); // another account on the same device
    expect(unreadIds(st, 'u1', [{ ...a, updatedAt: '2026-12-03T00:00:00.000Z' }, b])).toEqual(['f1', 'f2']);
  });
  test('storage that throws never breaks the page', () => {
    const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } } as unknown as Storage;
    expect(unreadIds(bad, 'u1', [row({ id: 'f1', status: 'released' })])).toEqual(['f1']);
    expect(() => markSeen(bad, 'u1', [row()])).not.toThrow();
  });
});
