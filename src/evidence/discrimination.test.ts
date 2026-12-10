import { describe, expect, it } from 'vitest';
import { calibration, weeklyDiscrimination } from './discrimination';

const r = (moduleKey: string, correct: number, total: number, at: string) => ({ moduleKey, correct, total, at });

describe('weeklyDiscrimination', () => {
  it('adds up rounds by week and marks weeks with fewer than 5 questions', () => {
    const w = weeklyDiscrimination([
      r('a/m1', 3, 5, '2026-12-01T10:00:00Z'), r('a/m2', 4, 5, '2026-12-03T10:00:00Z'), r('a/m3', 2, 3, '2026-12-09T10:00:00Z'),
    ]);
    expect(w.points).toEqual([
      { week: '2026-11-30', correct: 7, n: 10, rate: 0.7, enough: true },
      { week: '2026-12-07', correct: 2, n: 3, rate: 2 / 3, enough: false },
    ]);
    expect(w.drawable).toBe(false);
  });
  it('draws a trend only when two weeks each have enough questions', () => {
    const w = weeklyDiscrimination([r('a/m1', 3, 5, '2026-12-01T10:00:00Z'), r('a/m2', 5, 5, '2026-12-08T10:00:00Z')]);
    expect(w.drawable).toBe(true);
    expect(w.points.map((p) => p.week)).toEqual(['2026-11-30', '2026-12-07']);
  });
  it('drops rounds with bad dates or impossible scores', () => {
    const w = weeklyDiscrimination([r('a', 3, 5, 'x'), r('b', 6, 5, '2026-12-01T00:00:00Z'), r('c', 0, 0, '2026-12-01T00:00:00Z')]);
    expect(w.points).toEqual([]);
  });
  it('is empty without data', () => {
    expect(weeklyDiscrimination([])).toEqual({ points: [], drawable: false, n: 0 });
  });
  it('counts total questions', () => {
    expect(weeklyDiscrimination([r('a', 1, 5, '2026-12-01T00:00:00Z')]).n).toBe(5);
  });
});

describe('calibration', () => {
  const rounds = [r('a/m1', 4, 5, '2026-12-01T10:00:00Z'), r('a/m2', 2, 5, '2026-12-02T10:00:00Z'), r('a/m3', 0, 5, '2026-12-02T10:00:00Z')];
  it('measures wrong answers only in modules the student self-rated as passed', () => {
    const c = calibration(rounds, (k) => k !== 'a/m3');
    expect(c.n).toBe(10);
    expect(c.wrong).toBe(4);
    expect(c.rate).toBeCloseTo(0.4);
    expect(c.enough).toBe(true);
  });
  it('says not enough when fewer than 5 questions are in scope', () => {
    const c = calibration(rounds, (k) => k === 'a/m1');
    expect(c.n).toBe(5);
    expect(c.enough).toBe(true);
    const d = calibration([r('a/m1', 4, 4, '2026-12-01T00:00:00Z')], () => true);
    expect(d.enough).toBe(false);
  });
  it('has no rate (null) with nothing in scope', () => {
    const c = calibration(rounds, () => false);
    expect(c).toMatchObject({ n: 0, wrong: 0, rate: null, enough: false });
    expect(c.weekly.drawable).toBe(false);
  });
  it('weekly series shows the wrong rate by week', () => {
    const c = calibration([r('a', 3, 5, '2026-12-01T00:00:00Z'), r('b', 5, 5, '2026-12-08T00:00:00Z')], () => true);
    expect(c.weekly.points.map((p) => [p.week, p.rate])).toEqual([['2026-11-30', 0.4], ['2026-12-07', 0]]);
    expect(c.weekly.drawable).toBe(true);
  });
});
