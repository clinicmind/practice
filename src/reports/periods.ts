/**
 * Two-week submission periods, the same rule as submission_period() in migration 0009 and
 * periodOf() in the reports Edge Function: 14 days from the cohort's start date, due on the
 * 14th day at 23:59 Macau time (UTC+8, no daylight saving).
 */
export const KINDS = ['reflection', 'case_note', 'case_report'] as const;
export type Kind = (typeof KINDS)[number];

const DAY_MS = 86_400_000;
export const PERIOD_DAYS = 14;

export const macauDay = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export function periodOf(start: string, day: string): string {
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS);
  return diff < 0 ? start : addDays(start, Math.floor(diff / PERIOD_DAYS) * PERIOD_DAYS);
}
export const dueDay = (periodStart: string) => addDays(periodStart, PERIOD_DAYS - 1);
export const isPastDue = (periodStart: string, now: Date = new Date()) => macauDay(now) > dueDay(periodStart);

/** The current period and the earlier ones, newest first, at most `max`. */
export function periodsUpTo(start: string, current: string, max = 8): string[] {
  const out: string[] = [];
  for (let p = current; p >= start && out.length < max; p = addDays(p, -PERIOD_DAYS)) out.push(p);
  return out;
}
