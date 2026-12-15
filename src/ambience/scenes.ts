import type { SceneId } from './types';

// Small constants only: this file is in the main bundle. The sound itself (engine, scenes, noise) loads on first press.

export const SCENE_IDS: readonly SceneId[] = ['room', 'garden', 'rain'];
export const isSceneId = (v: unknown): v is SceneId => v === 'room' || v === 'garden' || v === 'rain';

/** Master level at the default setting. Quiet: a background, not a feature. */
export const DEFAULT_VOLUME = 0.25;
/** The slider's top. Above this the sound is no longer background. */
export const MAX_VOLUME = 0.6;

export const clampVolume = (v: number): number => (Number.isFinite(v) ? Math.min(MAX_VOLUME, Math.max(0, v)) : 0);

/** Each course stage has a soundscape of its own until the learner picks one. */
export function defaultSceneFor(stage: string | undefined): SceneId {
  if (stage === 'eft') return 'garden';
  if (stage === 'dbt') return 'rain';
  return 'room';
}
