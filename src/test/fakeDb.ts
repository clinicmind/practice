/**
 * An in-memory stand-in for the slice of supabase-js the progress store uses:
 * from(t).select().eq().order() / .upsert(rows, { onConflict, ignoreDuplicates }).select() / .single().
 * It has the real unique constraint on (user_id, client_id) and can inject
 * network loss, an expired token, and "the Nth write fails".
 */
type Row = Record<string, unknown>;
type Err = { message: string; code: string; details: string; hint: string };
type Res = { data: unknown; error: Err | null; status: number };

export interface FakeDb {
  client: { from(table: string): Query };
  tables: Record<string, Row[]>;
  networkDown: boolean;
  /** Reads of these tables fail as network errors. */
  failReads: Set<string>;
  /** Every request to these tables fails as Supabase does for a table that was never created (PGRST205). */
  missingTables: Set<string>;
  authExpired: boolean;
  /** Let n more writes succeed, then fail every write as a network error until reset. */
  failWritesAfter(n: number): void;
  restore(): void;
  writes: number;
  /** Every select that ran, for asserting what the app asked for. */
  reads: { table: string; filters: [string, unknown][] }[];
}

export function createFakeDb(): FakeDb {
  let clock = Date.parse('2026-11-15T00:00:00.000Z');
  let allowed = Infinity;
  const db: FakeDb = {
    tables: { profiles: [], cohorts: [], attempts: [], decisions: [], reflections: [], unlocks: [], audit_log: [], ai_feedback: [], ai_disagreements: [], ai_usage: [], ai_budget: [], attempt_feedback: [], decision_feedback: [] },
    networkDown: false,
    failReads: new Set<string>(),
    missingTables: new Set<string>(),
    authExpired: false,
    writes: 0,
    reads: [],
    failWritesAfter(n) { allowed = n; },
    restore() { allowed = Infinity; db.networkDown = false; db.authExpired = false; },
    client: { from: (t) => new Query(db, t, () => (clock += 1), () => (allowed-- > 0)) },
  };
  return db;
}

const NETWORK: Res = { data: null, status: 0, error: { message: 'TypeError: Failed to fetch', code: '', details: '', hint: '' } };
const MISSING: Res = { data: null, status: 404, error: { message: "Could not find the table 'public.cohort_stages' in the schema cache", code: 'PGRST205', details: '', hint: '' } };
const EXPIRED: Res = { data: null, status: 401, error: { message: 'JWT expired', code: 'PGRST301', details: '', hint: '' } };

class Query implements PromiseLike<Res> {
  private op: 'select' | 'upsert' | 'insert' | 'delete' | 'update' = 'select';
  private patch: Row = {};
  private within: [string, unknown[]][] = [];
  private rows: Row[] = [];
  private opts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private filters: [string, unknown][] = [];
  private lower: [string, string][] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private window: [number, number] | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';

  constructor(private db: FakeDb, private table: string, private tick: () => number, private mayWrite: () => boolean) {}

  select(_cols?: string) { return this; }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = 'upsert'; this.rows = Array.isArray(rows) ? rows : [rows]; this.opts = opts; return this;
  }
  insert(rows: Row | Row[]) { this.op = 'insert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  delete() { this.op = 'delete'; return this; }
  update(values: Row) { this.op = 'update'; this.patch = values; return this; }
  in(col: string, vals: unknown[]) { this.within.push([col, vals]); return this; }
  eq(col: string, val: unknown) { this.filters.push([col, val]); return this; }
  gte(col: string, val: string) { this.lower.push([col, val]); return this; }
  order(col: string, o: { ascending?: boolean } = {}) { this.orders.push({ col, asc: o.ascending !== false }); return this; }
  range(from: number, to: number) { this.window = [from, to]; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }

  /** The student_activity view: latest created_at per user over the three progress tables. */
  private activity(): Row[] {
    const latest = new Map<string, string>();
    for (const t of ['attempts', 'decisions', 'reflections']) {
      for (const r of this.db.tables[t] ?? []) {
        const u = String(r.user_id), c = String(r.created_at);
        if (!latest.has(u) || c > latest.get(u)!) latest.set(u, c);
      }
    }
    return [...latest].map(([user_id, last_active_at]) => ({ user_id, last_active_at }));
  }

  private run(): Res {
    if (this.db.networkDown || (this.op === 'select' && this.db.failReads.has(this.table))) return NETWORK;
    if (this.db.authExpired) return EXPIRED;
    if (this.db.missingTables.has(this.table)) return MISSING;
    const table = (this.db.tables[this.table] ??= []);
    let out: Row[];
    if (this.op === 'upsert') {
      if (!this.mayWrite()) return NETWORK;
      this.db.writes++;
      const keys = (this.opts.onConflict ?? 'id').split(',').map((s) => s.trim());
      out = [];
      for (const r of this.rows) {
        const dup = table.some((e) => keys.every((k) => e[k] === r[k]));
        if (dup) {
          if (this.opts.ignoreDuplicates) continue;
          return { data: null, status: 409, error: { message: 'duplicate', code: '23505', details: '', hint: '' } };
        }
        const row = { id: crypto.randomUUID(), created_at: new Date(this.tick()).toISOString(), ...r };
        table.push(row);
        out.push(row);
      }
    } else if (this.op === 'insert') {
      if (!this.mayWrite()) return NETWORK;
      this.db.writes++;
      out = [];
      for (const r of this.rows) {
        // Written by insert: cohort_stages (unique cohort_id, stage), attempt_feedback (unique attempt_id) and decision_feedback (unique decision_id).
        const dup = this.table === 'attempt_feedback'
          ? table.some((e) => e.attempt_id === r.attempt_id)
          : this.table === 'decision_feedback'
            ? table.some((e) => e.decision_id === r.decision_id)
            : table.some((e) => e.cohort_id === r.cohort_id && e.stage === r.stage);
        if (dup) {
          return { data: null, status: 409, error: { message: 'duplicate key value violates unique constraint', code: '23505', details: '', hint: '' } };
        }
        const now = new Date(this.tick()).toISOString();
        const row: Row = { id: crypto.randomUUID(), created_at: now, ...r };
        if (this.table === 'attempt_feedback' || this.table === 'decision_feedback') {
          // What the database trigger does: its own clock, and released_at only for a released row.
          row.created_at = now; row.updated_at = now; row.score ??= null; row.comment ??= '';
          row.status ??= 'draft'; row.released_at = row.status === 'released' ? now : null;
        }
        table.push(row);
        out.push(row);
      }
    } else if (this.op === 'update') {
      if (!this.mayWrite()) return NETWORK;
      this.db.writes++;
      out = table.filter((r) => this.filters.every(([c, v]) => r[c] === v) && this.within.every(([c, vs]) => vs.includes(r[c])));
      for (const r of out) {
        const now = new Date(this.tick()).toISOString();
        if (this.table === 'attempt_feedback' || this.table === 'decision_feedback') {
          // The trigger's rules: released never goes back to draft; released_at is set once; updated_at always moves.
          if (r.status === 'released' && this.patch.status === 'draft') return { data: null, status: 403, error: { message: 'released feedback cannot go back to draft', code: '42501', details: '', hint: '' } };
          if (r.status !== 'released' && this.patch.status === 'released') r.released_at = now;
          r.updated_at = now;
        }
        Object.assign(r, this.patch);
      }
    } else if (this.op === 'delete') {
      if (!this.mayWrite()) return NETWORK;
      this.db.writes++;
      out = table.filter((r) => this.filters.every(([c, v]) => r[c] === v));
      this.db.tables[this.table] = table.filter((r) => !out.includes(r));
    } else {
      const source = this.table === 'student_activity' ? this.activity() : table;
      out = source.filter((r) => this.filters.every(([c, v]) => r[c] === v) && this.within.every(([c, vs]) => vs.includes(r[c])) && this.lower.every(([c, v]) => String(r[c]) >= v));
      for (const o of [...this.orders].reverse()) {
        const sign = o.asc ? 1 : -1;
        out = [...out].sort((a, b) => (String(a[o.col]) < String(b[o.col]) ? -sign : String(a[o.col]) > String(b[o.col]) ? sign : 0));
      }
      if (this.window) out = out.slice(this.window[0], this.window[1] + 1);
    }
    out = out.map((r) => ({ ...r }));
    this.db.reads.push({ table: this.table, filters: [...this.filters] });
    if (this.mode === 'many') return { data: out, error: null, status: 200 };
    if (out.length === 1) return { data: out[0], error: null, status: 200 };
    if (this.mode === 'maybe' && out.length === 0) return { data: null, error: null, status: 200 };
    return { data: null, status: 406, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116', details: '', hint: '' } };
  }

  then<A = Res, B = never>(ok?: ((v: Res) => A | PromiseLike<A>) | null, bad?: ((r: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.run()).then(ok, bad);
  }
}
