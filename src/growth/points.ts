import { responseLongEnough } from '../progress/rules';
import type { Attempt, Reflection } from '../progress/types';
import { isCalmModule, slugOfItem } from './calm';
import { dayOf } from './time';
import type { Revision } from './afterFeedback';

/**
 * Growth points count quality, never volume or speed (plan 3.4, evidence 7.2). Only three things earn them:
 * a criterion met for the first time on an item, doing better than one's own previous attempt on that item,
 * writing a reflection, and answering again after a supervisor's feedback (afterFeedback.ts). Calm modules (ethics, virtues) earn nothing.
 */
export const POINTS = { criterion: 1, improved: 2, reflection: 2, feedback: 3 } as const;
/**
 * A day stops adding points here. A practice item takes about 2–3 minutes and earns about 2 points the first time,
 * so 30 points is roughly 30–40 minutes of practice: more still helps, it just adds no points (no binge, no burnout).
 */
export const DAILY_CAP = 30;

export interface DayPoints {
  day: string;
  /** Counted, after the cap. */
  points: number;
  /** Before the cap. */
  raw: number;
  capped: boolean;
  firstCriteria: number;
  improved: number;
  reflections: number;
  afterFeedback: number;
}
export interface Points { total: number; days: DayPoints[] }

/** Criteria that count: none at all when the response is too short to count (same rule as passing). */
export const effectiveCriteria = (a: Attempt): boolean[] => (responseLongEnough(a.response) ? a.criteriaMet : [false, false, false]);
export const effectiveCount = (a: Attempt): number => effectiveCriteria(a).filter(Boolean).length;

const byTime = <T extends { createdAt: string }>(xs: readonly T[]) => [...xs].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));

export function growthPoints({ attempts, reflections, revisions = [], isCalm = isCalmModule }: { attempts: readonly Attempt[]; reflections: readonly Reflection[]; revisions?: readonly Revision[]; isCalm?: (slug: string) => boolean }): Points {
  type Event = { at: string; day: string; points: number; kind: 'firstCriteria' | 'improved' | 'reflections' | 'afterFeedback'; n: number };
  const events: Event[] = [];
  const everMet = new Map<string, boolean[]>();
  const previous = new Map<string, number>();
  for (const a of byTime(attempts)) {
    const day = dayOf(a.createdAt);
    if (!day || isCalm(slugOfItem(a.itemId))) continue;
    const now = effectiveCriteria(a);
    const seen = everMet.get(a.itemId) ?? [false, false, false];
    const fresh = now.filter((c, i) => c && !seen[i]).length;
    if (fresh) events.push({ at: a.createdAt, day, points: fresh * POINTS.criterion, kind: 'firstCriteria', n: fresh });
    const count = now.filter(Boolean).length;
    const before = previous.get(a.itemId);
    if (before !== undefined && count > before) events.push({ at: a.createdAt, day, points: POINTS.improved, kind: 'improved', n: 1 });
    everMet.set(a.itemId, seen.map((c, i) => c || now[i]));
    previous.set(a.itemId, count);
  }
  const written = new Set<string>();
  for (const r of byTime(reflections)) {
    const day = dayOf(r.createdAt);
    if (!day || isCalm(r.moduleSlug) || !responseLongEnough(r.text)) continue;
    const key = `${day}|${r.moduleSlug}|${r.promptId}`;
    if (written.has(key)) continue;
    written.add(key);
    events.push({ at: r.createdAt, day, points: POINTS.reflection, kind: 'reflections', n: 1 });
  }
  for (const r of revisions) {
    const day = dayOf(r.at);
    if (day && !isCalm(slugOfItem(r.itemId))) events.push({ at: r.at, day, points: POINTS.feedback, kind: 'afterFeedback', n: 1 });
  }
  const days = new Map<string, DayPoints>();
  for (const e of byTime(events.map((e) => ({ ...e, createdAt: e.at })))) {
    const d = days.get(e.day) ?? { day: e.day, points: 0, raw: 0, capped: false, firstCriteria: 0, improved: 0, reflections: 0, afterFeedback: 0 };
    d.raw += e.points;
    d.points = Math.min(d.raw, DAILY_CAP);
    d.capped = d.raw > DAILY_CAP;
    d[e.kind] += e.n;
    days.set(e.day, d);
  }
  const list = [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  return { total: list.reduce((t, d) => t + d.points, 0), days: list };
}
