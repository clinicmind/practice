import { enoughData, trendDrawable, weekStart } from './stats';

/** One finished round of "compare two responses". Kept in the student's own browser, latest round per module. */
export interface CompareRound { moduleKey: string; correct: number; total: number; at: string }

export interface WeekPoint { week: string; correct: number; n: number; rate: number; enough: boolean }
export interface WeeklySeries { points: WeekPoint[]; drawable: boolean; n: number }

const ok = (r: CompareRound) => r.total > 0 && r.correct >= 0 && r.correct <= r.total && weekStart(r.at) !== null;

function weekly(rounds: readonly CompareRound[]): WeeklySeries {
  const by = new Map<string, { correct: number; n: number }>();
  for (const r of rounds.filter(ok)) {
    const w = weekStart(r.at)!;
    const cur = by.get(w) ?? { correct: 0, n: 0 };
    cur.correct += r.correct;
    cur.n += r.total;
    by.set(w, cur);
  }
  const points = [...by].sort(([a], [b]) => a.localeCompare(b)).map(([week, v]): WeekPoint => ({
    week, correct: v.correct, n: v.n, rate: v.correct / v.n, enough: enoughData(v.n),
  }));
  return { points, drawable: trendDrawable(points.map((p) => p.n)), n: points.reduce((s, p) => s + p.n, 0) };
}

/** Share of questions answered correctly, by week of the round. Questions are the sample size. */
export const weeklyDiscrimination = weekly;

export interface Calibration {
  /** Questions in modules the student self-rated as passed. */
  n: number;
  wrong: number;
  /** Share answered wrongly. null when there are no such questions. */
  rate: number | null;
  enough: boolean;
  /** The same share by week. In these points `correct` counts WRONG answers and `rate` is the share answered wrongly. */
  weekly: WeeklySeries;
}

/**
 * Self-rating versus the discrimination task, module by module: of the questions in modules the student
 * rated themselves as passed, how many did they get wrong? `selfPassed` is decided by the caller.
 * The compare task has two options, so guessing alone would be wrong about half the time.
 */
export function calibration(rounds: readonly CompareRound[], selfPassed: (moduleKey: string) => boolean): Calibration {
  const scoped = rounds.filter((r) => ok(r) && selfPassed(r.moduleKey));
  const n = scoped.reduce((s, r) => s + r.total, 0);
  const wrong = scoped.reduce((s, r) => s + (r.total - r.correct), 0);
  return { n, wrong, rate: n ? wrong / n : null, enough: enoughData(n), weekly: weekly(scoped.map((r) => ({ ...r, correct: r.total - r.correct }))) };
}
