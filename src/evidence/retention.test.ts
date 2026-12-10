import { describe, expect, it } from 'vitest';
import { RETENTION_WINDOWS, retention, retentionPairs } from './retention';

const t0 = Date.parse('2026-11-01T09:00:00Z');
const at = (days: number) => new Date(t0 + days * 86_400_000).toISOString();
const att = (itemId: string, days: number, met: boolean[]) => ({ itemId, createdAt: at(days), criteriaMet: met });

describe('retention windows', () => {
  it('are about 1, 4 and 14 days and do not overlap', () => {
    expect(RETENTION_WINDOWS.map((w) => w.key)).toEqual(['d1', 'd4', 'd14']);
    for (let i = 1; i < RETENTION_WINDOWS.length; i++) expect(RETENTION_WINDOWS[i].from).toBeGreaterThan(RETENTION_WINDOWS[i - 1].to);
  });
});

describe('retentionPairs', () => {
  it('compares a later attempt of the same question with the first one', () => {
    const pairs = retentionPairs([att('q1', 0, [true, false, false]), att('q1', 1, [true, true, false])]);
    expect(pairs).toEqual([{ itemId: 'q1', window: 'd1', first: 1, later: 2 }]);
  });
  it('ignores same-day revisions and gaps that fall between windows', () => {
    const pairs = retentionPairs([
      att('q1', 0, [true, false, false]), att('q1', 0.2, [true, true, true]), // same day
      att('q2', 0, [false, false, false]), att('q2', 8, [true, true, true]), // 8 days: no window
    ]);
    expect(pairs).toEqual([]);
  });
  it('takes the first attempt as the baseline whatever the input order', () => {
    const pairs = retentionPairs([att('q1', 4, [true, true, true]), att('q1', 0, [false, false, false])]);
    expect(pairs).toEqual([{ itemId: 'q1', window: 'd4', first: 0, later: 3 }]);
  });
  it('gives one pair per window per question, using the earliest attempt inside the window', () => {
    const pairs = retentionPairs([
      att('q1', 0, [false, false, false]), att('q1', 3, [true, false, false]), att('q1', 5, [true, true, true]),
      att('q1', 14, [true, true, false]),
    ]);
    expect(pairs).toEqual([
      { itemId: 'q1', window: 'd4', first: 0, later: 1 },
      { itemId: 'q1', window: 'd14', first: 0, later: 2 },
    ]);
  });
  it('skips malformed records', () => {
    const pairs = retentionPairs([
      att('q1', 0, [true, true, true]), { itemId: 'q1', createdAt: 'bad', criteriaMet: [true, true, true] },
      { itemId: 'q1', createdAt: at(1), criteriaMet: [true, true] },
    ]);
    expect(pairs).toEqual([]);
  });
});

describe('retention', () => {
  it('reports sample size, means and says "not enough" below 5 pairs', () => {
    const attempts = [1, 2, 3, 4].flatMap((i) => [att(`q${i}`, 0, [true, false, false]), att(`q${i}`, 1, [true, true, false])]);
    const r = retention(attempts);
    const d1 = r.find((w) => w.key === 'd1')!;
    expect(d1.n).toBe(4);
    expect(d1.enough).toBe(false);
    expect(d1.firstMean).toBe(1);
    expect(d1.laterMean).toBe(2);
    expect(r.find((w) => w.key === 'd4')!.n).toBe(0);
  });
  it('is enough at 5 pairs and reports pass shares (2 of 3 or more)', () => {
    const attempts = [1, 2, 3, 4, 5].flatMap((i) => [
      att(`q${i}`, 0, i <= 2 ? [true, true, false] : [true, false, false]),
      att(`q${i}`, 14, i <= 4 ? [true, true, true] : [false, false, false]),
    ]);
    const d14 = retention(attempts).find((w) => w.key === 'd14')!;
    expect(d14.enough).toBe(true);
    expect(d14.firstPass).toBeCloseTo(2 / 5);
    expect(d14.laterPass).toBeCloseTo(4 / 5);
  });
  it('has means of 0 and enough=false with no data, never NaN', () => {
    for (const w of retention([])) {
      expect(w.n).toBe(0);
      expect(w.enough).toBe(false);
      expect(Number.isNaN(w.laterMean)).toBe(false);
    }
  });
});
