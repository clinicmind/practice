import type { Backend } from '../auth/supabase';
import { fetchAll, run, type Result, type Row } from '../progress/cloud';
import { canRelease, toDecisionFeedback, toFeedback, type DecisionFeedbackRow, type FeedbackCore, type FeedbackRow, type Score } from './model';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ordered = (q: any, ...cols: string[]) => cols.reduce((acc, c) => acc.order(c, { ascending: true }), q);

export type FeedbackInput = { score: Score | null; comment: string };

/**
 * What the supervisor screens read and write. Row level security decides which rows exist for this account; nothing here
 * checks who may do what. Never logs or throws response text or comment text.
 */
export function createSupervisorFeedbackApi(client: Backend, supervisorId: string) {
  const all = <T,>(map: (r: Row) => T, build: (q: any) => any = (q) => q) => // eslint-disable-line @typescript-eslint/no-explicit-any
    fetchAll((from, to) => build(client.from('attempt_feedback').select('*')).range(from, to) as PromiseLike<Result>).then((rows) => rows.map(map));

  async function releaseIn(table: 'attempt_feedback' | 'decision_feedback', rows: FeedbackCore[]): Promise<{ released: number; skipped: number }> {
    const drafts = rows.filter((r) => r.status === 'draft');
    const ready = drafts.filter((r) => canRelease(r.score, r.comment));
    for (let i = 0; i < ready.length; i += 100) {
      const ids = ready.slice(i, i + 100).map((r) => r.id);
      await run(() => client.from(table).update({ status: 'released' }).in('id', ids).eq('status', 'draft') as unknown as PromiseLike<Result>);
    }
    return { released: ready.length, skipped: drafts.length - ready.length };
  }

  return {
    /** Every score and comment of every student this supervisor can see (drafts included). */
    listFeedback(): Promise<FeedbackRow[]> {
      return all(toFeedback, (q) => ordered(q, 'created_at', 'id'));
    },

    /** Ids only, for the "waiting to be scored" counts: which response belongs to which student. */
    async listAttemptRefs(): Promise<{ id: string; userId: string }[]> {
      const rows = await fetchAll((from, to) => ordered(client.from('attempts').select('id, user_id'), 'created_at', 'id').range(from, to) as PromiseLike<Result>);
      return rows.map((r) => ({ id: String(r.id), userId: String(r.user_id) }));
    },

    /**
     * Save a draft, or release. A row that is already released stays released: saving it again changes what the student sees.
     * `existing` is the row the screen is showing, if any; without it the first save inserts one.
     */
    async saveFeedback(attemptId: string, input: FeedbackInput, release: boolean, existing: FeedbackRow | null): Promise<FeedbackRow> {
      const comment = input.comment.trim();
      if (release && !canRelease(input.score, comment)) throw new Error('nothing to release');
      const status = release || existing?.status === 'released' ? 'released' : 'draft';
      const row = existing
        ? await run(() => client.from('attempt_feedback').update({ score: input.score, comment, status }).eq('id', existing.id).select().single() as unknown as PromiseLike<Result>)
        : await run(() => client.from('attempt_feedback').insert({ attempt_id: attemptId, author_id: supervisorId, score: input.score, comment, status }).select().single() as unknown as PromiseLike<Result>);
      return toFeedback(row as Row);
    },

    /** Every score and comment on every walkthrough answer this supervisor can see (drafts included). */
    async listDecisionFeedback(): Promise<DecisionFeedbackRow[]> {
      const rows = await fetchAll((from, to) => ordered(client.from('decision_feedback').select('*'), 'created_at', 'id').range(from, to) as PromiseLike<Result>);
      return rows.map(toDecisionFeedback);
    },

    /** Ids only: which saved walkthrough answer belongs to which student, for the "waiting to be scored" counts. */
    async listDecisionRefs(): Promise<{ id: string; userId: string }[]> {
      const rows = await fetchAll((from, to) => ordered(client.from('decisions').select('id, user_id'), 'created_at', 'id').range(from, to) as PromiseLike<Result>);
      return rows.map((r) => ({ id: String(r.id), userId: String(r.user_id) }));
    },

    /** Same as saveFeedback, for one walkthrough answer (`decisionRowId` is the id of the saved answer). */
    async saveDecisionFeedback(decisionRowId: string, input: FeedbackInput, release: boolean, existing: DecisionFeedbackRow | null): Promise<DecisionFeedbackRow> {
      const comment = input.comment.trim();
      if (release && !canRelease(input.score, comment)) throw new Error('nothing to release');
      const status = release || existing?.status === 'released' ? 'released' : 'draft';
      const row = existing
        ? await run(() => client.from('decision_feedback').update({ score: input.score, comment, status }).eq('id', existing.id).select().single() as unknown as PromiseLike<Result>)
        : await run(() => client.from('decision_feedback').insert({ decision_id: decisionRowId, author_id: supervisorId, score: input.score, comment, status }).select().single() as unknown as PromiseLike<Result>);
      return toDecisionFeedback(row as Row);
    },

    /** Same as releaseDrafts, for walkthrough answers. */
    releaseDecisionDrafts(rows: DecisionFeedbackRow[]): Promise<{ released: number; skipped: number }> {
      return releaseIn('decision_feedback', rows);
    },

    /**
     * Release every draft of these rows that says something. Empty drafts stay drafts (the database would refuse them).
     * Returns how many were released and how many were left alone.
     */
    releaseDrafts(rows: FeedbackRow[]): Promise<{ released: number; skipped: number }> {
      return releaseIn('attempt_feedback', rows);
    },
  };
}
export type SupervisorFeedbackApi = ReturnType<typeof createSupervisorFeedbackApi>;

/** What the student screens read: released feedback on their own responses. RLS never returns a draft; the filter says so out loud. */
export function createStudentFeedbackApi(client: Backend) {
  return {
    async listReleased(): Promise<FeedbackRow[]> {
      const rows = await fetchAll((from, to) =>
        ordered(client.from('attempt_feedback').select('*').eq('status', 'released'), 'created_at', 'id').range(from, to) as PromiseLike<Result>,
      );
      return rows.map(toFeedback);
    },
    /** The same for walkthrough answers. */
    async listReleasedDecisions(): Promise<DecisionFeedbackRow[]> {
      const rows = await fetchAll((from, to) =>
        ordered(client.from('decision_feedback').select('*').eq('status', 'released'), 'created_at', 'id').range(from, to) as PromiseLike<Result>,
      );
      return rows.map(toDecisionFeedback);
    },
  };
}
export type StudentFeedbackApi = ReturnType<typeof createStudentFeedbackApi>;
