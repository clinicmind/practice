export type Score = 1 | 2 | 3 | 4;
export type FeedbackStatus = 'draft' | 'released';
/** The supervisor's score and comment on one response, as the app uses it. */
export type FeedbackRow = {
  id: string;
  attemptId: string;
  score: Score | null;
  comment: string;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
  releasedAt: string | null;
};
/** none: not scored yet. edited: released, then changed again (the student sees the new text). */
export type FeedbackState = 'none' | 'draft' | 'released' | 'edited';

export const COMMENT_MAX = 2000;

export function feedbackState(row: FeedbackRow | null | undefined): FeedbackState {
  if (!row) return 'none';
  if (row.status === 'draft') return 'draft';
  return row.releasedAt !== null && row.updatedAt > row.releasedAt ? 'edited' : 'released';
}

/** A row can be released when it says something: a score, a comment, or both (the database enforces the same). */
export const canRelease = (score: Score | null, comment: string): boolean => score !== null || comment.trim().length > 0;

const iso = (v: unknown): string => new Date(String(v)).toISOString();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toFeedback(r: Record<string, any>): FeedbackRow {
  const score = [1, 2, 3, 4].includes(Number(r.score)) ? (Number(r.score) as Score) : null;
  return {
    id: String(r.id),
    attemptId: String(r.attempt_id),
    score,
    comment: typeof r.comment === 'string' ? r.comment : '',
    status: r.status === 'released' ? 'released' : 'draft',
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at ?? r.created_at),
    releasedAt: r.released_at ? iso(r.released_at) : null,
  };
}
