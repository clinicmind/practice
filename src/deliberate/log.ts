/**
 * The practice log: one line per finished round (a level of a module), with the aim the student set
 * and how hard it felt. It stays in this browser only (localStorage), like the review notes.
 */
export const LOG_KEY = 'cm.practice.log.v1';
export const LOG_MAX = 200;
export const EFFORTS = ['easy', 'stretch', 'tooMuch'] as const;
export type Effort = (typeof EFFORTS)[number];

export interface LogEntry { at: string; stage: string; module: string; title?: string; level: string; aim: string; effort: Effort }

export function loadLog(storage: Storage = globalThis.localStorage): LogEntry[] {
  try {
    const raw = storage.getItem(LOG_KEY);
    if (!raw) return [];
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((e): e is LogEntry => !!e && typeof e.at === 'string' && typeof e.module === 'string' && (EFFORTS as readonly string[]).includes(e.effort));
  } catch {
    return [];
  }
}

export function appendLog(entry: LogEntry, storage: Storage = globalThis.localStorage): void {
  try {
    const clean = { ...entry, aim: entry.aim.trim().slice(0, 300) };
    storage.setItem(LOG_KEY, JSON.stringify([...loadLog(storage), clean].slice(-LOG_MAX)));
  } catch {
    // Private mode or a full disk: the round still counts on screen, it just is not remembered.
  }
}

export function clearLog(storage: Storage = globalThis.localStorage): void {
  try { storage.removeItem(LOG_KEY); } catch { /* nothing to clear */ }
}

/** Rounds in the last seven days, and how they felt. */
export function weekSummary(entries: readonly LogEntry[], now = new Date()): { rounds: number } & Record<Effort, number> {
  const since = now.getTime() - 7 * 86_400_000;
  const recent = entries.filter((e) => Date.parse(e.at) >= since && Date.parse(e.at) <= now.getTime());
  const out = { rounds: recent.length, easy: 0, stretch: 0, tooMuch: 0 };
  for (const e of recent) out[e.effort] += 1;
  return out;
}

/** Days in the last seven with at least one round. The rhythm suggestion is about days, not rounds. */
export function practiceDays(entries: readonly LogEntry[], now = new Date()): number {
  const since = now.getTime() - 7 * 86_400_000;
  const days = new Set<string>();
  for (const e of entries) {
    const t = Date.parse(e.at);
    if (t >= since && t <= now.getTime()) {
      const d = new Date(t);
      days.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    }
  }
  return days.size;
}
