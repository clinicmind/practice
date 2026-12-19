import type { FeedbackRow } from '../feedback/model';
import { isCalmModule, slugOfItem } from '../growth/calm';
import { revisionsAfterFeedback } from '../growth/afterFeedback';
import type { CohortAttempt } from './triage';

/** Feedback released this many days back is counted. Long enough for a student to come back to the question. */
export const USE_WINDOW_DAYS = 28;
const DAY = 86_400_000;

export type FeedbackUse = {
  released: number;
  revised: number;
  /** Students with released feedback in the window, in id order. */
  byStudent: { userId: string; released: number; revised: number }[];
};

/**
 * Whether the supervisor's feedback was used: of the practice feedback released in the last 28 days, how much was
 * followed by the same student answering that question again (the rule in growth/afterFeedback.ts, which also gives
 * the student growth points). A view of the feedback loop, not of any student. Calm modules (ethics, virtues) are
 * left out, as they are everywhere in growth.
 */
export function feedbackUse(attempts: readonly CohortAttempt[], feedback: readonly FeedbackRow[], now: Date, isCalm = isCalmModule): FeedbackUse {
  const since = new Date(now.getTime() - USE_WINDOW_DAYS * DAY).toISOString();
  const owner = new Map(attempts.map((a) => [a.id, a]));
  const rows = feedback.filter((f) => {
    const base = owner.get(f.attemptId);
    return f.status === 'released' && !!f.releasedAt && f.releasedAt >= since && !!base && !isCalm(slugOfItem(base.itemId));
  });

  const perUser = new Map<string, { attempts: CohortAttempt[]; feedback: FeedbackRow[] }>();
  for (const a of attempts) {
    const u = perUser.get(a.userId) ?? { attempts: [], feedback: [] };
    u.attempts.push(a);
    perUser.set(a.userId, u);
  }
  for (const f of rows) perUser.get(owner.get(f.attemptId)!.userId)!.feedback.push(f);

  const byStudent: FeedbackUse['byStudent'] = [];
  for (const [userId, u] of perUser) {
    if (u.feedback.length === 0) continue;
    const revised = revisionsAfterFeedback(u.attempts, u.feedback, isCalm).length;
    byStudent.push({ userId, released: u.feedback.length, revised });
  }
  byStudent.sort((a, b) => a.userId.localeCompare(b.userId));
  return {
    released: byStudent.reduce((s, x) => s + x.released, 0),
    revised: byStudent.reduce((s, x) => s + x.revised, 0),
    byStudent,
  };
}
