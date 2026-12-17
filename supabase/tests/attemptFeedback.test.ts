// @vitest-environment node
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createDb, type Client, type TestDb } from './harness';

// Migration 0009: supervisor scores and comments. All names and text are fictional.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S1 = id(1), S2 = id(2), A = id(11), B = id(12), X = id(21);
const C1 = id(101), C2 = id(102);
const ATT_A = id(201), ATT_B = id(202), ATT_X = id(203);
const DEC_A = id(301), DEC_X = id(302), DEC_B = id(303);

let db: TestDb;
let admin: Client;
const as = (u: string | null) => db.as(u);
const rows = async (c: Client, sql: string, p?: unknown[]) => (await c.query(sql, p)).rows;
const denied = async (p: Promise<unknown>) => { await expect(p).rejects.toThrow(); };
const reset = async () => { await admin.query(`delete from attempt_feedback`); await admin.query(`delete from decision_feedback`); await admin.query(`delete from audit_log`); };
const put = (author: string, attempt: string, status = 'draft', score: number | null = 3, comment = 'Test comment AAA') =>
  as(author).query(`insert into attempt_feedback (attempt_id, author_id, score, comment, status) values ($1,$2,$3,$4,$5) returning id`, [attempt, author, score, comment, status]);

beforeAll(async () => {
  db = await createDb();
  admin = db.admin;
  for (const u of [S1, S2, A, B, X]) await admin.query(`insert into auth.users (id) values ($1)`, [u]);
  await admin.query(`insert into profiles (id, role, display_name) values ($1,'supervisor','S1'),($2,'supervisor','S2')`, [S1, S2]);
  await admin.query(
    `insert into cohorts (id, name, supervisor_id, invite_code, term_end) values ($1,'C1',$3,'AAAAAAAAAA',current_date+30),($2,'C2',$4,'BBBBBBBBBB',current_date+30)`,
    [C1, C2, S1, S2],
  );
  await admin.query(
    `insert into profiles (id, role, display_name, cohort_id) values ($1,'student','A',$4),($2,'student','B',$4),($3,'student','X',$5)`,
    [A, B, X, C1, C2],
  );
  for (const [aid, uid] of [[ATT_A, A], [ATT_B, B], [ATT_X, X]] as const) {
    await admin.query(
      `insert into attempts (id, user_id, client_id, item_id, response, criteria_met) values ($1,$2,$3,'intake-e01','測試回應 AAA','{true,false,true}')`,
      [aid, uid, aid],
    );
  }
  for (const [did, uid] of [[DEC_A, A], [DEC_X, X], [DEC_B, B]] as const) {
    await admin.query(
      `insert into decisions (id, user_id, client_id, session_id, decision_id, response) values ($1,$2,$3,'intake-s1','d1','測試回應 BBB')`,
      [did, uid, did],
    );
  }
});
afterAll(() => db.close());

describe('attempt_feedback: schema', () => {
  test('score is 1 to 4 or null; comment at most 2000; status draft or released', async () => {
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id, score) values ($1,$2,0)`, [ATT_A, S1]));
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id, score) values ($1,$2,5)`, [ATT_A, S1]));
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id, comment) values ($1,$2,repeat('x',2001))`, [ATT_A, S1]));
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id, status) values ($1,$2,'published')`, [ATT_A, S1]));
    await admin.query(`insert into attempt_feedback (attempt_id, author_id, comment) values ($1,$2,repeat('x',2000))`, [ATT_A, S1]);
    await reset();
  });
  test('a defaults row is a draft with no score and an empty comment', async () => {
    await admin.query(`insert into attempt_feedback (attempt_id, author_id) values ($1,$2)`, [ATT_A, S1]);
    expect(await rows(admin, `select score, comment, status, released_at from attempt_feedback`)).toEqual([{ score: null, comment: '', status: 'draft', released_at: null }]);
    await reset();
  });
  test('there is one feedback row per response', async () => {
    await admin.query(`insert into attempt_feedback (attempt_id, author_id) values ($1,$2)`, [ATT_A, S1]);
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id) values ($1,$2)`, [ATT_A, S1]));
    await reset();
  });
  test('a release needs a score or a comment', async () => {
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id, status) values ($1,$2,'released')`, [ATT_A, S1]));
    await denied(admin.query(`insert into attempt_feedback (attempt_id, author_id, status, comment) values ($1,$2,'released','   ')`, [ATT_A, S1]));
    await admin.query(`insert into attempt_feedback (attempt_id, author_id, status, score) values ($1,$2,'released',2)`, [ATT_A, S1]);
    await reset();
  });
  test('deleting the response deletes its feedback', async () => {
    await admin.query(`insert into attempts (id, user_id, client_id, item_id, response, criteria_met) values ($1,$2,$1,'intake-e02','測試回應','{true,true,true}')`, [id(250), A]);
    await admin.query(`insert into attempt_feedback (attempt_id, author_id) values ($1,$2)`, [id(250), S1]);
    await admin.query(`delete from attempts where id = $1`, [id(250)]);
    expect(await rows(admin, `select 1 from attempt_feedback`)).toEqual([]);
  });
});

describe('attempt_feedback: the supervisor of the cohort', () => {
  test('can write a draft and a release for their own student, and read both', async () => {
    await put(S1, ATT_A, 'draft');
    await put(S1, ATT_B, 'released', 4);
    expect((await rows(as(S1), `select attempt_id, status from attempt_feedback order by attempt_id`))).toEqual([
      { attempt_id: ATT_A, status: 'draft' }, { attempt_id: ATT_B, status: 'released' },
    ]);
    await reset();
  });
  test('cannot write for a student of another cohort', async () => {
    await denied(put(S1, ATT_X));
    await denied(put(S2, ATT_A));
  });
  test('cannot sign as somebody else', async () => {
    await denied(as(S1).query(`insert into attempt_feedback (attempt_id, author_id) values ($1,$2)`, [ATT_A, S2]));
  });
  test('can edit after release; updated_at moves, released_at stays', async () => {
    await put(S1, ATT_A, 'released', 2, 'Test comment AAA');
    const before = (await rows(admin, `select updated_at, released_at from attempt_feedback`))[0]!;
    await new Promise((r) => setTimeout(r, 15));
    await as(S1).query(`update attempt_feedback set score = 3, comment = 'Test comment CCC' where attempt_id = $1`, [ATT_A]);
    const after = (await rows(admin, `select score, comment, status, updated_at, released_at from attempt_feedback`))[0]!;
    expect(after.score).toBe(3);
    expect(after.comment).toBe('Test comment CCC');
    expect(after.status).toBe('released');
    expect(+new Date(after.updated_at as string)).toBeGreaterThan(+new Date(before.updated_at as string));
    expect(+new Date(after.released_at as string)).toBe(+new Date(before.released_at as string));
    await reset();
  });
  test('a draft released later gets released_at and moves updated_at', async () => {
    await put(S1, ATT_A, 'draft');
    expect((await rows(admin, `select released_at from attempt_feedback`))[0]!.released_at).toBeNull();
    await as(S1).query(`update attempt_feedback set status = 'released' where attempt_id = $1`, [ATT_A]);
    expect((await rows(admin, `select released_at from attempt_feedback`))[0]!.released_at).not.toBeNull();
    await reset();
  });
  test('the browser cannot set the timestamps or move the row to another response', async () => {
    await put(S1, ATT_A, 'draft');
    await denied(as(S1).query(`update attempt_feedback set released_at = now() where attempt_id = $1`, [ATT_A]));
    await denied(as(S1).query(`update attempt_feedback set attempt_id = $2 where attempt_id = $1`, [ATT_A, ATT_B]));
    await denied(as(S1).query(`update attempt_feedback set author_id = $2 where attempt_id = $1`, [ATT_A, S2]));
    await reset();
  });
  test('released feedback cannot go back to draft', async () => {
    await put(S1, ATT_A, 'released', 3);
    await denied(as(S1).query(`update attempt_feedback set status = 'draft' where attempt_id = $1`, [ATT_A]));
    await reset();
  });
  test('cannot delete', async () => {
    await put(S1, ATT_A, 'draft');
    await as(S1).query(`delete from attempt_feedback`).catch(() => {});
    expect((await rows(admin, `select 1 from attempt_feedback`)).length).toBe(1);
    await reset();
  });
  test('a supervisor of another cohort sees none of it and changes none of it', async () => {
    await put(S1, ATT_A, 'released', 3);
    await put(S1, ATT_B, 'draft');
    expect(await rows(as(S2), `select * from attempt_feedback`)).toEqual([]);
    const r = await as(S2).query(`update attempt_feedback set comment = 'Test comment ZZZ'`).catch(() => ({ affectedRows: 0 }));
    expect(r.affectedRows).toBe(0);
    expect((await rows(admin, `select comment from attempt_feedback where attempt_id = $1`, [ATT_A]))[0]!.comment).toBe('Test comment AAA');
    await reset();
  });
});

describe('attempt_feedback: students', () => {
  test('read released feedback on their own response, not a draft', async () => {
    await put(S1, ATT_A, 'released', 3);
    await put(S1, ATT_B, 'draft');
    expect((await rows(as(A), `select attempt_id, score from attempt_feedback`))).toEqual([{ attempt_id: ATT_A, score: 3 }]);
    expect(await rows(as(B), `select * from attempt_feedback`)).toEqual([]); // B's only feedback is a draft
    await reset();
  });
  test('do not see a draft that later turns into a release for someone else', async () => {
    await put(S1, ATT_A, 'released', 3);
    expect(await rows(as(B), `select * from attempt_feedback`)).toEqual([]); // classmate
    expect(await rows(as(X), `select * from attempt_feedback`)).toEqual([]); // other cohort
    await reset();
  });
  test('cannot write: insert, update, delete', async () => {
    await put(S1, ATT_A, 'released', 3);
    await denied(as(A).query(`insert into attempt_feedback (attempt_id, author_id, score, status) values ($1,$2,4,'released')`, [ATT_B, A]));
    await denied(as(A).query(`insert into attempt_feedback (attempt_id, author_id) values ($1,$2)`, [ATT_A, A]));
    const up = await as(A).query(`update attempt_feedback set score = 4, comment = 'Test comment ZZZ'`).catch(() => ({ affectedRows: 0 }));
    expect(up.affectedRows).toBe(0);
    await as(A).query(`delete from attempt_feedback`).catch(() => {});
    expect((await rows(admin, `select score, comment from attempt_feedback`))).toEqual([{ score: 3, comment: 'Test comment AAA' }]);
    await reset();
  });
  test('a student cannot give themselves feedback even on their own response', async () => {
    await denied(as(A).query(`insert into attempt_feedback (attempt_id, author_id, status, score) values ($1,$2,'released',4)`, [ATT_A, A]));
  });
  test('anon has no access at all', async () => {
    await denied(as(null).query(`select * from attempt_feedback`));
    await denied(as(null).query(`select * from decision_feedback`));
  });
});

describe('attempt_feedback: audit', () => {
  test('a release writes who, when and which row, and no content', async () => {
    const r = await put(S1, ATT_A, 'released', 3, 'Test comment AAA');
    const fid = r.rows[0]!.id as string;
    const log = await rows(admin, `select actor_id, action, target_table, target_id, created_at from audit_log`);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actor_id: S1, action: 'release_feedback', target_table: 'attempt_feedback', target_id: fid });
    expect(log[0]!.created_at).toBeTruthy();
    expect(JSON.stringify(log)).not.toMatch(/Test comment AAA|測試回應/);
    await reset();
  });
  test('a draft writes nothing; releasing it later writes one row; editing afterwards writes none', async () => {
    await put(S1, ATT_A, 'draft');
    expect(await rows(admin, `select 1 from audit_log`)).toEqual([]);
    await as(S1).query(`update attempt_feedback set status = 'released' where attempt_id = $1`, [ATT_A]);
    expect((await rows(admin, `select 1 from audit_log`)).length).toBe(1);
    await as(S1).query(`update attempt_feedback set comment = 'Test comment CCC' where attempt_id = $1`, [ATT_A]);
    expect((await rows(admin, `select 1 from audit_log`)).length).toBe(1);
    await reset();
  });
  test('the supervisor reads their own audit rows; nobody else does', async () => {
    await put(S1, ATT_A, 'released', 3);
    expect((await rows(as(S1), `select action from audit_log`)).map((r) => r.action)).toEqual(['release_feedback']);
    expect(await rows(as(S2), `select * from audit_log`)).toEqual([]);
    expect(await rows(as(A), `select * from audit_log`)).toEqual([]);
    await reset();
  });
});

describe('decision_feedback: the same rules for walkthrough decision points', () => {
  const putD = (author: string, decision: string, status = 'draft', score: number | null = 3) =>
    as(author).query(`insert into decision_feedback (decision_id, author_id, score, comment, status) values ($1,$2,$3,'Test comment AAA',$4)`, [decision, author, score, status]);

  test('supervisor of the cohort writes; another cohort and students cannot', async () => {
    await putD(S1, DEC_A, 'released');
    await denied(putD(S2, DEC_A));
    await denied(putD(S1, DEC_X));
    await denied(as(A).query(`insert into decision_feedback (decision_id, author_id, score, status) values ($1,$2,4,'released')`, [DEC_A, A]));
    await reset();
  });
  test('a student reads only released feedback on their own decision', async () => {
    await putD(S1, DEC_A, 'draft');
    expect(await rows(as(A), `select * from decision_feedback`)).toEqual([]);
    await as(S1).query(`update decision_feedback set status = 'released' where decision_id = $1`, [DEC_A]);
    expect((await rows(as(A), `select score from decision_feedback`))).toEqual([{ score: 3 }]);
    expect(await rows(as(B), `select * from decision_feedback`)).toEqual([]);
    expect(await rows(as(S2), `select * from decision_feedback`)).toEqual([]);
    await reset();
  });
  test('a student never sees a classmate\'s or another cohort\'s released walkthrough feedback, only their own', async () => {
    await putD(S1, DEC_A, 'released', 3);
    await putD(S1, DEC_B, 'released', 4);
    expect(await rows(as(A), `select decision_id, score from decision_feedback`)).toEqual([{ decision_id: DEC_A, score: 3 }]);
    expect(await rows(as(B), `select decision_id, score from decision_feedback`)).toEqual([{ decision_id: DEC_B, score: 4 }]);
    expect(await rows(as(X), `select * from decision_feedback`)).toEqual([]);
    // Asking for a classmate's row by its id still returns nothing.
    expect(await rows(as(A), `select * from decision_feedback where decision_id = $1`, [DEC_B])).toEqual([]);
    await reset();
  });
  test('a student cannot write, edit or delete walkthrough feedback, even on their own answer', async () => {
    await putD(S1, DEC_A, 'released', 3);
    await denied(as(A).query(`insert into decision_feedback (decision_id, author_id, status, score) values ($1,$2,'released',4)`, [DEC_B, A]));
    await denied(as(A).query(`insert into decision_feedback (decision_id, author_id, status, score) values ($1,$2,'released',4)`, [DEC_A, A]));
    const up = await as(A).query(`update decision_feedback set score = 4, comment = 'Test comment ZZZ'`).catch(() => ({ affectedRows: 0 }));
    expect(up.affectedRows).toBe(0);
    await as(A).query(`delete from decision_feedback`).catch(() => {});
    expect(await rows(admin, `select score, comment from decision_feedback`)).toEqual([{ score: 3, comment: 'Test comment AAA' }]);
    await reset();
  });
  test('a supervisor of another cohort cannot read or change it', async () => {
    await putD(S1, DEC_A, 'released', 3);
    expect(await rows(as(S2), `select * from decision_feedback`)).toEqual([]);
    const r = await as(S2).query(`update decision_feedback set comment = 'Test comment ZZZ'`).catch(() => ({ affectedRows: 0 }));
    expect(r.affectedRows).toBe(0);
    await reset();
  });
  test('one row per answer; a release needs a score or a comment; deleting the answer deletes its feedback', async () => {
    await admin.query(`insert into decision_feedback (decision_id, author_id) values ($1,$2)`, [DEC_A, S1]);
    await denied(admin.query(`insert into decision_feedback (decision_id, author_id) values ($1,$2)`, [DEC_A, S1]));
    await denied(admin.query(`insert into decision_feedback (decision_id, author_id, status, comment) values ($1,$2,'released','  ')`, [DEC_B, S1]));
    await admin.query(`insert into decisions (id, user_id, client_id, session_id, decision_id, response) values ($1,$2,$1,'intake-s1','d9','測試回應')`, [id(350), A]);
    await admin.query(`insert into decision_feedback (decision_id, author_id) values ($1,$2)`, [id(350), S1]);
    await admin.query(`delete from decisions where id = $1`, [id(350)]);
    expect((await rows(admin, `select decision_id from decision_feedback`)).map((r) => r.decision_id)).toEqual([DEC_A]);
    await reset();
  });
  test('releasing is audited without content; released cannot return to draft; the target cannot move', async () => {
    await putD(S1, DEC_A, 'released');
    const log = await rows(admin, `select action, target_table from audit_log`);
    expect(log).toEqual([{ action: 'release_feedback', target_table: 'decision_feedback' }]);
    await denied(as(S1).query(`update decision_feedback set status = 'draft'`));
    await denied(as(S1).query(`update decision_feedback set decision_id = $1`, [DEC_X]));
    await reset();
  });
});
