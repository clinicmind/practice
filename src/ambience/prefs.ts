import { DEFAULT_VOLUME, clampVolume, isSceneId } from './scenes';
import type { AmbiencePrefs } from './types';

/** A device preference, not learner data: it stays in this browser and is never sent anywhere. */
export const PREFS_KEY = 'cm-ambience';

export const DEFAULT_PREFS: AmbiencePrefs = { on: false, scene: null, volume: DEFAULT_VOLUME, hintSeen: false };

export function loadPrefs(storage: Storage | null | undefined): AmbiencePrefs {
  try {
    const raw = storage?.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object') return { ...DEFAULT_PREFS };
    const o = v as Record<string, unknown>;
    return {
      on: o.on === true,
      scene: isSceneId(o.scene) ? o.scene : null,
      volume: typeof o.volume === 'number' ? clampVolume(o.volume) : DEFAULT_VOLUME,
      hintSeen: o.hintSeen === true,
    };
  } catch {
    return { ...DEFAULT_PREFS }; // blocked storage, or garbled data
  }
}

export function savePrefs(storage: Storage | null | undefined, prefs: AmbiencePrefs): void {
  try { storage?.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* blocked or full: the choice just does not last */ }
}
