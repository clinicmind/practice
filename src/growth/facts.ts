import { isDecision, type Level, type Session } from '../content/schema';
import { MIN_CRITERIA, PASS_THRESHOLD } from '../progress/rules';
import type { Attempt, Decision } from '../progress/types';
import { effectiveCount } from './points';

/** What the growth rules need to know about a module: its practice items and its walkthrough. */
export interface DrillFact { id: string; level: Level; skill: string; criteria: readonly [string, string, string] }
export interface ModuleFacts { slug: string; drills: readonly DrillFact[]; sessions: readonly Session[] }

/** The latest attempt per item (ties: the later in the list), as the pass rules read it. */
export function latestByItem(attempts: readonly Attempt[]): Map<string, Attempt> {
  const out = new Map<string, Attempt>();
  for (const a of attempts) { const b = out.get(a.itemId); if (!b || a.createdAt >= b.createdAt) out.set(a.itemId, a); }
  return out;
}

/** Same rule as src/progress/rules.ts itemMet: the latest attempt has 2 of 3 criteria and is long enough. */
export const metNow = (latest: Map<string, Attempt>, id: string): boolean => {
  const a = latest.get(id);
  return !!a && effectiveCount(a) >= MIN_CRITERIA;
};

export const levelHeld = (latest: Map<string, Attempt>, m: ModuleFacts, level: Level): boolean =>
  m.drills.filter((d) => d.level === level && metNow(latest, d.id)).length >= PASS_THRESHOLD;

export function walkthroughComplete(decisions: readonly Decision[], m: ModuleFacts): boolean {
  return m.sessions.length > 0 && m.sessions.every((s) => s.turns.filter(isDecision).every((d) => decisions.some((x) => x.sessionId === s.id && x.decisionId === d.id)));
}

/** Items where some attempt did better than the attempt before it. */
export function improvedItems(attempts: readonly Attempt[]): Set<string> {
  const sorted = [...attempts].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  const prev = new Map<string, number>();
  const out = new Set<string>();
  for (const a of sorted) {
    const n = effectiveCount(a);
    const p = prev.get(a.itemId);
    if (p !== undefined && n > p) out.add(a.itemId);
    prev.set(a.itemId, n);
  }
  return out;
}
