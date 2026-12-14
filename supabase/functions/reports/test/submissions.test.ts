// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { dueDay, handleRequest, macauDay, periodOf } from '../src/handler';
import { createSupabaseStore, StoreError } from '../src/store';
import { A, B, C1, C2, ENV, FakeBackend, S1, X } from './fakeBackend';

// Biweekly submissions stored in Supabase Storage (plan approved 2026-12-14). All text is fictional.
const FILL = '同學記下個案說話很慢，回答前常常停頓。我們談到下一步可以先做一件小事。';
const CLEAN = FILL.repeat(8);
const SB = { ...ENV, REPORTS_STORE: undefined }; // the default: Supabase Storage
let nowIso = '2027-01-10T04:00:00.000Z'; // Sunday 10 January 2027, noon in Macau

let be: FakeBackend;
beforeEach(() => {
  be = new FakeBackend();
  be.cohorts[C1]!.submission_start = '2027-01-04';
  be.cohorts[C1]!.term_end = '2027-05-31';
  nowIso = '2027-01-10T04:00:00.000Z';
  (['log', 'info', 'warn', 'error', 'debug'] as const).forEach((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});
afterEach(() => vi.restoreAllMocks());

async function call(token: string | null, payload: unknown, env: Record<string, string | undefined> = SB) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const req = new Request('https://proj.supabase.test/functions/v1/reports', { method: 'POST', headers, body: JSON.stringify(payload) });
  const res = await handleRequest(req, env, be.fetch as typeof fetch, () => new Date(nowIso));
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
}
const submit = (token: string, extra: Record<string, unknown> = {}) => call(token, { action: 'submit', title: '第一期反思', body: CLEAN, kind: 'reflection', ...extra });

describe('periods (same rule as submission_period in 0009)', () => {
  test('14-day periods from the start date; the first before it', () => {
    expect(periodOf('2027-01-04', '2027-01-17')).toBe('2027-01-04');
    expect(periodOf('2027-01-04', '2027-01-18')).toBe('2027-01-18');
    expect(periodOf('2027-01-04', '2026-12-30')).toBe('2027-01-04');
    expect(dueDay('2027-01-04')).toBe('2027-01-17');
  });
  test('the day is the Macau day', () => {
    expect(macauDay(new Date('2027-01-17T15:59:00Z'))).toBe('2027-01-17');
    expect(macauDay(new Date('2027-01-17T16:00:00Z'))).toBe('2027-01-18');
  });
});

describe('submit into Supabase Storage', () => {
  test('the text goes to the private bucket under cohort/report-id.txt, as UTF-8 plain text', async () => {
    const r = await submit('tok-A');
    expect(r.status).toBe(201);
    expect(r.json).toEqual({ id: r.json.id, period: '2027-01-04', late: false });
    const row = be.reports[0]!;
    expect(row).toMatchObject({ user_id: A, kind: 'reflection', period_start: '2027-01-04', late: false, store: 'supabase', drive_file_id: `${C1}/${r.json.id}.txt` });
    const obj = be.objects.get(row.drive_file_id)!;
    expect(new TextDecoder().decode(obj.bytes)).toBe(CLEAN);
    expect(obj.contentType).toBe('text/plain');
    expect(be.calls.some((c) => c.url.includes('googleapis'))).toBe(false);
    expect(JSON.stringify(be.reports)).not.toContain('同學記下');
  });
  test('the storage call uses the service key; the student token never touches storage', async () => {
    await submit('tok-A');
    const st = be.calls.filter((c) => c.url.includes('/storage/v1/'));
    expect(st.length).toBeGreaterThan(0);
    for (const c of st) expect(c.headers.authorization).toBe(`Bearer ${ENV.SUPABASE_SERVICE_ROLE_KEY}`);
  });
  test('all three kinds are accepted; anything else is refused', async () => {
    for (const kind of ['reflection', 'case_note', 'case_report']) expect((await submit('tok-A', { kind })).status).toBe(201);
    expect((await submit('tok-A', { kind: 'diary' })).status).toBe(400);
    expect((await submit('tok-A', { kind: 3 })).status).toBe(400);
    expect(be.reports.map((r) => r.kind)).toEqual(['reflection', 'case_note', 'case_report']);
  });
  test('without a kind it is a case report, as before', async () => {
    await call('tok-A', { action: 'submit', title: 't', body: CLEAN });
    expect(be.reports[0]!.kind).toBe('case_report');
  });
  test('storage down: 502 store_unavailable and no row', async () => {
    be.storageDown = true;
    const r = await submit('tok-A');
    expect(r).toMatchObject({ status: 502, json: { error: 'store_unavailable' } });
    expect(be.reports).toHaveLength(0);
  });
  test('the row insert fails: the stored text is removed again', async () => {
    be.dbInsertFails = true;
    expect((await submit('tok-A')).status).toBe(500);
    expect(be.objects.size).toBe(0);
  });
  test('identifying details are refused before anything is stored', async () => {
    const r = await submit('tok-A', { body: CLEAN + ' 身份證 11010519491231002X' });
    expect(r.status).toBe(422);
    expect(r.json.findings[0].rule).toBe('cn-id');
    expect(r.text).not.toContain('11010519491231002X');
    expect(be.objects.size).toBe(0);
  });
});

describe('periods and late submissions', () => {
  test('an earlier period may be named and is marked late', async () => {
    nowIso = '2027-01-20T04:00:00.000Z'; // second period (18-31 Jan)
    const r = await submit('tok-A', { period: '2027-01-04' });
    expect(r.json).toMatchObject({ period: '2027-01-04', late: true });
    expect(be.reports[0]).toMatchObject({ period_start: '2027-01-04', late: true });
    expect((await submit('tok-A')).json).toMatchObject({ period: '2027-01-18', late: false });
  });
  test('the due day counts until 23:59 Macau time', async () => {
    nowIso = '2027-01-17T15:59:00.000Z'; // 23:59 on 17 Jan in Macau
    expect((await submit('tok-A', { period: '2027-01-04' })).json.late).toBe(false);
    nowIso = '2027-01-17T16:00:00.000Z'; // 00:00 on 18 Jan in Macau
    expect((await submit('tok-A', { period: '2027-01-04' })).json.late).toBe(true);
  });
  test('a future period, a date that does not start a period, or a bad date is refused', async () => {
    expect((await submit('tok-A', { period: '2027-01-18' })).json.error).toBe('bad_period');
    expect((await submit('tok-A', { period: '2027-01-05' })).json.error).toBe('bad_period');
    expect((await submit('tok-A', { period: '2026-12-21' })).json.error).toBe('bad_period');
    expect((await submit('tok-A', { period: '10/01/2027' })).status).toBe(400);
    expect(be.reports).toHaveLength(0);
  });
  test('a cohort with no start date stores no period and nothing is late', async () => {
    const r = await submit('tok-X');
    expect(r.json).toMatchObject({ period: null, late: false });
    expect(be.reports[0]).toMatchObject({ period_start: null, late: false, store: 'supabase', drive_file_id: `${C2}/${r.json.id}.txt` });
  });
});

describe('read and withdraw', () => {
  test('the student and their supervisor read it; a classmate and another cohort do not', async () => {
    const { json } = await submit('tok-A');
    expect((await call('tok-A', { action: 'get', id: json.id })).json).toEqual({ title: '第一期反思', body: CLEAN });
    expect((await call('tok-S1', { action: 'get', id: json.id })).json.body).toBe(CLEAN);
    expect((await call('tok-B', { action: 'get', id: json.id })).status).toBe(404);
    expect((await call('tok-X', { action: 'get', id: json.id })).status).toBe(404);
    expect((await call('tok-S2', { action: 'get', id: json.id })).status).toBe(404);
  });
  test('the student withdraws before the due day; the text and the row are gone', async () => {
    const { json } = await submit('tok-A');
    expect((await call('tok-A', { action: 'delete', id: json.id })).status).toBe(200);
    expect(be.reports).toHaveLength(0);
    expect(be.objects.size).toBe(0);
  });
  test('after the due day the student cannot withdraw, but the supervisor can delete', async () => {
    const { json } = await submit('tok-A');
    nowIso = '2027-01-18T01:00:00.000Z';
    expect((await call('tok-A', { action: 'delete', id: json.id })).json.error).toBe('past_due');
    expect(be.objects.size).toBe(1);
    expect((await call('tok-S1', { action: 'delete', id: json.id })).status).toBe(200);
    expect(be.objects.size).toBe(0);
  });
  test('a classmate cannot delete it', async () => {
    const { json } = await submit('tok-A');
    expect((await call('tok-B', { action: 'delete', id: json.id })).status).toBe(404);
    expect(be.objects.size).toBe(1);
  });
  test('an older Drive row is still read from Drive while new ones use storage', async () => {
    const old = await call('tok-A', { action: 'submit', title: 'old', body: CLEAN }, { ...ENV, REPORTS_STORE: 'drive' });
    expect(be.reports[0]!.store).toBe('drive');
    expect((await call('tok-A', { action: 'get', id: old.json.id })).json.body).toBe(CLEAN);
  });
});

describe('purge and status with the Supabase store', () => {
  test('expired rows are removed from storage, then the table', async () => {
    const { json } = await submit('tok-A');
    be.reports[0]!.delete_after = '2027-01-01';
    const r = await call('tok-S1', { action: 'purge' });
    expect(r.json).toMatchObject({ purged: 1, failed: 0, driveError: null });
    expect(be.objects.has(`${C1}/${json.id}.txt`)).toBe(false);
  });
  test('status reports the Supabase store', async () => {
    expect((await call('tok-S1', { action: 'drive_status' })).json).toEqual({ status: 'ok', store: 'supabase' });
    be.storageDown = true;
    expect((await call('tok-S1', { action: 'drive_status' })).json).toEqual({ status: 'unavailable', store: 'supabase' });
    expect((await call('tok-A', { action: 'drive_status' })).status).toBe(403);
  });
});

describe('the bucket itself', () => {
  test('a student token cannot read the object directly', async () => {
    const { json } = await submit('tok-A');
    const res = await be.fetch(`${ENV.SUPABASE_URL}/storage/v1/object/practice-submissions/${C1}/${json.id}.txt`, { headers: { apikey: 'anon-key-fiction', Authorization: 'Bearer tok-A' } });
    expect(res.ok).toBe(false);
  });
  test('the store refuses any path that is not cohort-uuid/report-uuid.txt, before any call', async () => {
    const st = createSupabaseStore(SB, be.fetch as typeof fetch);
    for (const bad of ['../x.txt', `${C1}/../../y.txt`, 'a/b.txt', `${C1}/${A}.txt/extra`]) await expect(st.readFile(bad)).rejects.toBeInstanceOf(StoreError);
    expect(be.calls).toHaveLength(0);
    void B; void S1; void X;
  });
});
