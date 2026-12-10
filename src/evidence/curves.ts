import { enoughData, metCount, trendDrawable } from './stats';
import type { EvidenceAttempt } from './retention';

export interface CurvePoint {
  /** The student's 1st, 2nd, 3rd... first attempt in this skill and level. */
  no: number;
  met: number;
  answers: number;
  /** Distinct students behind this point. */
  students: number;
  rate: number;
  /** At least 5 answers. */
  enough: boolean;
}
export interface CriterionCurve { points: CurvePoint[]; drawable: boolean }
/** One skill at one level shares one set of three criteria, so a curve belongs to (skill, level, criterion 1 to 3). */
export interface CurveGroup { skill: string; level: string; criteria: [CriterionCurve, CriterionCurve, CriterionCurve] }

type Row = EvidenceAttempt & { userId?: string };

/**
 * Self-rated achievement of each criterion against how many questions of that skill and level the student has done.
 * Only the FIRST attempt at each question counts (a revision is not a new question). The ordinal is per student,
 * in time order, then students are pooled point by point. `groupOf` says which skill and level an item id belongs to.
 */
export function learningCurves(
  attempts: readonly Row[],
  groupOf: (itemId: string) => { skill: string; level: string } | undefined,
): CurveGroup[] {
  const firsts = new Map<string, Row>();
  for (const a of attempts) {
    if (a.criteriaMet.length !== 3 || Number.isNaN(Date.parse(a.createdAt))) continue;
    const k = `${a.userId ?? ''}\u0000${a.itemId}`;
    const cur = firsts.get(k);
    if (!cur || Date.parse(a.createdAt) < Date.parse(cur.createdAt)) firsts.set(k, a);
  }
  // student + group -> chronological list
  const lists = new Map<string, { skill: string; level: string; user: string; rows: Row[] }>();
  for (const a of firsts.values()) {
    const g = groupOf(a.itemId);
    if (!g) continue;
    const k = `${a.userId ?? ''}\u0000${g.skill}\u0000${g.level}`;
    const cur = lists.get(k) ?? { ...g, user: a.userId ?? '', rows: [] };
    cur.rows.push(a);
    lists.set(k, cur);
  }
  type Acc = { met: number; answers: number; users: Set<string> };
  const groups = new Map<string, { skill: string; level: string; acc: Map<number, Acc>[] }>();
  for (const l of lists.values()) {
    l.rows.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.itemId.localeCompare(b.itemId));
    const gk = `${l.skill}\u0000${l.level}`;
    const g = groups.get(gk) ?? { skill: l.skill, level: l.level, acc: [new Map(), new Map(), new Map()] };
    l.rows.forEach((row, i) => {
      for (let c = 0; c < 3; c++) {
        const acc = g.acc[c].get(i + 1) ?? { met: 0, answers: 0, users: new Set<string>() };
        acc.answers += 1;
        if (row.criteriaMet[c]) acc.met += 1;
        acc.users.add(l.user);
        g.acc[c].set(i + 1, acc);
      }
    });
    groups.set(gk, g);
  }
  const curve = (m: Map<number, Acc>): CriterionCurve => {
    const points = [...m].sort(([a], [b]) => a - b).map(([no, v]): CurvePoint => ({
      no, met: v.met, answers: v.answers, students: v.users.size, rate: v.met / v.answers, enough: enoughData(v.answers),
    }));
    return { points, drawable: trendDrawable(points.map((p) => p.answers)) };
  };
  return [...groups.values()]
    .sort((a, b) => a.skill.localeCompare(b.skill) || a.level.localeCompare(b.level))
    .map((g) => ({ skill: g.skill, level: g.level, criteria: [curve(g.acc[0]), curve(g.acc[1]), curve(g.acc[2])] }));
}

/** Total self-rated points (met criteria) across a student's first attempts: used only for plain summaries. */
export const totalMet = (rows: readonly EvidenceAttempt[]): number => rows.reduce((s, r) => s + metCount(r.criteriaMet), 0);
