import { scan, scanHigh, summarize } from '../../../../packages/deid/src';
import { createDrive, DriveError, type FetchFn } from './drive';
import { newStoreName, openStore, StoreError, type StoreEnv, type StoreName } from './store';

/**
 * The `reports` Edge Function: submit, get and delete, told apart by `action` in the JSON body.
 *
 * - Reads of a report go through the caller's own token, so row level security decides who may see it.
 * - Writes go through the service role, because students have no write policy on `reports`.
 * - The text goes to the report store (Supabase Storage, or Drive for older rows) and nowhere else. Nothing here logs, and no response echoes text or a secret.
 */
export type Env = StoreEnv;

const MIN_BODY = 200;
const MAX_BODY = 30_000;
const MAX_TITLE = 100;
const MAX_PER_DAY = 10; // three kinds every two weeks, with room to withdraw and send again
const KEEP_DAYS = 90;
const PURGE_BATCH = 50; // one request stays well inside the function's time limit; the button can be pressed again
const MAX_REQUEST_BYTES = 200_000; // 30,000 characters is at most about 120,000 bytes in UTF-8, plus the JSON around it
export const KINDS = ['reflection', 'case_note', 'case_report'] as const;
export type Kind = (typeof KINDS)[number];
const DAY_MS = 86_400_000;
const PERIOD_DAYS = 14;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The calendar day in Macau (UTC+8, no daylight saving). */
export const macauDay = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** First day of the period that contains `day`; before the start, the first period. Same rule as submission_period() in 0009. */
export function periodOf(start: string, day: string): string {
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS);
  return diff < 0 ? start : addDays(start, Math.floor(diff / PERIOD_DAYS) * PERIOD_DAYS);
}
/** The last day a period accepts on time: its 14th day. */
export const dueDay = (periodStart: string) => addDays(periodStart, PERIOD_DAYS - 1);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, error: string) => reply(status, { error });

const DRIVE_STATUS: Record<string, string> = { auth: 'drive_auth', quota: 'drive_quota', unavailable: 'drive_unavailable' };

export async function handleRequest(req: Request, env: Env, fetchFn: FetchFn, now: () => Date = () => new Date()): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');
  try {
    return await route(req, env, fetchFn, now);
  } catch (e) {
    if (e instanceof DriveError) return fail(502, DRIVE_STATUS[e.kind]!);
    if (e instanceof StoreError) return fail(502, 'store_unavailable');
    return fail(500, 'server_error'); // no detail: the cause could contain report text
  }
}

async function route(req: Request, env: Env, fetchFn: FetchFn, now: () => Date): Promise<Response> {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service } = env;
  if (!url || !anon || !service) return fail(500, 'server_error');

  const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  if (!token) return fail(401, 'unauthorized');

  const raw = await req.text();
  if (raw.length > MAX_REQUEST_BYTES) return fail(413, 'body_length');
  let input: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return fail(400, 'bad_request');
    input = parsed as Record<string, unknown>;
  } catch {
    return fail(400, 'bad_request');
  }
  const action = input.action;
  if (action !== 'submit' && action !== 'get' && action !== 'delete' && action !== 'purge' && action !== 'drive_status') return fail(400, 'bad_request');

  // Who is asking. Auth answers for the token itself; nothing in the token is trusted before that.
  const who = await fetchFn(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
  if (!who.ok) return fail(401, 'unauthorized');
  const userId = ((await who.json().catch(() => null)) as { id?: string } | null)?.id;
  if (!userId || !UUID.test(userId)) return fail(401, 'unauthorized');

  const rest = (key: string, path: string, init: RequestInit = {}) =>
    fetchFn(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: anon, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) } });
  const asService = (path: string, init?: RequestInit) => rest(service, path, init);
  const asUser = (path: string, init?: RequestInit) => rest(token, path, init);
  const audit = (action: string, target: string) =>
    asService('audit_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ actor_id: userId, action, target_table: 'reports', target_id: target }) }).catch(() => null);
  const drive = createDrive(env, fetchFn);
  const store = (name: StoreName) => (name === 'drive' ? drive : openStore(name, env, fetchFn));

  if (action === 'submit') return submit();
  if (action === 'purge') return purge();
  if (action === 'drive_status') return driveStatus();
  return existing(action as 'get' | 'delete');

  async function isSupervisor(): Promise<boolean | null> {
    const prof = await asService(`profiles?id=eq.${userId}&select=role`);
    if (!prof.ok) return null;
    return ((await prof.json()) as { role: string }[])[0]?.role === 'supervisor';
  }

  /**
   * Deletes the reports that are past their date, for the calling supervisor's cohorts only: which rows
   * come back is decided by row level security on the caller's own token. File first, then the row, so a
   * failure leaves a row that the next purge finishes, never a file nobody can find.
   */
  async function purge(): Promise<Response> {
    const sup = await isSupervisor();
    if (sup === null) return fail(500, 'server_error');
    if (!sup) return fail(403, 'not_allowed');
    const today = now().toISOString().slice(0, 10);
    const found = await asUser(`reports?delete_after=lt.${today}&select=id,drive_file_id,store&order=delete_after.asc,id.asc&limit=${PURGE_BATCH + 1}`);
    if (!found.ok) return fail(500, 'server_error');
    const rows = (await found.json()) as { id: string; drive_file_id: string; store?: StoreName }[];
    const batch = rows.slice(0, PURGE_BATCH);
    let purged = 0, failed = 0;
    let driveError: string | null = null;
    for (const row of batch) {
      try {
        await store(row.store ?? 'drive').deleteFile(row.drive_file_id);
      } catch (e) {
        if (e instanceof DriveError) driveError = DRIVE_STATUS[e.kind]!; // the link is down; every other file would fail the same way
        else if (e instanceof StoreError) driveError = 'store_unavailable';
        else throw e;
        break;
      }
      const del = await asService(`reports?id=eq.${row.id}`, { method: 'DELETE' }).catch(() => null);
      if (!del?.ok) { failed++; continue; }
      await audit('purge_report', row.id);
      purged++;
    }
    return reply(200, { purged, failed, more: rows.length > PURGE_BATCH, driveError });
  }

  /** Whether the saved Google authorisation still works. The answer is the content, so it is always a 200. */
  async function driveStatus(): Promise<Response> {
    const sup = await isSupervisor();
    if (sup === null) return fail(500, 'server_error');
    if (!sup) return fail(403, 'not_allowed');
    const current = newStoreName(env);
    if (current === 'supabase') {
      // Drive matters only while older reports live there; the new store is what students depend on.
      try {
        await store('supabase').check();
        return reply(200, { status: 'ok', store: current });
      } catch (e) {
        if (e instanceof StoreError) return reply(200, { status: 'unavailable', store: current });
        throw e;
      }
    }
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REFRESH_TOKEN) return reply(200, { status: 'not_configured', store: current });
    try {
      await drive.check();
      return reply(200, { status: 'ok', store: current });
    } catch (e) {
      if (e instanceof DriveError) return reply(200, { status: e.kind, store: current });
      throw e;
    }
  }

  async function submit(): Promise<Response> {
    const title = typeof input.title === 'string' ? input.title.trim() : null;
    const body = input.body;
    if (title === null || title.length < 1 || title.length > MAX_TITLE || typeof body !== 'string') return fail(400, 'bad_request');
    // kind: older clients send none and mean a case report. period: optional, a YYYY-MM-DD period start.
    const kind = input.kind === undefined ? 'case_report' : input.kind;
    if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) return fail(400, 'bad_request');
    if (input.period !== undefined && (typeof input.period !== 'string' || !ISO_DAY.test(input.period))) return fail(400, 'bad_request');

    const prof = await asService(`profiles?id=eq.${userId}&select=role,cohort_id`);
    const profile = prof.ok ? ((await prof.json()) as { role: string; cohort_id: string | null }[])[0] : undefined;
    if (!prof.ok) return fail(500, 'server_error');
    if (!profile || profile.role !== 'student' || !profile.cohort_id) return fail(403, 'not_allowed');
    const coh = await asService(`cohorts?id=eq.${profile.cohort_id}&select=reports_enabled,term_end,submission_start`);
    const cohort = coh.ok ? ((await coh.json()) as { reports_enabled: boolean; term_end: string; submission_start?: string | null }[])[0] : undefined;
    if (!coh.ok || !cohort) return fail(500, 'server_error');
    if (!cohort.reports_enabled) return fail(403, 'reports_disabled');

    // The period: the current one unless an earlier one is named. Never a future one. Late = an earlier period.
    let periodStart: string | null = null;
    let late = false;
    if (cohort.submission_start) {
      const current = periodOf(cohort.submission_start, macauDay(now()));
      const asked = (input.period as string | undefined) ?? current;
      if (periodOf(cohort.submission_start, asked) !== asked || asked < cohort.submission_start || asked > current) return fail(400, 'bad_period');
      periodStart = asked;
      late = macauDay(now()) > dueDay(asked);
    }

    if (body.length < MIN_BODY) return fail(400, 'body_length');
    if (body.length > MAX_BODY) return fail(413, 'body_length');

    // Server-side re-check. Only rule and position leave this function, never the matched text.
    if (scanHigh(title).length > 0) return fail(400, 'title_identifying');
    const high = scanHigh(body);
    if (high.length > 0) return reply(422, { error: 'identifying_details', findings: high.map(({ rule, start, end }) => ({ rule, start, end })) });

    const since = new Date(now().getTime() - 24 * 3600 * 1000).toISOString();
    const recent = await asService(`audit_log?actor_id=eq.${userId}&action=eq.submit_report&created_at=gte.${encodeURIComponent(since)}&select=id`);
    if (!recent.ok) return fail(500, 'server_error');
    if (((await recent.json()) as unknown[]).length >= MAX_PER_DAY) return fail(429, 'rate_limited');

    const id = crypto.randomUUID();
    const deleteAfter = new Date(new Date(`${cohort.term_end}T00:00:00Z`).getTime() + KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
    // The summary is computed here from the text. Whatever the browser says about it is never read.
    const deid_summary = summarize(scan(body), {});

    // The text first. If it fails, nothing is stored anywhere and the student is told.
    const where = newStoreName(env);
    const fileId = await store(where).createFile(profile.cohort_id, `${id}.txt`, body);
    const ins = await asService('reports', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ id, user_id: userId, title, drive_file_id: fileId, deid_summary, delete_after: deleteAfter, kind, period_start: periodStart, late, store: where }),
    }).catch(() => null);
    if (!ins?.ok) {
      await store(where).deleteFile(fileId).catch(() => {}); // roll back; a leftover file would be a copy nobody can see or delete
      return fail(500, 'storage_failed');
    }
    await audit('submit_report', id);
    return reply(201, { id, period: periodStart, late });
  }

  async function existing(which: 'get' | 'delete'): Promise<Response> {
    const id = input.id;
    if (typeof id !== 'string' || !UUID.test(id)) return fail(400, 'bad_request');
    // The caller's own token: row level security decides whether this report is visible at all.
    const found = await asUser(`reports?id=eq.${id}&select=id,user_id,title,drive_file_id,store,period_start`);
    if (!found.ok) return fail(500, 'server_error');
    type Row = { id: string; user_id: string; title: string; drive_file_id: string; store?: StoreName; period_start?: string | null };
    const row = ((await found.json()) as Row[])[0];
    if (!row) return fail(404, 'not_found');
    const where = row.store ?? 'drive';

    if (which === 'get') {
      const text = await store(where).readFile(row.drive_file_id);
      if (text === null) return fail(410, 'file_gone');
      return reply(200, { title: row.title, body: text });
    }
    // A student may withdraw their own submission until the period's due day; their supervisor may delete at any time.
    if (row.user_id === userId && row.period_start && macauDay(now()) > dueDay(row.period_start)) return fail(403, 'past_due');
    // File first, then the row: a failure in between leaves a row that can simply be deleted again.
    await store(where).deleteFile(row.drive_file_id);
    const del = await asService(`reports?id=eq.${id}`, { method: 'DELETE' });
    if (!del.ok) return fail(500, 'storage_failed');
    await audit('delete_report', id);
    return reply(200, { deleted: true });
  }
}
