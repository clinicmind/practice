import { scanHigh } from '../../packages/deid/src';
import { defaultReportsApi, type ReportRow, type ReportsApi } from './ReportsContext';
import { dueDay, periodOf, type Kind } from './periods';

/**
 * Stand-in for the real backend, used only by the end-to-end build (VITE_REPORTS_FAKE_API=true).
 * It refuses high-level findings the way the server will, and keeps accepted reports in memory.
 */
export const FAKE_API_MARKER = 'e2e-fake-reports-api';

/** The stand-in's cohort starts its two-week schedule on this (fictional) day. */
export const FAKE_START = '2026-01-05';

export function createFakeApi(today: () => string = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)): ReportsApi {
  const store = new Map<string, { title: string; body: string; kind: Kind; periodStart: string; late: boolean; createdAt: string }>();
  return {
    ...defaultReportsApi, // no supervisor in the stand-in: review is covered by unit tests
    async submit({ title, body, kind = 'case_report', period }) {
      const high = scanHigh(body);
      if (high.length > 0) return { ok: false, status: 422, findings: high.map(({ rule, start, end }) => ({ rule, start, end })) };
      const now = today();
      const periodStart = period ?? periodOf(FAKE_START, now);
      const late = now > dueDay(periodStart);
      const id = `${FAKE_API_MARKER}-${store.size + 1}`;
      store.set(id, { title, body, kind, periodStart, late, createdAt: `${now}T01:00:00Z` });
      return { ok: true, id, late };
    },
    async list(): Promise<ReportRow[]> {
      return [...store].reverse().map(([id, r]) => ({ id, title: r.title, createdAt: r.createdAt, kind: r.kind, periodStart: r.periodStart, late: r.late }));
    },
    async get(id) { const r = store.get(id); return r ? { ok: true, title: r.title, body: r.body } : { ok: false, status: 404 }; },
    async remove(id) { return store.delete(id); },
    async mySchedule() { return { start: FAKE_START, current: periodOf(FAKE_START, today()), termEnd: null }; },
  };
}
