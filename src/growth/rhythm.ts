import { addDays, dayKey, dayOf, fromDayKey, weekStart } from './time';

/** Practice sessions a week, the student's own choice (plan 3.2). */
export const GOALS = { light: 2, steady: 3, intensive: 5 } as const;
export type GoalName = keyof typeof GOALS;
export const GOAL_VALUES: readonly number[] = Object.values(GOALS);
/** Rest weeks given automatically each month, framed as looking after oneself (plan 3.3). */
export const REST_PER_MONTH = 2;
export const RHYTHM_WEEKS = 8;

/**
 * met: the goal was reached. repaired: an extra session in a later week made up for it. rest: one of the month's rest weeks.
 * paused: the student marked it (a break, leave). quiet: none of these (shown plainly, never as a failure).
 * current: this week, goal not reached yet. before: before the student's first practice.
 */
export type WeekState = 'met' | 'repaired' | 'rest' | 'paused' | 'quiet' | 'current' | 'before';
export interface RhythmWeek { start: string; sessions: number; state: WeekState }
export interface Rhythm {
  /** Oldest first, ending with this week. */
  weeks: RhythmWeek[];
  /** Weeks met or repaired. */
  met: number;
  rested: number;
  paused: number;
  /** Weeks that count: not before the first practice, not paused, and this week only once its goal is met. */
  counted: number;
  thisWeek: { sessions: number; goal: number; met: boolean };
  /** Two complete weeks in a row under the goal, and a lighter preset exists: offer one (never insist). */
  suggestLower: boolean;
}

/** The month a week belongs to: the month of its Thursday, as ISO weeks do. */
const monthOf = (start: string) => { const t = addDays(fromDayKey(start), 3); return `${t.getFullYear()}-${t.getMonth()}`; };

/**
 * The practice rhythm over the last `weeks` weeks (plan 3.3). A session is a day with any practice: an answer,
 * a walkthrough decision, a reflection or a check-in. Several answers on one day are one session, so doing more
 * in one sitting does not change the rhythm.
 */
export function weeklyRhythm(opts: { activity: readonly string[]; goal: number; paused: readonly string[]; now: Date; weeks?: number }): Rhythm {
  const { goal, now } = opts;
  const count = opts.weeks ?? RHYTHM_WEEKS;
  const paused = new Set(opts.paused);
  const days = new Set<string>();
  for (const a of opts.activity) { const d = dayOf(a); if (d) days.add(d); }
  const first = [...days].sort()[0];
  const firstWeek = first ? dayKey(weekStart(fromDayKey(first))) : undefined;
  const thisStart = weekStart(now);
  const weeks: RhythmWeek[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const startDate = addDays(thisStart, -7 * i);
    let sessions = 0;
    for (let k = 0; k < 7; k++) if (days.has(dayKey(addDays(startDate, k)))) sessions++;
    const start = dayKey(startDate);
    const isCurrent = i === 0;
    let state: WeekState;
    if (!firstWeek || start < firstWeek) state = 'before';
    else if (paused.has(start)) state = 'paused';
    else if (sessions >= goal) state = 'met';
    else state = isCurrent ? 'current' : 'quiet';
    weeks.push({ start, sessions, state });
  }
  // Repair first: each session beyond the goal makes up one earlier quiet week, the nearest first.
  weeks.forEach((w, i) => {
    let extra = w.state === 'met' ? w.sessions - goal : 0;
    for (let j = i - 1; j >= 0 && extra > 0; j--) {
      if (weeks[j].state === 'quiet') { weeks[j].state = 'repaired'; extra--; }
    }
  });
  // Then the month's rest weeks, oldest first.
  const used = new Map<string, number>();
  for (const w of weeks) {
    if (w.state !== 'quiet') continue;
    const m = monthOf(w.start);
    const n = used.get(m) ?? 0;
    if (n < REST_PER_MONTH) { w.state = 'rest'; used.set(m, n + 1); }
  }
  const last = weeks[weeks.length - 1];
  const complete = weeks.slice(0, -1).slice(-2);
  const lighter = GOAL_VALUES.some((g) => g < goal);
  const suggestLower = lighter && complete.length === 2
    && complete.every((w) => w.state !== 'before' && w.state !== 'paused' && w.sessions < goal);
  const tally = (s: WeekState) => weeks.filter((w) => w.state === s).length;
  return {
    weeks,
    met: tally('met') + tally('repaired'),
    rested: tally('rest'),
    paused: tally('paused'),
    counted: weeks.filter((w) => w.state !== 'before' && w.state !== 'paused' && w.state !== 'current').length,
    thisWeek: { sessions: last.sessions, goal, met: last.sessions >= goal },
    suggestLower,
  };
}
