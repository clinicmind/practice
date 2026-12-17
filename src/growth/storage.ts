import { z } from 'zod';
import { GOAL_VALUES } from './rhythm';
import type { CheckIn } from './schedule';

/**
 * The student's own growth settings and notes, in this browser only (localStorage). Nothing here is sent anywhere,
 * and nothing here is read by the pass rules. Every key starts with GROWTH_PREFIX, so all of it can be cleared at once.
 */
export const GROWTH_PREFIX = 'cm.practice.growth';
export const SETTINGS_KEY = `${GROWTH_PREFIX}.settings.v1`;
export const CHECKINS_KEY = `${GROWTH_PREFIX}.checkins.v1`;
export const SEEN_KEY = `${GROWTH_PREFIX}.badges-seen.v1`;
export const MOMENTS_KEY = `${GROWTH_PREFIX}.moments.v1`;
export const NOTES_KEY = `${GROWTH_PREFIX}.notes.v1`;
export const MAX_PLAN = 200;
export const MAX_NOTE = 1000;
export const MAX_CHECKINS = 1000;

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SettingsSchema = z.object({
  goal: z.number().refine((g) => GOAL_VALUES.includes(g)).optional(),
  plan: z.string().optional(),
  paused: z.array(dayKey).optional(),
  reminder: z.object({ weekday: z.number().int().min(0).max(6), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }).optional(),
});
export type GrowthSettings = z.infer<typeof SettingsSchema>;
const CheckInSchema = z.object({ itemId: z.string().min(1), at: z.string().min(1), met: z.number().int().min(0).max(3) });
const NoteSchema = z.object({ then: z.string(), next: z.string() });
export type ThenNowNote = z.infer<typeof NoteSchema>;

function read(storage: Storage, key: string): unknown {
  try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) : undefined; } catch { return undefined; }
}
function write(storage: Storage, key: string, value: unknown): void {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* private mode or a full disk: it works on screen, just not remembered */ }
}
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Fields that do not make sense are dropped one by one, so one bad value does not lose the others. */
export function loadSettings(storage: Storage): GrowthSettings {
  const raw = read(storage, SETTINGS_KEY);
  if (!raw || typeof raw !== 'object') return {};
  const out: GrowthSettings = {};
  for (const k of ['goal', 'plan', 'paused', 'reminder'] as const) {
    const one = SettingsSchema.pick({ [k]: true } as { [K in typeof k]: true }).safeParse({ [k]: (raw as Record<string, unknown>)[k] });
    if (one.success && one.data[k] !== undefined) Object.assign(out, one.data);
  }
  return out;
}

export function saveSettings(storage: Storage, patch: Partial<GrowthSettings>): GrowthSettings {
  const next = { ...loadSettings(storage), ...patch };
  if (typeof next.plan === 'string') next.plan = next.plan.trim().slice(0, MAX_PLAN);
  if (next.plan === '') delete next.plan;
  if (next.paused) next.paused = [...new Set(next.paused)].sort().slice(-60);
  write(storage, SETTINGS_KEY, next);
  return next;
}

export function loadCheckIns(storage: Storage): CheckIn[] {
  const v = read(storage, CHECKINS_KEY);
  return Array.isArray(v) ? v.flatMap((e) => { const r = CheckInSchema.safeParse(e); return r.success ? [r.data] : []; }) : [];
}
export function addCheckIn(storage: Storage, c: CheckIn): void {
  write(storage, CHECKINS_KEY, [...loadCheckIns(storage), { itemId: c.itemId, at: c.at, met: c.met }].slice(-MAX_CHECKINS));
}

export const loadSeen = (storage: Storage): string[] => strings(read(storage, SEEN_KEY));
export function markSeen(storage: Storage, ids: readonly string[]): void {
  const now = loadSeen(storage);
  const add = ids.filter((id) => !now.includes(id));
  if (add.length) write(storage, SEEN_KEY, [...now, ...add]);
}

export const loadMoments = (storage: Storage): string[] => strings(read(storage, MOMENTS_KEY));
/** True the first time a moment (stage/module/level) is marked: only then is there confetti. */
export function markMoment(storage: Storage, key: string): boolean {
  const now = loadMoments(storage);
  if (now.includes(key)) return false;
  write(storage, MOMENTS_KEY, [...now, key].slice(-500));
  return true;
}

export function loadNotes(storage: Storage): Record<string, ThenNowNote> {
  const v = read(storage, NOTES_KEY);
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, ThenNowNote> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) { const r = NoteSchema.safeParse(n); if (r.success) out[k] = r.data; }
  return out;
}
export function saveNote(storage: Storage, slug: string, note: ThenNowNote): void {
  write(storage, NOTES_KEY, { ...loadNotes(storage), [slug]: { then: note.then.slice(0, MAX_NOTE), next: note.next.slice(0, MAX_NOTE) } });
}

export function clearGrowth(storage: Storage): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k?.startsWith(GROWTH_PREFIX)) keys.push(k); }
    for (const k of keys) storage.removeItem(k);
  } catch { /* nothing to clear */ }
}
