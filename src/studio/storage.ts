import { isCyclePart, isP, type CyclePart, type P, type StudioCase } from './types';

/**
 * A copy of the student's studio work, kept only when they press "save a copy on this device", and only here:
 * never sent to Supabase or to the supervisor. One entry per case; the whole value is versioned.
 */
export const STUDIO_KEY = 'cm.practice.studio.v1';
/** Per case. A full, careful answer is a few thousand characters; this leaves room and stops runaway pastes. */
export const MAX_COPY_CHARS = 20_000;
const MAX_FIELD = 4_000;

export interface GoalWork { text: string; part: CyclePart | ''; intervention: string; rationale: string }
export interface Work {
  problems: string[];
  risk: { risk: string; protective: string; safety: string };
  /** fact id → the P the student chose */
  sort: Record<string, P>;
  own: { text: string; p: P }[];
  mechanism: string;
  disconfirm: string;
  culture: string;
  cultureEffect: string;
  opening: string;
  goals: GoalWork[];
  measure: string;
  behaviour: string;
  review: string;
  revisedLine: string;
  revisedGoal: string;
  checks: boolean[];
}
export const PROBLEM_SLOTS = 4;
export const GOAL_SLOTS = 3;
export const OWN_FACTS_MAX = 12;

export function emptyWork(_c?: Pick<StudioCase, 'id'>): Work {
  return {
    problems: Array.from({ length: PROBLEM_SLOTS }, () => ''),
    risk: { risk: '', protective: '', safety: '' },
    sort: {},
    own: [],
    mechanism: '', disconfirm: '', culture: '', cultureEffect: '', opening: '',
    goals: Array.from({ length: GOAL_SLOTS }, () => ({ text: '', part: '' as const, intervention: '', rationale: '' })),
    measure: '', behaviour: '', review: '', revisedLine: '', revisedGoal: '',
    checks: [],
  };
}

interface Stored { version: 1; cases: Record<string, { savedAt: string; work: Work }> }

const str = (v: unknown): string => (typeof v === 'string' ? v.slice(0, MAX_FIELD) : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Whatever was stored, read back into the current shape: unknown or broken parts become empty, never a crash. */
export function cleanWork(raw: unknown): Work {
  const w = obj(raw);
  const base = emptyWork();
  const problems = Array.isArray(w.problems) ? w.problems : [];
  const goals = Array.isArray(w.goals) ? w.goals : [];
  const risk = obj(w.risk);
  const sort: Record<string, P> = {};
  for (const [k, v] of Object.entries(obj(w.sort))) if (isP(v)) sort[k] = v;
  return {
    ...base,
    problems: base.problems.map((_, i) => str(problems[i])),
    risk: { risk: str(risk.risk), protective: str(risk.protective), safety: str(risk.safety) },
    sort,
    own: (Array.isArray(w.own) ? w.own : []).slice(0, OWN_FACTS_MAX).flatMap((o) => {
      const r = obj(o);
      return isP(r.p) && str(r.text).trim() ? [{ text: str(r.text), p: r.p }] : [];
    }),
    mechanism: str(w.mechanism), disconfirm: str(w.disconfirm), culture: str(w.culture), cultureEffect: str(w.cultureEffect),
    opening: str(w.opening), measure: str(w.measure), behaviour: str(w.behaviour), review: str(w.review),
    revisedLine: str(w.revisedLine), revisedGoal: str(w.revisedGoal),
    goals: base.goals.map((_, i) => {
      const g = obj(goals[i]);
      return { text: str(g.text), part: isCyclePart(g.part) ? g.part : '', intervention: str(g.intervention), rationale: str(g.rationale) };
    }),
    checks: (Array.isArray(w.checks) ? w.checks : []).slice(0, 12).map((c) => c === true),
  };
}

function read(storage: Storage): Stored | null {
  try {
    const raw = storage.getItem(STUDIO_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as unknown;
    const o = obj(v);
    if (o.version !== 1) return null;
    return { version: 1, cases: obj(o.cases) as Stored['cases'] };
  } catch {
    return null;
  }
}

export function loadCopy(storage: Storage, caseId: string): { savedAt: string; work: Work } | null {
  const entry = obj(read(storage)?.cases[caseId]);
  if (typeof entry.savedAt !== 'string' || !entry.work) return null;
  return { savedAt: entry.savedAt, work: cleanWork(entry.work) };
}

export type SaveResult = 'saved' | 'tooBig' | 'error';

export function saveCopy(storage: Storage, caseId: string, work: Work, now: Date = new Date()): SaveResult {
  const clean = cleanWork(work);
  if (JSON.stringify(work).length > MAX_COPY_CHARS || JSON.stringify(clean).length > MAX_COPY_CHARS) return 'tooBig';
  try {
    const all = read(storage) ?? { version: 1 as const, cases: {} };
    all.cases[caseId] = { savedAt: now.toISOString(), work: clean };
    storage.setItem(STUDIO_KEY, JSON.stringify(all));
    return 'saved';
  } catch {
    return 'error';
  }
}

export function deleteCopy(storage: Storage, caseId: string): void {
  try {
    const all = read(storage);
    if (!all) { storage.removeItem(STUDIO_KEY); return; }
    delete all.cases[caseId];
    if (Object.keys(all.cases).length === 0) storage.removeItem(STUDIO_KEY);
    else storage.setItem(STUDIO_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: there is nothing we can delete.
  }
}
