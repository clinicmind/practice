/**
 * What the service worker last told the page, for <PwaBanner>. A tiny store so the registration code
 * (outside React) and the banner (inside) need not know about each other.
 */
export type PwaState =
  | { kind: 'none' }
  | { kind: 'update'; apply: () => void }
  | { kind: 'offlineReady' };

/** "Ready to use offline" is told once on this device. Shown once = remembered, so a later visit never shows it again. */
export const OFFLINE_SEEN_KEY = 'cm.pwa.offline-seen.v1';
const offlineSeen = (): boolean => { try { return localStorage.getItem(OFFLINE_SEEN_KEY) === '1'; } catch { return false; } };
const markOfflineSeen = () => { try { localStorage.setItem(OFFLINE_SEEN_KEY, '1'); } catch { /* it may show once more next time */ } };

let state: PwaState = { kind: 'none' };
const listeners = new Set<() => void>();
const set = (s: PwaState) => { state = s; listeners.forEach((l) => l()); };

export const pwaStatus = {
  get: (): PwaState => state,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  /** A new version is installed and waiting. `apply` activates it and reloads the page. */
  needRefresh(apply: () => void) { set({ kind: 'update', apply }); },
  offlineReady() {
    if (state.kind === 'update' || offlineSeen()) return;
    markOfflineSeen();
    set({ kind: 'offlineReady' });
  },
  dismiss() { set({ kind: 'none' }); },
  reset() { set({ kind: 'none' }); },
};
