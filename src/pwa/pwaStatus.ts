/**
 * What the service worker last told the page, for <PwaBanner>. A tiny store so the registration code
 * (outside React) and the banner (inside) need not know about each other.
 */
export type PwaState =
  | { kind: 'none' }
  | { kind: 'update'; apply: () => void }
  | { kind: 'offlineReady' };

let state: PwaState = { kind: 'none' };
const listeners = new Set<() => void>();
const set = (s: PwaState) => { state = s; listeners.forEach((l) => l()); };

export const pwaStatus = {
  get: (): PwaState => state,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  /** A new version is installed and waiting. `apply` activates it and reloads the page. */
  needRefresh(apply: () => void) { set({ kind: 'update', apply }); },
  offlineReady() { if (state.kind !== 'update') set({ kind: 'offlineReady' }); },
  dismiss() { set({ kind: 'none' }); },
  reset() { set({ kind: 'none' }); },
};
