/**
 * Self-study mode: someone who chose "practice without an account" on the sign-in page.
 * The choice is a flag in this browser; progress lives in the ordinary browser store (cm.practice.v1).
 * Nothing about a guest ever reaches the database.
 *
 * Flag values: 'on' (a guest now), 'declined' (signed in to a class and chose not to bring this device's
 * answers along; they stay on this device, and the question is not asked again).
 */
export const GUEST_KEY = 'cm.guest.v1';

export type GuestFlag = 'on' | 'declined' | null;

export function readGuestFlag(storage: Pick<Storage, 'getItem'>): GuestFlag {
  try {
    const v = storage.getItem(GUEST_KEY);
    return v === 'on' || v === 'declined' ? v : null;
  } catch {
    return null;
  }
}

export function writeGuestFlag(storage: Pick<Storage, 'setItem' | 'removeItem'>, v: GuestFlag): void {
  try {
    if (v === null) storage.removeItem(GUEST_KEY);
    else storage.setItem(GUEST_KEY, v);
  } catch {
    /* private mode: the choice lasts until the page closes (kept in memory by the caller) */
  }
}
