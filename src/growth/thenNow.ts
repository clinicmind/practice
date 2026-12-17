import type { Attempt } from '../progress/types';
import { slugOfItem } from './calm';
import { effectiveCount } from './points';

export interface Pair { itemId: string; first: Attempt; latest: Attempt; gain: number }

/**
 * Then and now (plan 3.8): the student's first and latest answer to the same item, side by side.
 * The biggest change in criteria met comes first, then the longest time between them.
 */
export function thenAndNow(attempts: readonly Attempt[], opts: { slug?: string; limit?: number } = {}): Pair[] {
  const by = new Map<string, Attempt[]>();
  for (const a of attempts) {
    if (opts.slug && slugOfItem(a.itemId) !== opts.slug) continue;
    by.set(a.itemId, [...(by.get(a.itemId) ?? []), a]);
  }
  const pairs: Pair[] = [];
  for (const [itemId, list] of by) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];
    if (first.response.trim() === latest.response.trim()) continue;
    pairs.push({ itemId, first, latest, gain: effectiveCount(latest) - effectiveCount(first) });
  }
  const gap = (p: Pair) => Date.parse(p.latest.createdAt) - Date.parse(p.first.createdAt);
  pairs.sort((a, b) => b.gain - a.gain || gap(b) - gap(a) || a.itemId.localeCompare(b.itemId));
  return pairs.slice(0, opts.limit ?? 3);
}
