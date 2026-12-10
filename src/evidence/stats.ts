/**
 * Small, honest statistics for the "evidence" views. No significance tests, no forecasts:
 * counts, shares, medians, and a plain rule for when there is too little data to say anything.
 */

/** Fewer samples than this and a number is shown as "not enough data yet", never as a trend. */
export const MIN_SAMPLE = 5;
export const DAY_MS = 86_400_000;

export const enoughData = (n: number): boolean => n >= MIN_SAMPLE;
export const metCount = (met: boolean[]): number => met.filter(Boolean).length;

/** Linear interpolation between neighbours. NaN for an empty list. Does not change its input. */
export function quantile(xs: readonly number[], q: number): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
export const median = (xs: readonly number[]): number => quantile(xs, 0.5);

/** The Monday (UTC) of the week an instant falls in, as YYYY-MM-DD. null for a bad date. */
export function weekStart(iso: string): string | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
}

/** A line is drawn only from two or more points that each rest on enough samples. */
export const trendDrawable = (sampleSizes: readonly number[]): boolean => sampleSizes.filter(enoughData).length >= 2;
