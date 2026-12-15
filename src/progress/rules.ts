import { LEVELS, isDecision, type Drill, type Level, type Session } from '../content/schema';
import type { Attempt, Decision } from './types';

/** Shortest response that counts: 20 characters, or 12 when the response is mostly Chinese. */
export const MIN_RESPONSE = 20;
export const MIN_RESPONSE_ZH = 12;
export const MIN_CRITERIA = 2;
export const PASS_THRESHOLD = 8;

const NOT_COUNTED = /[\s\p{P}]/u;
const HAN = /\p{Script=Han}/u;

/** Letters and characters only: spaces, line breaks and punctuation (any script) are not counted. */
export function countResponseChars(text: string): number {
  let n = 0;
  for (const ch of text) if (!NOT_COUNTED.test(ch)) n++;
  return n;
}

/** True when more than half of the counted characters are Chinese characters. */
export function isChineseResponse(text: string): boolean {
  let all = 0;
  let han = 0;
  for (const ch of text) {
    if (NOT_COUNTED.test(ch)) continue;
    all++;
    if (HAN.test(ch)) han++;
  }
  return all > 0 && han * 2 > all;
}

/**
 * One measure of "long enough", used for passing and for the supervisor's "very short" flag.
 * Latin-script responses: the trimmed length, as it has always been.
 * Mostly Chinese responses: `zhMin` characters, not counting spaces and punctuation.
 * A response that was long enough under the old rule (trimmed length >= `latinMin`) always stays long enough,
 * so progress already earned is never lost.
 */
export function responseLengthAtLeast(text: string, latinMin: number, zhMin: number): boolean {
  if (text.trim().length >= latinMin) return true;
  return isChineseResponse(text) && countResponseChars(text) >= zhMin;
}

export const responseLongEnough = (text: string): boolean => responseLengthAtLeast(text, MIN_RESPONSE, MIN_RESPONSE_ZH);

/** Latest attempt wins (by createdAt; ties resolved by list order). */
function latest(attempts: Attempt[], itemId: string): Attempt | undefined {
  let best: Attempt | undefined;
  for (const a of attempts) {
    if (a.itemId !== itemId) continue;
    if (!best || a.createdAt >= best.createdAt) best = a;
  }
  return best;
}

export function itemMet(attempts: Attempt[], itemId: string): boolean {
  const a = latest(attempts, itemId);
  if (!a) return false;
  return (
    a.criteriaMet.filter(Boolean).length >= MIN_CRITERIA && responseLongEnough(a.response)
  );
}

export function levelPassed(attempts: Attempt[], drills: Drill[], level: Level): boolean {
  const met = drills.filter((d) => d.level === level && itemMet(attempts, d.id)).length;
  return met >= PASS_THRESHOLD;
}

/** `granted` are levels a supervisor opened by hand; they are added to what was earned. */
export function unlockedLevels(attempts: Attempt[], drills: Drill[], granted: Level[] = []): Level[] {
  const earned: Level[] = [LEVELS[0]];
  for (let i = 1; i < LEVELS.length; i++) {
    if (!levelPassed(attempts, drills, LEVELS[i - 1])) break;
    earned.push(LEVELS[i]);
  }
  return LEVELS.filter((lv) => earned.includes(lv) || granted.includes(lv));
}

export function walkthroughDone(decisions: Decision[], sessions: Session[]): boolean {
  return sessions.every((s) =>
    s.turns
      .filter(isDecision)
      .every((d) => decisions.some((x) => x.sessionId === s.id && x.decisionId === d.id)),
  );
}

/**
 * Modules open in course order: each needs the walkthrough of the module before it.
 * A `standalone` module (such as clinical ethics) is always open and is not a link in that chain,
 * so finishing it unlocks nothing and leaving it unfinished locks nothing.
 */
export function unlockedModules(
  decisions: Decision[],
  modules: { slug: string; sessions: Session[]; standalone?: boolean }[],
): string[] {
  const out: string[] = [];
  let prev: { sessions: Session[] } | undefined;
  let open = true;
  for (const m of modules) {
    if (m.standalone) { out.push(m.slug); continue; }
    if (prev && !walkthroughDone(decisions, prev.sessions)) open = false;
    if (!open) continue;
    out.push(m.slug);
    prev = m;
  }
  return out;
}

/**
 * Reviewed modules a student can see, in course order. The chain stops at the first unreviewed module,
 * but an unreviewed standalone module is only left out, because nothing after it depends on it.
 */
export function reviewedPrefix<M extends { reviewed: boolean; standalone?: boolean }>(modules: readonly M[]): M[] {
  const out: M[] = [];
  for (const m of modules) {
    if (m.reviewed) { out.push(m); continue; }
    if (m.standalone) continue;
    break;
  }
  return out;
}

/** The chained module before position `i` (standalone modules are skipped), or undefined at the start. */
export function previousInChain<M extends { standalone?: boolean }>(modules: readonly M[], i: number): M | undefined {
  for (let j = i - 1; j >= 0; j--) if (!modules[j].standalone) return modules[j];
  return undefined;
}
