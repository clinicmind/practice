import type { PickableSceneId, SceneId } from './types';

// Small constants only: this file is in the main bundle. The sound itself (engine, scenes, noise) loads on first press.

export const SCENE_IDS: readonly PickableSceneId[] = ['room', 'garden', 'rain'];
/** A soundscape a learner can pick (and so can be saved as their choice). `dawn` is not one. */
export const isSceneId = (v: unknown): v is PickableSceneId => v === 'room' || v === 'garden' || v === 'rain';

/** Master level at the default setting. Quiet: a background, not a feature. */
export const DEFAULT_VOLUME = 0.25;
/** The slider's top. Above this the sound is no longer background. */
export const MAX_VOLUME = 0.6;

export const clampVolume = (v: number): number => (Number.isFinite(v) ? Math.min(MAX_VOLUME, Math.max(0, v)) : 0);

/** Each course stage has a soundscape of its own until the learner picks one. */
export function defaultSceneFor(stage: string | undefined): PickableSceneId {
  if (stage === 'eft') return 'garden';
  if (stage === 'dbt') return 'rain';
  return 'room';
}

/** The prologue's pseudo-stage (see routes.ts). It has music of its own. */
export const PROLOGUE_STAGE = 'prologue';

/** What plays on a page: the prologue always plays dawn; elsewhere the learner's choice, or the stage's default. */
export function sceneFor(stage: string | undefined, chosen: PickableSceneId | null): SceneId {
  if (stage === PROLOGUE_STAGE) return 'dawn';
  return chosen ?? defaultSceneFor(stage);
}
