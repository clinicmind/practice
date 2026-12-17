import type { FeedbackRow } from '../feedback/model';
import { responseLongEnough } from '../progress/rules';
import type { Attempt } from '../progress/types';
import { isCalmModule, slugOfItem } from './calm';
import { effectiveCount } from './points';

/** A new answer written in response to a supervisor's released feedback. */
export interface Revision { feedbackId: string; attemptId: string; itemId: string; at: string }

const words = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * Revising after feedback is the heart of deliberate practice (Ericsson; Rousmaniere 2016), so it is the one act growth
 * rewards most. It counts when, after the feedback was released, the student answered the same item again with
 * different words, long enough to count, meeting at least as many criteria as the answer the feedback was on.
 * Each piece of feedback counts once, and each new answer answers one piece only. Calm modules never count.
 * Only the released rows the student can already read are used; nothing new is read or stored.
 */
export function revisionsAfterFeedback(attempts: readonly Attempt[], feedback: readonly FeedbackRow[], isCalm = isCalmModule): Revision[] {
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const sorted = [...attempts].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const used = new Set<string>();
  const out: Revision[] = [];
  const rows = [...feedback].filter((f) => f.status === 'released' && f.releasedAt).sort((a, b) => a.releasedAt!.localeCompare(b.releasedAt!));
  for (const f of rows) {
    const base = byId.get(f.attemptId);
    if (!base || isCalm(slugOfItem(base.itemId))) continue;
    const after = base.createdAt > f.releasedAt! ? base.createdAt : f.releasedAt!;
    const rev = sorted.find((r) => r.itemId === base.itemId && r.createdAt > after && !used.has(r.id)
      && responseLongEnough(r.response) && words(r.response) !== words(base.response) && effectiveCount(r) >= effectiveCount(base));
    if (!rev) continue;
    used.add(rev.id);
    out.push({ feedbackId: f.id, attemptId: rev.id, itemId: rev.itemId, at: rev.createdAt });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
