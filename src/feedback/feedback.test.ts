import { describe, expect, test } from 'vitest';
import { feedbackFlag } from './flag';
import { FEEDBACK_ENABLED } from './flag';
import { SCORE_LABELS_REVIEWED } from './scoreLabels';
import { feedbackState, toFeedback, type FeedbackRow } from './model';
import { BOM, buildExportCsv, csvCell } from './csv';
import { markSeen, unreadIds } from './unread';
import type { Course } from '../supervisor/api';
import type { CohortAttempt } from '../supervisor/triage';

const row = (o: Partial<FeedbackRow> = {}): FeedbackRow => ({
  id: 'f1', attemptId: 'a1', score: 3, comment: '測試留言 AAA', status: 'draft',
  createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', releasedAt: null, ...o,
});

describe('the switch', () => {
  test('is off in the source, and off for a build that does not ask', () => {
    expect(FEEDBACK_ENABLED).toBe(false);
    expect(feedbackFlag({})).toBe(false);
    expect(feedbackFlag({ VITE_FEEDBACK_ENABLED: '' })).toBe(false);
    expect(feedbackFlag({ VITE_FEEDBACK_ENABLED: '1' })).toBe(false);
    expect(feedbackFlag({ VITE_FEEDBACK_ENABLED: 'true' })).toBe(true);
  });
  test('the score words are still a draft', () => {
    expect(SCORE_LABELS_REVIEWED).toBe(false);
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
  bundles: { intake: { drills: [{ id: 'intake-e01', level: 'easy', criteria: ['Open question', 'Reflects feeling', 'No advice'] }] } },
  stageOf: { intake: 'foundations' },
} as unknown as Course;
const attempt = (o: Partial<CohortAttempt> = {}): CohortAttempt => ({
  id: 'a1', userId: 'u1', itemId: 'intake-e01', response: '測試回應 AAA, "引號"\n第二行', criteriaMet: [true, false, true], createdAt: '2026-12-01T09:00:00.000Z', ...o,
});
const labels = {
  headers: ['Student', 'Stage', 'Module', 'Level', 'Item', 'Response', 'Self-check', 'Submitted', 'Score', 'Comment', 'Status'],
  level: (l: string) => (l === 'easy' ? 'Easy' : l),
  state: (s: string) => ({ none: 'Not scored', draft: 'Draft', released: 'Released', edited: 'Edited after release' })[s] ?? s,
  criterionN: (n: number) => `Criterion ${n}`,
};

describe('buildExportCsv', () => {
  test('starts with a byte order mark, has the header and one row per response', () => {
    const csv = buildExportCsv({ students: [{ id: 'u1', displayName: '測試生甲' }], attempts: [attempt()], feedback: [row({ status: 'released', releasedAt: '2026-12-01T11:00:00.000Z', updatedAt: '2026-12-01T11:00:00.000Z' })], course, labels });
    expect(csv.startsWith(BOM)).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe(labels.headers.join(','));
    expect(csv).toContain('測試生甲,Foundations,Intake,Easy,intake-e01,');
    expect(csv).toContain('"測試回應 AAA, ""引號""\n第二行"');
    expect(csv).toContain('Open question / No advice'); // the criteria the student ticked, by their words
    expect(csv).toContain(',3,測試留言 AAA,Released');
    expect(lines[lines.length - 1]).toBe(''); // ends with a line break
  });
  test('a response with no feedback shows an empty score and comment and "Not scored"; other cohorts are left out', () => {
    const csv = buildExportCsv({
      students: [{ id: 'u1', displayName: 'S1' }],
      attempts: [attempt(), attempt({ id: 'a2', userId: 'other', response: 'Not in this cohort ZZZ' })],
      feedback: [], course, labels,
    });
    expect(csv).toContain(',,,Not scored');
    expect(csv).not.toContain('ZZZ');
  });
  test('an item this build does not know still exports, with the id', () => {
    const csv = buildExportCsv({ students: [{ id: 'u1', displayName: 'S1' }], attempts: [attempt({ itemId: 'gone-e09' })], feedback: [], course, labels });
    expect(csv).toContain('S1,,,,gone-e09,');
    expect(csv).toContain('Criterion 1 / Criterion 3');
  });
  test('rows are ordered by student name, then time', () => {
    const csv = buildExportCsv({
      students: [{ id: 'u2', displayName: 'Bea' }, { id: 'u1', displayName: 'Ann' }],
      attempts: [attempt({ id: 'x', userId: 'u2', response: 'R2' }), attempt({ id: 'y', userId: 'u1', response: 'R1b', createdAt: '2026-12-02T09:00:00.000Z' }), attempt({ id: 'z', userId: 'u1', response: 'R1a' })],
      feedback: [], course, labels,
    });
    expect(csv.indexOf('R1a')).toBeLessThan(csv.indexOf('R1b'));
    expect(csv.indexOf('R1b')).toBeLessThan(csv.indexOf('R2'));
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
