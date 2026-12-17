import type { Level } from '../content/schema';
import type { Attempt } from '../progress/types';
import { isCalmModule } from './calm';
import { latestByItem, type DrillFact } from './facts';
import { effectiveCount, effectiveCriteria } from './points';

export type Moment = { calm: true } | { calm: false; best?: Attempt; topCriterion?: string };

/**
 * What a completion moment says (plan 3.6). A skills module: the student's own best answer in the level and the criterion
 * they met most consistently, so the moment says something specific. A calm module: nothing but that it is calm.
 */
export function levelMoment({ slug, level, drills, attempts }: { slug: string; level: Level; drills: readonly DrillFact[]; attempts: readonly Attempt[] }): Moment {
  if (isCalmModule(slug)) return { calm: true };
  const inLevel = drills.filter((d) => d.level === level);
  const ids = new Set(inLevel.map((d) => d.id));
  const mine = attempts.filter((a) => ids.has(a.itemId));
  let best: Attempt | undefined;
  for (const a of mine) {
    if (effectiveCount(a) === 0) continue;
    if (!best) { best = a; continue; }
    const d = effectiveCount(a) - effectiveCount(best) || a.response.trim().length - best.response.trim().length || (a.createdAt > best.createdAt ? 1 : -1);
    if (d > 0) best = a;
  }
  const latest = latestByItem(mine);
  const tally = new Map<string, number>();
  for (const d of inLevel) {
    const a = latest.get(d.id);
    if (!a) continue;
    effectiveCriteria(a).forEach((on, i) => { if (on) tally.set(d.criteria[i], (tally.get(d.criteria[i]) ?? 0) + 1); });
  }
  // Only worth saying when the same criterion was met on at least two items (criteria are shared per skill and level).
  let topCriterion: string | undefined;
  for (const [c, n] of tally) if (n >= 2 && (!topCriterion || n > tally.get(topCriterion)!)) topCriterion = c;
  return { calm: false, ...(best ? { best } : {}), ...(topCriterion ? { topCriterion } : {}) };
}
