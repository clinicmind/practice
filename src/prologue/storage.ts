/**
 * What the prologue keeps: when it was finished and the one sentence the student wrote to themself.
 * It stays in this browser only (localStorage). It is never sent anywhere or written to the database.
 */
export const PROLOGUE_KEY = 'cm.practice.prologue.v1';
export const NOTE_MAX = 500;

export interface PrologueRecord { completedAt: string; note: string }

export function loadPrologue(storage: Storage = globalThis.localStorage): PrologueRecord | null {
  try {
    const raw = storage.getItem(PROLOGUE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<PrologueRecord>;
    if (typeof v.completedAt !== 'string' || typeof v.note !== 'string') return null;
    return { completedAt: v.completedAt, note: v.note };
  } catch {
    return null;
  }
}

export function savePrologue(rec: PrologueRecord, storage: Storage = globalThis.localStorage): void {
  try {
    storage.setItem(PROLOGUE_KEY, JSON.stringify({ completedAt: rec.completedAt, note: rec.note.trim().slice(0, NOTE_MAX) }));
  } catch {
    // Private mode or a full disk: the prologue still works, it just is not remembered.
  }
}
