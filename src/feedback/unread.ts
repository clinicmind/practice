import type { FeedbackCore } from './model';

/** Which feedback this student has already looked at, per account, on this device. Only a convenience: it never leaves the browser. */
const key = (userId: string) => `cm.feedback.seen.v1:${userId}`;

function read(storage: Storage, userId: string): Record<string, string> {
  try {
    const v: unknown = JSON.parse(storage.getItem(key(userId)) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Released feedback not seen yet, or changed since it was seen. */
export function unreadIds(storage: Storage, userId: string, rows: FeedbackCore[]): string[] {
  const seen = read(storage, userId);
  return rows.filter((r) => typeof seen[r.id] !== 'string' || seen[r.id]! < r.updatedAt).map((r) => r.id);
}

export function markSeen(storage: Storage, userId: string, rows: FeedbackCore[]): void {
  try {
    const seen = read(storage, userId);
    for (const r of rows) seen[r.id] = r.updatedAt;
    storage.setItem(key(userId), JSON.stringify(seen));
  } catch {
    // Private mode or a full disk: the badge simply shows again next time.
  }
}
