import { describe, expect, it } from 'vitest';
import { MIN_SAMPLE, enoughData, median, metCount, quantile, trendDrawable, weekStart } from './stats';

describe('stats', () => {
  it('needs at least 5 samples', () => {
    expect(MIN_SAMPLE).toBe(5);
    expect(enoughData(4)).toBe(false);
    expect(enoughData(5)).toBe(true);
  });
  it('quantile and median interpolate on sorted input', () => {
    expect(median([1, 2, 3])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(quantile([0, 10], 0.25)).toBe(2.5);
    expect(median([7])).toBe(7);
    expect(Number.isNaN(median([]))).toBe(true);
  });
  it('quantile sorts a copy and leaves the input alone', () => {
    const xs = [3, 1, 2];
    expect(median(xs)).toBe(2);
    expect(xs).toEqual([3, 1, 2]);
  });
  it('counts met criteria', () => {
    expect(metCount([true, false, true])).toBe(2);
  });
  it('weekStart is the Monday (UTC) of the week', () => {
    expect(weekStart('2026-12-09T10:00:00Z')).toBe('2026-12-07'); // Wednesday
    expect(weekStart('2026-12-07T00:00:00Z')).toBe('2026-12-07');
    expect(weekStart('2026-12-13T23:59:59Z')).toBe('2026-12-07'); // Sunday
    expect(weekStart('nonsense')).toBeNull();
  });
  it('a trend is drawn only with two or more points that each have enough samples', () => {
    expect(trendDrawable([])).toBe(false);
    expect(trendDrawable([9])).toBe(false);
    expect(trendDrawable([9, 4])).toBe(false);
    expect(trendDrawable([5, 5])).toBe(true);
    expect(trendDrawable([5, 2, 7])).toBe(true);
  });
});
