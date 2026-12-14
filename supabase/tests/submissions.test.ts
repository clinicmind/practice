// @vitest-environment node
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createDb, type Client, type TestDb } from './harness';

// 0009: biweekly submissions (reflection, case note, case report). All names and text are fictional.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S1 = id(1), S2 = id(2), A = id(11), B = id(12), X = id(21);
const C1 = id(101), C2 = id(102);

let db: TestDb;
let admin: Client;
const as = (u: string | null) => db.as(u);
const rows = async (c: Client, sql: string, p?: unknown[]) => (await c.query(sql, p)).rows;
const denied = async (p: Promise<unknown>) => { await expect(p).rejects.toThrow(); };
const day = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);

beforeAll(async () => {
  db = await createDb();
  admin = db.admin;
  for (const u of [S1, S2, A, B, X]) await admin.query(`insert into auth.users (id) values ($1)`, [u]);
  await admin.query(`insert into profiles (id, role, display_name) values ($1,'supervisor','S1'),($2,'supervisor','S2')`, [S1, S2]);
  await admin.query(
    `insert into cohorts (id, name, supervisor_id, invite_code, term_end) values ($1,'C1',$3,'AAAAAAAAAA',current_date+60),($2,'C2',$4,'BBBBBBBBBB',current_date+60)`,
    [C1, C2, S1, S2],
  );
  await admin.query(
    `insert into profiles (id, role, display_name, cohort_id) values ($1,'student','A',$4),($2,'student','B',$4),($3,'student','X',$5)`,
    [A, B, X, C1, C2],
  );
});
afterAll(() => db.close());

describe('submissions: schema', () => {
  test('reports gain kind, period, late and store; old rows default to a Drive case report', async () => {
    await admin.query(`insert into reports (user_id, title, drive_file_id, delete_after) values ($1,'Old','f-old',current_date+90)`, [A]);
    const [r] = await rows(admin, `select kind, period_start, late, store from reports where drive_file_id = 'f-old'`);
    expect(r).toEqual({ kind: 'case_report', period_start: null, late: false, store: 'drive' });
    await admin.query(`delete from reports where drive_file_id = 'f-old'`);
  });
  test('kind and store accept only the agreed values', async () => {
    await denied(admin.query(`insert into reports (user_id, title, drive_file_id, delete_after, kind) values ($1,'t','f',current_date,'diary')`, [A]));
    await denied(admin.query(`insert into reports (user_id, title, drive_file_id, delete_after, store) values ($1,'t','f',current_date,'s3')`, [A]));
    for (const k of ['reflection', 'case_note', 'case_report']) {
      await admin.query(`insert into reports (user_id, title, drive_file_id, delete_after, kind, store) values ($1,'t',$2,current_date,$3,'supabase')`, [A, `f-${k}`, k]);
    }
    await admin.query(`delete from reports where drive_file_id like 'f-%'`);
  });
  test('the table still has no column for the text', async () => {
    const cols = (await rows(admin, `select column_name from information_schema.columns where table_name = 'reports'`)).map((r) => r.column_name);
    expect(cols).not.toContain('body');
    expect(cols).not.toContain('text');
  });
  test('cohorts.submission_start starts empty', async () => {
    expect(await rows(admin, `select submission_start from cohorts order by name`)).toEqual([{ submission_start: null }, { submission_start: null }]);
  });
});

describe('submissions: periods', () => {
  const period = async (start: string | null, d: string) =>
    day((await rows(admin, `select submission_period($1::date, $2::date) as p`, [start, d]))[0]!.p);
  test('a period is 14 days from the start date', async () => {
    expect(await period('2027-01-04', '2027-01-04')).toBe('2027-01-04');
    expect(await period('2027-01-04', '2027-01-17')).toBe('2027-01-04');
    expect(await period('2027-01-04', '2027-01-18')).toBe('2027-01-18');
    expect(await period('2027-01-04', '2027-02-15')).toBe('2027-02-15');
  });
  test('before the start date the first period applies; no start date means no period', async () => {
    expect(await period('2027-01-04', '2026-12-20')).toBe('2027-01-04');
    expect(await period(null, '2027-01-10')).toBe(null);
  });
  test('Macau dates: 16:00 UTC is already the next day in Macau', async () => {
    const [r] = await rows(admin, `select macau_date('2027-01-17T15:59:00Z') as a, macau_date('2027-01-17T16:00:00Z') as b`);
    expect([day(r!.a), day(r!.b)]).toEqual(['2027-01-17', '2027-01-18']);
  });
});

describe('submissions: who sets the schedule', () => {
  test('a supervisor sets the start date of their own cohort, and it is audited', async () => {
    await as(S1).query(`select set_submission_start($1, '2027-01-04')`, [C1]);
    expect(day((await rows(admin, `select submission_start from cohorts where id = $1`, [C1]))[0]!.submission_start)).toBe('2027-01-04');
    expect(await rows(admin, `select action, target_table, target_id from audit_log where actor_id = $1 and action = 'set_submission_start'`, [S1]))
      .toEqual([{ action: 'set_submission_start', target_table: 'cohorts', target_id: C1 }]);
  });
  test('another supervisor, a student or anon cannot', async () => {
    await denied(as(S2).query(`select set_submission_start($1, '2027-02-01')`, [C1]));
    await denied(as(A).query(`select set_submission_start($1, '2027-02-01')`, [C1]));
    await denied(as(null).query(`select set_submission_start($1, '2027-02-01')`, [C1]));
    expect(day((await rows(admin, `select submission_start from cohorts where id = $1`, [C1]))[0]!.submission_start)).toBe('2027-01-04');
  });
  test('students still cannot update cohorts directly', async () => {
    await as(A).query(`update cohorts set submission_start = '2030-01-01' where id = $1`, [C1]).catch(() => null);
    expect(day((await rows(admin, `select submission_start from cohorts where id = $1`, [C1]))[0]!.submission_start)).toBe('2027-01-04');
  });
  test('a student reads their own cohort schedule only', async () => {
    const [mine] = await rows(as(A), `select * from my_submission_schedule()`);
    expect(day(mine!.submission_start)).toBe('2027-01-04');
    expect(mine!.current_period).not.toBe(undefined);
    expect(mine!.reports_enabled).toBe(false);
    const [x] = await rows(as(X), `select * from my_submission_schedule()`);
    expect(x!.submission_start).toBe(null);
    expect(await rows(as(null), `select * from my_submission_schedule()`).catch(() => 'denied')).toEqual('denied');
  });
});

describe('submissions: who can read', () => {
  beforeAll(async () => {
    for (const [uid, kind] of [[A, 'reflection'], [A, 'case_note'], [B, 'case_report'], [X, 'reflection']] as const) {
      await admin.query(
        `insert into reports (user_id, title, drive_file_id, delete_after, kind, period_start, store) values ($1,'Week 1',$2,current_date+90,$3,'2027-01-04','supabase')`,
        [uid, `sub-${uid}-${kind}`, kind],
      );
    }
  });
  test('a student sees only their own submissions', async () => {
    expect((await rows(as(A), `select kind from reports order by kind`)).map((r) => r.kind)).toEqual(['case_note', 'reflection']);
    expect((await rows(as(X), `select kind from reports`)).map((r) => r.kind)).toEqual(['reflection']);
  });
  test('a supervisor sees only their cohort', async () => {
    expect(await rows(as(S1), `select count(*)::int as n from reports`)).toEqual([{ n: 3 }]);
    expect(await rows(as(S2), `select count(*)::int as n from reports`)).toEqual([{ n: 1 }]);
  });
  test('anon sees nothing; nobody writes reports directly', async () => {
    await denied(as(null).query(`select * from reports`));
    await denied(as(A).query(`insert into reports (user_id, title, drive_file_id, delete_after) values ($1,'t','f',current_date)`, [A]));
    await as(A).query(`update reports set late = true where user_id = $1`, [A]).catch(() => null);
    await as(S1).query(`delete from reports`).catch(() => null);
    expect(await rows(admin, `select count(*)::int as n from reports where late`)).toEqual([{ n: 0 }]);
    expect(await rows(admin, `select count(*)::int as n from reports`)).toEqual([{ n: 4 }]);
  });
});
