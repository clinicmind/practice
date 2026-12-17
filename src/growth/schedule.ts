import type { Attempt } from '../progress/types';
import { effectiveCount } from './points';
import { addDays, dayKey, dayOf, fromDayKey } from './time';

/**
 * "Clients who want to check in again": spaced retrieval of items already practised (plan 3.5, evidence 7.5).
 * A small, self-written scheduler; ts-fsrs could replace it later without changing what is stored.
 */
export const INTERVALS = [1, 3, 7, 14, 30] as const;
export const REVIEW_MAX = 5;
export type Grade = 'again' | 'hard' | 'good' | 'easy';

/** 0–1 criteria: again; 2: hard; 3: good; 3 on the very first try: easy. */
export function gradeFrom(criteriaMet: number, firstTry: boolean): Grade {
  if (criteriaMet <= 1) return 'again';
  if (criteriaMet === 2) return 'hard';
  return firstTry ? 'easy' : 'good';
}

/** One check-in answer, kept in this browser only: when, and how many criteria the student ticked. Never the text. */
export interface CheckIn { itemId: string; at: string; met: number }
export interface CardState { itemId: string; step: number; grade: Grade; last: string; due: string }

function step(prev: number, g: Grade): number {
  const top = INTERVALS.length - 1;
  if (g === 'again') return 0;
  if (g === 'hard') return Math.max(prev, 0);
  if (g === 'good') return Math.min(prev + 1, top);
  return Math.min(prev + 2, top);
}

/** The schedule of every item practised, from its practice attempts and its check-ins, in time order. */
export function reviewStates(attempts: readonly Attempt[], checkIns: readonly CheckIn[]): Map<string, CardState> {
  const events = [
    ...attempts.map((a) => ({ itemId: a.itemId, at: a.createdAt, met: effectiveCount(a) })),
    ...checkIns.map((c) => ({ itemId: c.itemId, at: c.at, met: c.met })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const out = new Map<string, CardState>();
  for (const e of events) {
    const day = dayOf(e.at);
    if (!day) continue;
    const prev = out.get(e.itemId);
    const grade = gradeFrom(e.met, !prev);
    const s = step(prev?.step ?? -1, grade);
    out.set(e.itemId, { itemId: e.itemId, step: s, grade, last: day, due: dayKey(addDays(fromDayKey(day), INTERVALS[s])) });
  }
  return out;
}

/**
 * The few items to bring back today: due ones only, the longest waiting first, and the same skill never twice in a row
 * when another is available (interleaving). At most `max`; the rest simply wait, no count is shown.
 */
export function dueCheckIns(opts: { candidates: readonly { itemId: string; skill: string }[]; states: Map<string, CardState>; now: Date; max?: number }): string[] {
  const today = dayKey(opts.now);
  const pool = opts.candidates
    .flatMap((c) => { const s = opts.states.get(c.itemId); return s && s.due <= today ? [{ ...c, due: s.due }] : []; })
    .sort((a, b) => a.due.localeCompare(b.due) || a.itemId.localeCompare(b.itemId));
  const out: typeof pool = [];
  const max = opts.max ?? REVIEW_MAX;
  while (out.length < max && pool.length) {
    const prev = out[out.length - 1];
    let i = prev ? pool.findIndex((c) => c.skill !== prev.skill) : 0;
    if (i < 0) i = 0;
    out.push(pool.splice(i, 1)[0]);
  }
  return out.map((c) => c.itemId);
}
