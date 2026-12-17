import { responseLongEnough } from '../progress/rules';
import type { Attempt, Decision, Reflection } from '../progress/types';
import type { Revision } from './afterFeedback';
import { improvedItems, latestByItem, levelHeld, metNow, walkthroughComplete, type ModuleFacts } from './facts';

export type { ModuleFacts } from './facts';

/**
 * About a dozen badges, each named for a competency a supervisor would recognise (plan 3.7, evidence 7.7).
 * Private to the student. None for streaks, days or volume. The names and "what it takes" lines are in i18n `growth.badges`.
 */
export const BADGES = [
  'listening-first', 'reflect-feeling', 'summary', 'formulation-plan', 'repaired-rupture', 'good-ending',
  'explain-limits', 'risk-foundations', 'revised-stronger', 'eft-attunement', 'dbt-validation', 'looked-back', 'used-feedback',
] as const;
export type BadgeId = (typeof BADGES)[number];

interface Ctx { latest: Map<string, Attempt>; decisions: readonly Decision[]; reflections: readonly Reflection[]; attempts: readonly Attempt[]; revisions: readonly Revision[]; mod: (slug: string) => ModuleFacts | undefined }

const held = (slug: string, level: 'easy' | 'medium' | 'hard') => (c: Ctx) => { const m = c.mod(slug); return !!m && levelHeld(c.latest, m, level); };
const skillMet = (slug: string, skill: string, n: number) => (c: Ctx) => {
  const m = c.mod(slug);
  return !!m && m.drills.filter((d) => d.skill === skill && metNow(c.latest, d.id)).length >= n;
};
const walked = (...slugs: string[]) => (c: Ctx) => slugs.every((s) => { const m = c.mod(s); return !!m && walkthroughComplete(c.decisions, m); });

const RULES: Record<BadgeId, (c: Ctx) => boolean> = {
  'listening-first': held('intake', 'easy'),
  'reflect-feeling': skillMet('alliance', 'reflection-of-feeling', 5),
  summary: skillMet('assessment', 'summary', 5),
  'formulation-plan': walked('formulation', 'planning'),
  'repaired-rupture': held('rupture', 'medium'),
  'good-ending': held('termination', 'easy'),
  'explain-limits': skillMet('ethics', 'explain-limits', 5),
  'risk-foundations': walked('ethics-risk'),
  'revised-stronger': (c) => improvedItems(c.attempts).size >= 3,
  'eft-attunement': held('eft-attunement', 'easy'),
  'dbt-validation': held('dbt-validation', 'easy'),
  'used-feedback': (c) => c.revisions.length >= 1,
  'looked-back': (c) => new Set(c.reflections.filter((r) => responseLongEnough(r.text)).map((r) => r.moduleSlug)).size >= 3,
};

export function earnedBadges(opts: { attempts: readonly Attempt[]; decisions: readonly Decision[]; reflections: readonly Reflection[]; modules: readonly ModuleFacts[]; revisions?: readonly Revision[] }): BadgeId[] {
  const ctx: Ctx = { ...opts, revisions: opts.revisions ?? [], latest: latestByItem(opts.attempts), mod: (slug) => opts.modules.find((m) => m.slug === slug) };
  return BADGES.filter((b) => RULES[b](ctx));
}
