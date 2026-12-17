import { isDecision, type ModuleBundle, type Option } from '../content/schema';

/** What a supervisor needs to read a walkthrough answer: the situation, the question, and what the student chose or wrote. */
export type DecisionContent =
  | { found: false }
  | {
      found: true;
      /** The client's line just before the decision point, when there is one. */
      clientSaid: string | null;
      prompt: string;
      type: 'choice' | 'free';
      /** The option the student chose (a choice question). null when the option id is not in this content any more. */
      chosen: Option | null;
    };

/**
 * Finds a decision point in the reviewed walkthrough content. `found: false` when the session or the decision point is not
 * there (content that was revised after the student answered). Never throws.
 */
export function decisionContent(bundle: ModuleBundle | undefined, sessionId: string, decisionId: string, optionId?: string): DecisionContent {
  const turns = bundle?.sessions.find((s) => s.id === sessionId)?.turns;
  const i = turns ? turns.findIndex((t) => isDecision(t) && t.id === decisionId) : -1;
  const point = turns && i >= 0 ? turns[i] : undefined;
  if (!turns || !point || !isDecision(point)) return { found: false };
  const before = i > 0 ? turns[i - 1] : undefined;
  return {
    found: true,
    clientSaid: before && !isDecision(before) && before.speaker === 'client' ? before.text : null,
    prompt: point.prompt,
    type: point.type,
    chosen: point.options?.find((o) => o.id === optionId) ?? null,
  };
}
