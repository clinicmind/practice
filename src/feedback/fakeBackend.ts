import type { Backend } from '../auth/supabase';
import { createFakeDb } from '../test/fakeDb';
import { createFakeBackend } from '../test/fakeSupabase';
import { addAttempt, ALICE, BEA, SUP, seedCohort } from '../test/seedCohort';

/**
 * A seeded stand-in for Supabase, used only by the end-to-end build with VITE_FEEDBACK_FAKE_API=true, and only when the page
 * sets sessionStorage `e2e-fake-user` to "fb-sup" (a supervisor) or "fb-student" (Bea, a student). It lets the scoring and
 * feedback screens be driven in a real browser. All names and text are fictional. Never part of a normal build.
 * The data lives in the page, so a test must move around with links, not reload, to keep what it saved.
 */
export const FEEDBACK_FAKE_MARKER = 'e2e-fake-feedback-backend';

export function createFeedbackFakeBackend(kind: 'fb-sup' | 'fb-student'): Backend {
  const db = createFakeDb();
  seedCohort(db);
  db.tables.audit_log!.push({ id: 'marker', note: FEEDBACK_FAKE_MARKER });
  const day = (d: number) => new Date(Date.UTC(2026, 11, d, 9)).toISOString();
  addAttempt(db, { user: BEA, item: 'intake-e01', response: '測試回應 AAA。這是一段足夠長的回應內容。', met: [true, false, true], at: day(1) });
  addAttempt(db, { user: BEA, item: 'intake-e02', response: 'Test response BBB, long enough to count as written.', met: [true, true, true], at: day(2) });
  addAttempt(db, { user: BEA, item: 'intake-e03', response: 'Test response CCC, long enough to count as written.', met: [false, false, true], at: day(3) });
  const [a1, a2, a3] = db.tables.attempts!.filter((a) => a.user_id === BEA).map((a) => String(a.id));
  const row = (attempt: string, o: Record<string, unknown>) => db.tables.attempt_feedback!.push({
    id: `fb-${attempt}`, attempt_id: attempt, author_id: SUP, score: 3, comment: '', status: 'released',
    created_at: day(4), updated_at: day(4), released_at: day(4), ...o,
  });
  row(a1!, { score: 3, comment: '測試留言 AAA。你問得很開放。' });
  row(a2!, { status: 'draft', released_at: null, score: 2, comment: 'Draft comment BBB (the student must not see this).' });
  if (kind === 'fb-sup') row(a3!, { status: 'released', score: 4, comment: 'Test comment CCC.', updated_at: day(6) }); // released, then edited
  // Bea's two answers in the intake walkthrough (the first is a choice, the second her own words). The first has released
  // feedback; the second only a draft, which the student must not see.
  const answer = (id: string, o: Record<string, unknown>) => db.tables.decisions!.push({ id, user_id: BEA, client_id: id, session_id: 'intake-s1', created_at: day(5), ...o });
  answer('dec-bea-1', { decision_id: 'd1', option_id: 'b', response: null });
  answer('dec-bea-2', { decision_id: 'd2', option_id: null, response: '測試走讀作答 FFF。我想先聽她說完。' });
  const decisionRow = (decision: string, o: Record<string, unknown>) => db.tables.decision_feedback!.push({
    id: `dfb-${decision}`, decision_id: decision, author_id: SUP, score: 3, comment: '', status: 'released',
    created_at: day(6), updated_at: day(6), released_at: day(6), ...o,
  });
  decisionRow('dec-bea-1', { score: 3, comment: '測試走讀留言 DDD。這個選擇有看見她的不安。' });
  decisionRow('dec-bea-2', { status: 'draft', released_at: null, score: 2, comment: 'Draft walkthrough comment EEE (the student must not see this).' });
  void ALICE;
  return createFakeBackend({
    userId: kind === 'fb-sup' ? SUP : BEA,
    ...(kind === 'fb-student' && { profile: { id: BEA, role: 'student' as const, display_name: 'Bea', cohort_id: 'c1' } }),
    db,
  }).backend;
}
