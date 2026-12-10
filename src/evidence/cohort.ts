import { learningCurves, type CurveGroup } from './curves';
import { RETENTION_WINDOWS, retentionPairs, type EvidenceAttempt, type WindowKey } from './retention';
import { enoughData, quantile } from './stats';

export type CohortRow = EvidenceAttempt & { userId: string };
export interface CohortRetention {
  key: WindowKey;
  /** Students with at least one pair in this window. */
  students: number;
  pairs: number;
  enough: boolean;
  /** Per student: mean (later minus first) in criteria ticked, then the class median and quartiles. null when not enough. */
  median: number | null;
  q1: number | null;
  q3: number | null;
  /** How many students' change was below, equal to, above zero. Always counts; no names. */
  lower: number;
  same: number;
  higher: number;
}
export interface CohortEvidence {
  /** Students with at least one attempt. */
  participants: number;
  retention: CohortRetention[];
  curves: CurveGroup[];
}

/**
 * Class-level summary. No student appears in the output: students are only used to avoid counting one person's
 * answers as many, and every figure is a count, a median or a quartile over at least 5 students.
 */
export function cohortEvidence(
  attempts: readonly CohortRow[],
  groupOf: (itemId: string) => { skill: string; level: string } | undefined,
): CohortEvidence {
  const byUser = new Map<string, CohortRow[]>();
  for (const a of attempts) byUser.set(a.userId, [...(byUser.get(a.userId) ?? []), a]);
  const pairsByUser = [...byUser.values()].map((rows) => retentionPairs(rows));
  const retention = RETENTION_WINDOWS.map((w): CohortRetention => {
    const deltas: number[] = [];
    let pairs = 0;
    for (const ps of pairsByUser) {
      const mine = ps.filter((p) => p.window === w.key);
      if (!mine.length) continue;
      pairs += mine.length;
      deltas.push(mine.reduce((s, p) => s + (p.later - p.first), 0) / mine.length);
    }
    const enough = enoughData(deltas.length);
    return {
      key: w.key, students: deltas.length, pairs, enough,
      median: enough ? quantile(deltas, 0.5) : null,
      q1: enough ? quantile(deltas, 0.25) : null,
      q3: enough ? quantile(deltas, 0.75) : null,
      lower: deltas.filter((d) => d < 0).length, same: deltas.filter((d) => d === 0).length, higher: deltas.filter((d) => d > 0).length,
    };
  });
  return { participants: byUser.size, retention, curves: learningCurves(attempts, groupOf) };
}

const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const num = (x: number | null) => (x === null || Number.isNaN(x) ? '' : String(Math.round(x * 1000) / 1000));

export const CSV_HEADER = 'metric,group,point,students,samples,enough,q1,median,q3,rate';

/**
 * Aggregate numbers only: no student ids, no names, no response text. Values are left empty where there are fewer
 * than 5 students or answers behind them, so the file cannot be used to look at one person.
 */
export function cohortCsv(e: CohortEvidence): string {
  const rows: string[] = [CSV_HEADER];
  for (const r of e.retention) {
    rows.push([
      'retention_change', r.key, '', r.students, r.pairs, r.enough ? 'yes' : 'no',
      num(r.q1), num(r.median), num(r.q3), '',
    ].map((x) => esc(String(x))).join(','));
  }
  for (const g of e.curves) {
    g.criteria.forEach((c, i) => {
      for (const p of c.points) {
        rows.push([
          'learning_curve', `${g.skill}/${g.level}/${i + 1}`, p.no, p.students, p.answers, p.enough ? 'yes' : 'no',
          '', '', '', p.enough ? num(p.rate) : '',
        ].map((x) => esc(String(x))).join(','));
      }
    });
  }
  return rows.join('\n') + '\n';
}
