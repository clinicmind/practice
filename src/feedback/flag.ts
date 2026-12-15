/**
 * Supervisor scores and comments, and the student's "Feedback" page. OFF in the live site until the owner has applied
 * supabase/migrations/0009_attempt_feedback.sql: while this is false nothing about it renders and the new tables are
 * never requested.
 *
 * To turn it on without touching Cloudflare settings: change this one line to `true`, run `npm run check`, and push.
 * (A build can also switch it on with VITE_FEEDBACK_ENABLED=true; the end-to-end build does.)
 */
export const FEEDBACK_ENABLED = false;

/** The build-time switch. Only the exact string "true" turns it on from the build; the constant above turns it on from the source. */
export const feedbackFlag = (env: Record<string, unknown>): boolean => FEEDBACK_ENABLED || env.VITE_FEEDBACK_ENABLED === 'true';
