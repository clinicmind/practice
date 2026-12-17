export type Score = 1 | 2 | 3 | 4;
export type FeedbackStatus = 'draft' | 'released';
/** What a score and a comment are, whichever response they are about. */
export type FeedbackCore = {
  id: string;
  score: Score | null;
  comment: string;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
  releasedAt: string | null;
};
/** The supervisor's score and comment on one practice response, as the app uses it. */
export type FeedbackRow = FeedbackCore & { attemptId: string };
/** The same, on one walkthrough answer. `decisionRowId` is the id of the saved answer (the `decisions` row), not the decision point's code. */
export type DecisionFeedbackRow = FeedbackCore & { decisionRowId: string };
/** none: not scored yet. edited: released, then changed again (the student sees the new text). */
export type FeedbackState = 'none' | 'draft' | 'released' | 'edited';

export const COMMENT_MAX = 2000;

export function feedbackState(row: FeedbackCore | null | undefined): FeedbackState {
  if (!row) return 'none';
  if (row.status === 'draft') return 'draft';
  return row.releasedAt !== null && row.updatedAt > row.releasedAt ? 'edited' : 'released';
}

/** A row can be released when it says something: a score, a comment, or both (the database enforces the same). */
export const canRelease = (score: Score | null, comment: string): boolean => score !== null || comment.trim().length > 0;

const iso = (v: unknown): string => new Date(String(v)).toISOString();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toCore(r: Record<string, any>): FeedbackCore {
  const score = [1, 2, 3, 4].includes(Number(r.score)) ? (Number(r.score) as Score) : null;
  return {
    id: String(r.id),
    score,
    comment: typeof r.comment === 'string' ? r.comment : '',
    status: r.status === 'released' ? 'released' : 'draft',
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at ?? r.created_at),
    releasedAt: r.released_at ? iso(r.released_at) : null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toFeedback = (r: Record<string, any>): FeedbackRow => ({ ...toCore(r), attemptId: String(r.attempt_id) });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toDecisionFeedback = (r: Record<string, any>): DecisionFeedbackRow => ({ ...toCore(r), decisionRowId: String(r.decision_id) });
