// @vitest-environment node
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createDb, type Client, type TestDb } from './harness';

// Migration 0010: what growth features are used, and how long an answer took. Never what anyone wrote.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S1 = id(1), A = id(11), B = id(12);
const C1 = id(101);

let db: TestDb;
let admin: Client;
const as = (u: string | null) => db.as(u);
const rows = async (c: Client, sql: string, p?: unknown[]) => (await c.query(sql, p)).rows;
const denied = async (p: Promise<unknown>) => { await expect(p).rejects.toThrow(); };
const add = (u: string | null, kind: string, item: string | null = null, label: string | null = null, value: number | null = null) =>
  as(u).query(`insert into practice_events (kind, item_id, label, value) values ($1,$2,$3,$4)`, [kind, item, label, value]);

beforeAll(async () => {
  db = await createDb();
  admin = db.admin;
  for (const u of [S1, A, B]) await admin.query(`insert into auth.users (id) values ($1)`, [u]);
  await admin.query(`insert into profiles (id, role, display_name) values ($1,'supervisor','S1')`, [S1]);
  await admin.query(`insert into cohorts (id, name, supervisor_id, invite_code, term_end) values ($1,'C1',$2,'AAAAAAAAAA',current_date+30)`, [C1, S1]);
  await admin.query(`insert into profiles (id, role, display_name, cohort_id) values ($1,'student','A',$3),($2,'student','B',$3)`, [A, B, C1]);
});
afterAll(() => db.close());

describe('practice_events', () => {
  test('a student records an event as themself; the row is stamped with their id and the time', async () => {
    await add(A, 'answer_timed', 'intake-e01', null, 95);
    await add(A, 'growth_view');
    await add(A, 'badge_earned', null, 'used-feedback');
    const mine = await rows(as(A), `select user_id, kind, item_id, label, value, created_at from practice_events order by kind`);
    expect(mine.map((r) => r.kind)).toEqual(['answer_timed', 'badge_earned', 'growth_view']);
    expect(mine.every((r) => r.user_id === A && r.created_at)).toBe(true);
  });

  test('cannot write as someone else, set the time, or choose the id', async () => {
    await denied(as(A).query(`insert into practice_events (user_id, kind) values ($1,'growth_view')`, [B]));
    await denied(as(A).query(`insert into practice_events (kind, created_at) values ('growth_view', now() - interval '9 days')`));
    await denied(as(A).query(`insert into practice_events (id, kind) values ($1,'growth_view')`, [id(900)]));
  });

  test('only known kinds, short codes and a bounded number: no free text can be stored', async () => {
    await denied(add(A, 'diary'));
    await denied(add(A, 'answer_timed', 'Client said she wants to die', null, 10));
    await denied(add(A, 'badge_earned', null, 'I felt anxious today'));
    await denied(add(A, 'answer_timed', 'intake-e01', null, -1));
    await denied(add(A, 'answer_timed', 'intake-e01', null, 3601));
    await denied(add(A, 'growth_view', null, 'x'.repeat(41)));
  });

  test('a student sees only their own events; the supervisor, other students and anon see none', async () => {
    await add(B, 'growth_view');
    expect((await rows(as(B), `select user_id from practice_events`)).every((r) => r.user_id === B)).toBe(true);
    expect(await rows(as(S1), `select * from practice_events`)).toEqual([]);
    await denied(rows(as(null), `select * from practice_events`));
    await denied(add(null, 'growth_view'));
  });

  test('no one changes or deletes an event from the browser', async () => {
    await as(A).query(`update practice_events set value = 1`).then(() => {}, () => {});
    await as(A).query(`delete from practice_events`).then(() => {}, () => {});
    expect((await rows(admin, `select count(*)::int as n from practice_events where user_id = $1`, [A]))[0].n).toBe(3);
    expect((await rows(admin, `select value from practice_events where kind = 'answer_timed'`))[0].value).toBe(95);
  });

  test('deleting the account deletes its events', async () => {
    await admin.query(`delete from profiles where id = $1`, [B]);
    await admin.query(`delete from auth.users where id = $1`, [B]);
    expect((await rows(admin, `select count(*)::int as n from practice_events where user_id = $1`, [B]))[0].n).toBe(0);
  });
});
