import type { Backend } from '../auth/supabase';
import { createFakeDb } from '../test/fakeDb';
import { createFakeBackend } from '../test/fakeSupabase';
import { addAttempt, ALICE, BEA, SUP, seedCohort } from '../test/seedCohort';

/**
 * A seeded stand-in for Supabase, used only by the end-to-end build (VITE_AI_FAKE_API=true) and only when the page
 * sets sessionStorage `e2e-fake-user` to "sup-triage". It gives the supervisor page a week of practice to summarise.
 * Everything is fictional. Never part of a normal build.
 */
export const TRIAGE_BACKEND_MARKER = 'e2e-fake-triage-backend';

export function createTriageSupervisorBackend(): Backend {
  const db = createFakeDb();
  seedCohort(db);
  db.tables.audit_log!.push({ id: 'marker', note: TRIAGE_BACKEND_MARKER });
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const more = [['stu-cho', 'Cho'], ['stu-dan', 'Dan'], ['stu-eve', 'Eve'], ['stu-fay', 'Fay']] as const;
  for (const [id, name] of more) {
    db.tables.profiles!.push({ id, role: 'student', display_name: name, cohort_id: 'c1', created_at: ago(60) });
  }
  // Five students answer intake-e01 this week. Criterion 2 is ticked by one of five, criterion 3 by three of five.
  const week = [ALICE, BEA, 'stu-cho', 'stu-dan', 'stu-fay'];
  week.forEach((user, i) => {
    addAttempt(db, {
      user, item: 'intake-e01', at: ago(2),
      response: i % 2 === 0 ? `Fictional careful reply ${i} to the client.` : `虛構的回應第 ${i} 份，請多說一些。`,
      met: [true, i < 1, i < 3],
    });
  });
  // Bea: a very short reply with everything ticked (marked). Eve: last practised 30 days ago.
  addAttempt(db, { user: BEA, item: 'intake-e02', response: 'ok', met: [true, true, true], at: ago(1) });
  addAttempt(db, { user: 'stu-eve', item: 'intake-e03', response: 'Fictional older reply by Eve to the client.', at: ago(30) });
  return createFakeBackend({ userId: SUP, db }).backend;
}

/**
 * Like the one above, for the "evidence" panel: seven fictional students who practised over a month and came
 * back to some questions 1, 4 and 14 days later. Ticks improve with practice, in a fixed pattern (no randomness).
 * Only the end-to-end build uses it, when sessionStorage `e2e-fake-user` is "sup-evidence".
 */
export function createEvidenceSupervisorBackend(): Backend {
  const db = createFakeDb();
  seedCohort(db);
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const extra = ['stu-cho', 'stu-dan', 'stu-eve', 'stu-fay', 'stu-gus'];
  extra.forEach((id, i) => db.tables.profiles!.push({ id, role: 'student', display_name: `Student ${i + 1}`, cohort_id: 'c1', created_at: ago(60) }));
  const everyone = [ALICE, BEA, ...extra];
  const items = Array.from({ length: 10 }, (_, k) => `intake-e${String(k + 1).padStart(2, '0')}`);
  const reply = (u: string, it: string, tag: string) => `Fictional ${tag} reply by ${u} to ${it}, long enough to count.`;
  everyone.forEach((u, ui) => {
    items.forEach((it, k) => {
      // The nth question this student answers (by skill, 5 each) is a little better ticked than the one before.
      const nth = Math.floor(k / 2);
      const base = 25 - k;
      const first = [(ui + k) % 3 !== 0 || nth > 1, nth + ui > 2, nth + ui > 3];
      addAttempt(db, { user: u, item: it, at: ago(base), response: reply(u, it, 'first'), met: first });
      if (k < 6) {
        const gap = k % 3 === 0 ? 1 : k % 3 === 1 ? 4 : 14;
        const better = [true, ui % 3 !== 0 || k > 3, ui % 2 === 0];
        addAttempt(db, { user: u, item: it, at: ago(base - gap), response: reply(u, it, 'later'), met: better });
      }
    });
  });
  return createFakeBackend({ userId: SUP, db }).backend;
}
