import { LEVELS, isDecision, type Level } from '../content/schema';
import { PASS_THRESHOLD } from '../progress/rules';
import type { Attempt, Decision } from '../progress/types';
import { isCalmModule, slugOfItem } from './calm';
import { latestByItem, levelHeld, metNow, walkthroughComplete, type ModuleFacts } from './facts';
import { effectiveCriteria } from './points';

/** A module the student can open now, in course order. */
export interface StepModule extends ModuleFacts { stage: string; title: string }

export type NextStep =
  | { kind: 'walkthrough'; stage: string; slug: string; title: string; sessionId: string; sessionTitle: string }
  | { kind: 'level'; stage: string; slug: string; title: string; level: Level; left: number; criterion?: string }
  | { kind: 'calm'; stage: string; slug: string; title: string }
  | { kind: 'done' };

function stepIn(m: StepModule, attempts: readonly Attempt[], decisions: readonly Decision[], latest: Map<string, Attempt>): NextStep | undefined {
  const open = m.sessions.find((s) => s.turns.filter(isDecision).some((d) => !decisions.some((x) => x.sessionId === s.id && x.decisionId === d.id)));
  if (open) return { kind: 'walkthrough', stage: m.stage, slug: m.slug, title: m.title, sessionId: open.id, sessionTitle: open.title };
  for (const level of LEVELS) {
    const drills = m.drills.filter((d) => d.level === level);
    if (drills.length === 0 || levelHeld(latest, m, level)) continue;
    const met = drills.filter((d) => metNow(latest, d.id)).length;
    // A criterion to aim for: the first one not ticked on the first item not yet met.
    const target = drills.find((d) => !metNow(latest, d.id));
    const last = target && latest.get(target.id);
    const ticked = last ? effectiveCriteria(last) : [false, false, false];
    const criterion = target?.criteria.find((_, i) => !ticked[i]);
    return { kind: 'level', stage: m.stage, slug: m.slug, title: m.title, level, left: Math.max(PASS_THRESHOLD - met, 1), ...(criterion ? { criterion } : {}) };
  }
  return undefined;
}

/**
 * One recommended next step, never a lock (plan 3.1). First, carry on where the student last practised, if that is
 * unfinished; otherwise the first unfinished skills module in course order. The ethics modules stay open and are offered
 * once the skills path is done, but are not pushed ahead of it.
 */
export function nextStep({ modules, attempts, decisions }: { modules: readonly StepModule[]; attempts: readonly Attempt[]; decisions: readonly Decision[] }): NextStep {
  const latest = latestByItem(attempts);
  const recent = [...attempts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
  const here = recent && modules.find((m) => m.slug === slugOfItem(recent.itemId));
  const carry = here && stepIn(here, attempts, decisions, latest);
  if (carry) return carry;
  for (const m of modules) {
    if (isCalmModule(m.slug)) continue;
    const s = stepIn(m, attempts, decisions, latest);
    if (s) return s;
  }
  const calm = modules.find((m) => isCalmModule(m.slug) && !walkthroughComplete(decisions, m));
  if (calm) return { kind: 'calm', stage: calm.stage, slug: calm.slug, title: calm.title };
  return { kind: 'done' };
}
