import { describe, expect, test } from 'vitest';
import { compareWithExpected } from './compare';
import { CALIBRATION, type CalibrationSample } from './samples';

const mk = (id: string, expected: [boolean, boolean, boolean]): CalibrationSample => ({ ...CALIBRATION[0]!, id, expected });
const ai = (...m: boolean[]) => m.map((met) => ({ met, evidence: '' }));

describe('compareWithExpected', () => {
  test('counts agreement per criterion and overall (hand-worked)', () => {
    // 4 samples x 3 criteria = 12 judgments. Expected vs AI:
    // c1: T/T T/T F/F F/T -> 3 of 4;  c2: T/T T/F F/F F/F -> 3 of 4;  c3: T/F T/F F/F F/F -> 2 of 4. Total 8 of 12.
    const batch = [mk('a', [true, true, true]), mk('b', [true, true, true]), mk('c', [false, false, false]), mk('d', [false, false, false])];
    const r = compareWithExpected(batch, {
      a: ai(true, true, false), b: ai(true, false, false), c: ai(false, false, false), d: ai(true, false, false),
    });
    expect(r.samples).toBe(4);
    expect(r.judgments).toBe(12);
    expect(r.perCriterion.map((c) => c.agree)).toEqual([3, 3, 2]);
    expect(r.perCriterion.map((c) => c.rate)).toEqual([0.75, 0.75, 0.5]);
    expect(r.agree).toBe(8);
    expect(r.rate).toBeCloseTo(8 / 12, 10);
  });

  test("Cohen's kappa matches the project's analysis script (same function), hand check", () => {
    // 12 judgments: expected yes 6 / no 6. AI yes 6 / no 6. agree 8. po = 8/12. pe = .5*.5+.5*.5 = .5. kappa = (.6667-.5)/.5 = .3333
    const batch = [mk('a', [true, true, true]), mk('b', [true, true, true]), mk('c', [false, false, false]), mk('d', [false, false, false])];
    const r = compareWithExpected(batch, {
      a: ai(true, true, false), b: ai(true, false, false), c: ai(false, false, false), d: ai(true, false, false),
    });
    // AI yes: a2 b1 c0 d1 = 4, not 6 -> recompute: AI yes 4 / no 8. pe = (6/12)(4/12)+(6/12)(8/12) = .1667+.3333 = .5. po=.6667. kappa=.3333
    expect(r.kappa).toBeCloseTo(1 / 3, 10);
  });

  test('perfect agreement is kappa 1; everything one class gives no kappa, not a made-up number', () => {
    const all = [mk('a', [true, false, true])];
    expect(compareWithExpected(all, { a: ai(true, false, true) }).kappa).toBe(1);
    const same = [mk('a', [true, true, true])];
    expect(compareWithExpected(same, { a: ai(true, true, true) }).kappa).toBeNull();
  });

  test('lists the cells that differ, and which way (AI more generous or stricter)', () => {
    const r = compareWithExpected([mk('a', [true, false, true])], { a: ai(false, true, true) });
    expect(r.differences).toEqual([
      { id: 'a', criterion: 0, expected: true, ai: false },
      { id: 'a', criterion: 1, expected: false, ai: true },
    ]);
    expect(r.aiTooGenerous).toBe(1);
    expect(r.aiTooStrict).toBe(1);
  });

  test('says it is only a pilot while there are fewer than 120 judgments (the 40-sample plan)', () => {
    const r = compareWithExpected([mk('a', [true, false, true])], { a: ai(true, false, true) });
    expect(r.pilot).toBe(true);
    const big = Array.from({ length: 40 }, (_, i) => mk(`s${i}`, [true, false, true]));
    const res = Object.fromEntries(big.map((s) => [s.id, ai(true, false, true)]));
    expect(compareWithExpected(big, res).pilot).toBe(false);
  });
});
