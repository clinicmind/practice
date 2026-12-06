import { z } from 'zod';
import { isDecision, type DecisionPoint, type ModuleBundle, type Option } from '../content/schema';

/** Questions per round. A module with fewer usable decision points draws what it has. */
export const COMPARE_COUNT = 5;
export const COMPARE_KEY = 'cm.compare.v1';

export interface ComparePair {
  sessionId: string;
  decisionId: string;
  strongId: string;
  otherId: string;
  otherFit: 'weak' | 'workable';
}

export interface CompareOption { id: string; text: string; note: string; fit: Option['fit'] }
export interface CompareQuestion {
  /** `<session id>/<decision id>`: the same in every language. */
  key: string;
  sessionId: string;
  decisionId: string;
  /** The decision point's situation line. Not the walkthrough's rationale or model response. */
  prompt: string;
  /** The last thing the client said before the decision point, when there is one. */
  clientLine?: string;
  /** Two options, in random order: one strong, one weak (or workable when the decision point has no weak). */
  options: [CompareOption, CompareOption];
}

type Rng = () => number;
interface Usable { sessionId: string; decision: DecisionPoint; clientLine?: string; strong: Option[]; others: Option[]; otherFit: 'weak' | 'workable' }

/** Choice decision points with a strong option and a weak one (or a workable one when none is weak). */
function usable(bundle: ModuleBundle): Usable[] {
  const out: Usable[] = [];
  for (const s of bundle.sessions) {
    let clientLine: string | undefined;
    for (const t of s.turns) {
      if (!isDecision(t)) { if (t.speaker === 'client') clientLine = t.text; continue; }
      if (t.type !== 'choice' || !t.options) continue;
      const strong = t.options.filter((o) => o.fit === 'strong');
      const weak = t.options.filter((o) => o.fit === 'weak');
      const workable = t.options.filter((o) => o.fit === 'workable');
      const others = weak.length ? weak : workable;
      if (!strong.length || !others.length) continue;
      out.push({ sessionId: s.id, decision: t, clientLine, strong, others, otherFit: weak.length ? 'weak' : 'workable' });
    }
  }
  return out;
}

export function candidatePairs(bundle: ModuleBundle): ComparePair[] {
  return usable(bundle).map((u) => ({
    sessionId: u.sessionId, decisionId: u.decision.id, strongId: u.strong[0].id, otherId: u.others[0].id, otherFit: u.otherFit,
  }));
}

function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pick = <T,>(xs: readonly T[], rng: Rng): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))];
const view = (o: Option): CompareOption => ({ id: o.id, text: o.text, note: o.note, fit: o.fit });

/** Draw a fresh round. The random source reads only structure (ids and fits), so both languages draw the same questions. */
export function drawQuestions(bundle: ModuleBundle, rng: Rng = Math.random, count = COMPARE_COUNT): CompareQuestion[] {
  return shuffle(usable(bundle), rng).slice(0, count).map((u) => {
    const pair = shuffle([view(pick(u.strong, rng)), view(pick(u.others, rng))], rng) as [CompareOption, CompareOption];
    return {
      key: `${u.sessionId}/${u.decision.id}`, sessionId: u.sessionId, decisionId: u.decision.id,
      prompt: u.decision.prompt, clientLine: u.clientLine, options: pair,
    };
  });
}

/* ---- Results: this browser only. Nothing here is read by the pass rules. ---- */
export interface CompareResult { correct: number; total: number; at: string }
const ResultSchema = z.object({ correct: z.number().int().min(0), total: z.number().int().min(1), at: z.string() });

export function loadCompareResults(storage: Storage = globalThis.localStorage): Record<string, CompareResult> {
  try {
    const raw = storage.getItem(COMPARE_KEY);
    if (!raw) return {};
    const obj = z.record(z.unknown()).parse(JSON.parse(raw));
    const out: Record<string, CompareResult> = {};
    for (const [k, v] of Object.entries(obj)) { const r = ResultSchema.safeParse(v); if (r.success && r.data.correct <= r.data.total) out[k] = r.data; }
    return out;
  } catch { return {}; }
}

/** `moduleKey` is `<stage>/<slug>`. The latest result replaces the earlier one. Best effort. */
export function saveCompareResult(moduleKey: string, result: CompareResult, storage: Storage = globalThis.localStorage): void {
  try { storage.setItem(COMPARE_KEY, JSON.stringify({ ...loadCompareResults(storage), [moduleKey]: result })); } catch { /* the round itself still worked */ }
}
