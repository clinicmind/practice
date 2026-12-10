import { describe, expect, it } from 'vitest';
import { cohortCsv, cohortEvidence } from './cohort';

const t0 = Date.parse('2026-11-01T09:00:00Z');
const at = (d: number) => new Date(t0 + d * 86_400_000).toISOString();
const group = (id: string) => ({ skill: 'reflect', level: id.startsWith('h') ? 'hard' : 'easy' });
const a = (userId: string, itemId: string, d: number, met: boolean[]) => ({ userId, itemId, createdAt: at(d), criteriaMet: met });

/** n students each answer q1 at day 0 with 1 criterion met and again at day 1 with 3 met (delta +2), plus extra. */
const students = (n: number, delta: 'up' | 'same' = 'up') =>
  Array.from({ length: n }, (_, i) => [
    a(`s${i}`, 'x1', 0, [true, false, false]),
    a(`s${i}`, 'x1', 1, delta === 'up' ? [true, true, true] : [true, false, false]),
  ]).flat();

describe('cohortEvidence', () => {
  it('says not enough with fewer than 5 students in a window', () => {
    const e = cohortEvidence(students(4), group);
    const d1 = e.retention.find((w) => w.key === 'd1')!;
    expect(d1.students).toBe(4);
    expect(d1.enough).toBe(false);
    expect(d1.median).toBeNull();
    expect(d1.q1).toBeNull();
  });
  it('summarises per-student change with median and quartiles when enough', () => {
    const e = cohortEvidence(students(5), group);
    const d1 = e.retention.find((w) => w.key === 'd1')!;
    expect(d1).toMatchObject({ students: 5, pairs: 5, enough: true, median: 2, q1: 2, q3: 2, higher: 5, same: 0, lower: 0 });
  });
  it('counts students lower, same and higher', () => {
    const rows = [...students(2, 'up'), ...students(3, 'same').map((x) => ({ ...x, userId: 'z' + x.userId }))];
    const d1 = cohortEvidence(rows, group).retention.find((w) => w.key === 'd1')!;
    expect([d1.lower, d1.same, d1.higher]).toEqual([0, 3, 2]);
  });
  it('counts participants (students with at least one attempt)', () => {
    expect(cohortEvidence(students(3), group).participants).toBe(3);
    expect(cohortEvidence([], group).participants).toBe(0);
  });
  it('class learning curve marks points with fewer than 5 students as not enough', () => {
    const rows = Array.from({ length: 6 }, (_, i) => a(`s${i}`, 'x1', 0, [true, true, true])).concat(
      Array.from({ length: 3 }, (_, i) => a(`s${i}`, 'x2', 0.1, [true, true, true])));
    const c = cohortEvidence(rows, group).curves[0].criteria[0];
    expect(c.points.map((p) => [p.no, p.answers, p.enough])).toEqual([[1, 6, true], [2, 3, false]]);
    expect(c.drawable).toBe(false);
  });
  it('draws a class curve when two points each have 5 or more answers', () => {
    const rows = Array.from({ length: 5 }, (_, i) => [a(`s${i}`, 'x1', 0, [false, true, true]), a(`s${i}`, 'x2', 0.1, [true, true, true])]).flat();
    const c = cohortEvidence(rows, group).curves[0].criteria[0];
    expect(c.drawable).toBe(true);
    expect(c.points.map((p) => p.rate)).toEqual([0, 1]);
  });
});

describe('cohortCsv', () => {
  const rows = [
    ...students(5),
    ...Array.from({ length: 5 }, (_, i) => [a(`s${i}`, 'x2', 0.1, [true, true, true]), a(`s${i}`, 'x3', 0.2, [true, true, true])]).flat(),
  ];
  const csv = cohortCsv(cohortEvidence(rows, group));
  const lines = csv.trim().split('\n');
  it('has a header and only aggregate columns', () => {
    expect(lines[0]).toBe('metric,group,point,students,samples,enough,q1,median,q3,rate');
  });
  it('has no student identifiers, ids or response text', () => {
    expect(csv).not.toMatch(/s\d/);
    expect(csv).not.toMatch(/x\d/);
  });
  it('leaves values empty where data is not enough', () => {
    const few = cohortCsv(cohortEvidence(students(2), group)).trim().split('\n');
    const d1 = few.find((l) => l.startsWith('retention_change,d1'))!;
    expect(d1.split(',').slice(5)).toEqual(['no', '', '', '', '']);
  });
  it('writes retention and curve rows', () => {
    expect(lines.some((l) => l.startsWith('retention_change,d1,'))).toBe(true);
    expect(lines.some((l) => l.startsWith('learning_curve,reflect/easy/1,1,'))).toBe(true);
  });
  it('quotes values that contain commas or quotes', () => {
    const e = cohortEvidence([], group);
    e.curves.push({ skill: 'a,"b"', level: 'easy', criteria: [{ points: [{ no: 1, met: 5, answers: 5, students: 5, rate: 1, enough: true }], drawable: false }, { points: [], drawable: false }, { points: [], drawable: false }] });
    expect(cohortCsv(e)).toContain('"a,""b""/easy/1"');
  });
});
