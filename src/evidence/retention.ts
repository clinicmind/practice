import { DAY_MS, enoughData, metCount } from './stats';

/** The minimum an attempt needs for these calculations. The response text is never read. */
export interface EvidenceAttempt { itemId: string; createdAt: string; criteriaMet: boolean[] }

/**
 * "About 1, 4 and 14 days later". Gaps are elapsed time rounded to whole days.
 * Same-day revisions (gap 0) and gaps that fall between windows are not retention, so they are left out.
 */
export const RETENTION_WINDOWS = [
  { key: 'd1', from: 1, to: 2 },
  { key: 'd4', from: 3, to: 6 },
  { key: 'd14', from: 10, to: 21 },
] as const;
export type WindowKey = (typeof RETENTION_WINDOWS)[number]['key'];

export interface RetentionPair { itemId: string; window: WindowKey; first: number; later: number }

const valid = (a: EvidenceAttempt) => a.criteriaMet.length === 3 && !Number.isNaN(Date.parse(a.createdAt));

/**
 * For each question: the first attempt is the baseline. In each window, the earliest later attempt inside it is
 * compared with the baseline. Scores are the number of criteria the student ticked (0 to 3).
 */
export function retentionPairs(attempts: readonly EvidenceAttempt[]): RetentionPair[] {
  const byItem = new Map<string, EvidenceAttempt[]>();
  for (const a of attempts) if (valid(a)) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const out: RetentionPair[] = [];
  for (const [itemId, list] of [...byItem].sort(([x], [y]) => x.localeCompare(y))) {
    list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const base = list[0];
    const t0 = Date.parse(base.createdAt);
    for (const w of RETENTION_WINDOWS) {
      const hit = list.slice(1).find((a) => {
        const gap = Math.round((Date.parse(a.createdAt) - t0) / DAY_MS);
        return gap >= w.from && gap <= w.to;
      });
      if (hit) out.push({ itemId, window: w.key, first: metCount(base.criteriaMet), later: metCount(hit.criteriaMet) });
    }
  }
  return out;
}

export interface RetentionWindow {
  key: WindowKey;
  /** Number of question pairs (first attempt vs the later one). */
  n: number;
  enough: boolean;
  /** Mean criteria ticked, 0 to 3. 0 when n is 0 (check `enough` first). */
  firstMean: number;
  laterMean: number;
  /** Share of attempts with at least 2 of 3 criteria ticked. */
  firstPass: number;
  laterPass: number;
}

export function retention(attempts: readonly EvidenceAttempt[]): RetentionWindow[] {
  const pairs = retentionPairs(attempts);
  return RETENTION_WINDOWS.map((w) => {
    const ps = pairs.filter((p) => p.window === w.key);
    const n = ps.length;
    const mean = (f: (p: RetentionPair) => number) => (n ? ps.reduce((s, p) => s + f(p), 0) / n : 0);
    const share = (f: (p: RetentionPair) => number) => (n ? ps.filter((p) => f(p) >= 2).length / n : 0);
    return {
      key: w.key, n, enough: enoughData(n),
      firstMean: mean((p) => p.first), laterMean: mean((p) => p.later),
      firstPass: share((p) => p.first), laterPass: share((p) => p.later),
    };
  });
}
