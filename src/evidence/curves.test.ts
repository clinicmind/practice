import { describe, expect, it } from 'vitest';
import { learningCurves } from './curves';

const group = (id: string) => (id.startsWith('x') ? { skill: 'reflect', level: 'easy' } : id.startsWith('y') ? { skill: 'valid', level: 'easy' } : undefined);
let clock = Date.parse('2026-11-01T00:00:00Z');
const a = (userId: string, itemId: string, met: boolean[]) => ({ userId, itemId, createdAt: new Date((clock += 60_000)).toISOString(), criteriaMet: met });

describe('learningCurves', () => {
  it('numbers each student’s first attempts per skill and level 1, 2, 3 in time order', () => {
    const c = learningCurves([a('s1', 'x1', [true, false, false]), a('s1', 'x2', [true, true, false]), a('s1', 'x3', [true, true, true])], group);
    expect(c).toHaveLength(1);
    expect(c[0].skill).toBe('reflect');
    expect(c[0].criteria[0].points.map((p) => p.rate)).toEqual([1, 1, 1]);
    expect(c[0].criteria[1].points.map((p) => p.rate)).toEqual([0, 1, 1]);
    expect(c[0].criteria[2].points.map((p) => p.rate)).toEqual([0, 0, 1]);
    expect(c[0].criteria[0].points.map((p) => p.no)).toEqual([1, 2, 3]);
  });
  it('counts only the first attempt at each question, not revisions', () => {
    const c = learningCurves([a('s1', 'x1', [false, false, false]), a('s1', 'x1', [true, true, true]), a('s1', 'x2', [true, true, true])], group);
    expect(c[0].criteria[0].points.map((p) => [p.no, p.met])).toEqual([[1, 0], [2, 1]]);
  });
  it('pools students at the same attempt number', () => {
    const rows = ['s1', 's2', 's3'].flatMap((u, i) => [a(u, 'x1', [i === 0, true, true]), a(u, 'x2', [true, true, true])]);
    const c = learningCurves(rows, group);
    expect(c[0].criteria[0].points[0]).toMatchObject({ no: 1, answers: 3, met: 1 });
    expect(c[0].criteria[0].points[0].rate).toBeCloseTo(1 / 3);
    expect(c[0].criteria[0].points[1]).toMatchObject({ no: 2, answers: 3, met: 3, rate: 1 });
  });
  it('keeps groups apart and skips questions with no group', () => {
    const c = learningCurves([a('s1', 'x1', [true, true, true]), a('s1', 'y1', [true, true, true]), a('s1', 'zz', [true, true, true])], group);
    expect(c.map((g) => g.skill).sort()).toEqual(['reflect', 'valid']);
  });
  it('ignores malformed attempts', () => {
    const c = learningCurves([{ userId: 's', itemId: 'x1', createdAt: 'bad', criteriaMet: [true, true, true] }, a('s', 'x2', [true, true])], group);
    expect(c).toEqual([]);
  });
  it('works without a userId (one student’s own data)', () => {
    const c = learningCurves([{ itemId: 'x1', createdAt: '2026-11-01T00:00:00Z', criteriaMet: [true, true, true] }], group);
    expect(c[0].criteria[0].points).toHaveLength(1);
  });
});
