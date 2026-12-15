/** The soundscapes a learner can pick. */
export type PickableSceneId = 'room' | 'garden' | 'rain';
/** Every soundscape: the three to pick from, and `dawn`, the music composed for the prologue (it always plays there). */
export type SceneId = PickableSceneId | 'dawn';

export interface EngineState {
  /** True from start() until fadeOut(): the learner is meant to hear it. */
  running: boolean;
  scene: SceneId | null;
  volume: number;
  ducked: boolean;
}

/** What the controller needs from the sound engine (the engine itself is loaded on demand). */
export interface AmbienceEngine {
  /** Fades the soundscape in (from silence, over 3 s). Resumes the context. A second call while running does nothing. */
  start(scene: SceneId): void;
  /** Crossfades to another soundscape over 4 s. Before start() it only remembers the choice. */
  setScene(scene: SceneId): void;
  setVolume(volume: number): void;
  /** True lowers the level to 40% over 2 s; false brings it back the same way. */
  setDucked(ducked: boolean): void;
  /** Fades to silence over 2.5 s, then suspends the context so nothing runs in the background. */
  fadeOut(): Promise<void>;
  /** A soft two-note bell. Returns false (and plays nothing) when no soundscape is playing. */
  chime(): boolean;
  /** Schedules whatever the current soundscape wants to play before `time` (audio clock seconds). Used by the offline renderer. */
  planUntil(time: number): void;
  dispose(): void;
  getState(): EngineState;
}

export interface AmbiencePrefs {
  /** The learner wants sound. A saved `on` never starts sound by itself: it waits for a press. */
  on: boolean;
  /** The learner's own choice. Null means "follow the stage". */
  scene: PickableSceneId | null;
  volume: number;
  /** The one-time "you can turn on a soundscape" hint has been seen or dismissed. */
  hintSeen: boolean;
}

export interface AmbienceState {
  prefs: AmbiencePrefs;
  /** The soundscape in use: the learner's choice, or the default for the stage. */
  scene: SceneId;
  playing: boolean;
  /** Pressed, and the sound code is still downloading. */
  loading: boolean;
  /** The browser cannot make sound, or the sound code did not load. */
  failed: boolean;
  /** This page is one where sound belongs (a practice page for a student or self-study learner). */
  visible: boolean;
  /** Sound was on last time; it waits for one press (browsers do not allow sound to start by itself). */
  resumable: boolean;
  showHint: boolean;
}
