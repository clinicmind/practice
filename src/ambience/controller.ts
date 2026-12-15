// The part of the sound system that lives in the main bundle: small, no audio code. It decides WHEN sound plays.
// The engine that makes the sound is fetched with a dynamic import, the first time the learner presses the button.
//
// Sound plays only when all of these hold:  the learner pressed "on" on this page load (browsers allow nothing else),
// they want it on, this page is one where sound belongs, and the tab is in front. Anything else fades it out.

import { trackTyping } from './ducking';
import { loadPrefs, savePrefs } from './prefs';
import { clampVolume, sceneFor } from './scenes';
import type { AmbienceEngine, AmbiencePrefs, AmbienceState, PickableSceneId, SceneId } from './types';

export interface EngineModule { createEngine(opts: { context: AudioContext }): AmbienceEngine }

export interface ControllerDeps {
  storage: Storage | null;
  doc: Document;
  /** Called inside the learner's press (browsers require that). Returns null when the browser cannot make sound. */
  createContext: () => AudioContext | null;
  loadEngine: () => Promise<EngineModule>;
}

export interface AmbienceController {
  getState(): AmbienceState;
  subscribe(fn: () => void): () => void;
  /** Listens for tab visibility and for writing (ducking). Returns a function that stops listening. */
  attach(): () => void;
  /** Tells the controller which page the learner is on. */
  setContext(c: { visible: boolean; stage: string | undefined }): void;
  /** The main button: on if it was off (or waiting to be resumed), off if it was on. */
  toggle(): void;
  setScene(scene: PickableSceneId): void;
  setVolume(volume: number): void;
  dismissHint(): void;
  /** The level-complete bell. Silent unless a soundscape is playing. */
  chime(): void;
  dispose(): void;
}

export function createAmbienceController(deps: ControllerDeps): AmbienceController {
  const { doc } = deps;
  let prefs: AmbiencePrefs = loadPrefs(deps.storage);
  let visible = false;
  let stage: string | undefined;
  let unlocked = false; // the learner has pressed "on" during this page load
  let hidden = doc.visibilityState === 'hidden';
  let typing = false;
  let failed = false;
  let context: AudioContext | null = null;
  let engine: AmbienceEngine | null = null;
  let loading: Promise<void> | null = null;
  let engineOn = false;
  let engineScene: SceneId | null = null;
  let sentDucked = false;
  let disposed = false;
  let lastChime = -Infinity;
  const listeners = new Set<() => void>();

  const sceneNow = (): SceneId => sceneFor(stage, prefs.scene);
  const wantsSound = () => unlocked && prefs.on && visible && !hidden && !failed;

  const compute = (): AmbienceState => {
    const want = wantsSound();
    return {
      prefs,
      scene: sceneNow(),
      playing: want && engine !== null && engineOn,
      loading: want && engine === null,
      failed,
      visible,
      resumable: prefs.on && !unlocked,
      showHint: visible && !prefs.hintSeen && !prefs.on,
    };
  };
  let snapshot = compute();
  const commit = () => { snapshot = compute(); listeners.forEach((fn) => fn()); };
  const save = () => savePrefs(deps.storage, prefs);

  function loadEngine() {
    if (loading || engine) return;
    loading = deps.loadEngine().then(
      (mod) => {
        loading = null;
        if (disposed || !context) return;
        engine = mod.createEngine({ context });
        reconcile();
      },
      () => { loading = null; failed = true; commit(); },
    );
  }

  /** Brings the engine in line with what should be happening now. Safe to call as often as needed. */
  function reconcile() {
    if (wantsSound()) {
      if (!engine) { loadEngine(); }
      else {
        if (!engineOn) {
          engine.setVolume(prefs.volume);
          engine.start(sceneNow());
          engineOn = true;
          engineScene = sceneNow();
        } else if (engineScene !== sceneNow()) {
          engine.setScene(sceneNow());
          engineScene = sceneNow();
        }
        if (sentDucked !== typing) { engine.setDucked(typing); sentDucked = typing; }
      }
    } else if (engine && engineOn) {
      void engine.fadeOut();
      engineOn = false;
    } else if (!engine && context) {
      // The press woke the context, but the sound code has not arrived (or the learner has already moved on).
      // Put the context back to sleep so nothing idles in the background; engine.start() wakes it again.
      try { void context.suspend()?.catch(() => {}); } catch { /* nothing to suspend */ }
    }
    commit();
  }

  return {
    getState: () => snapshot,
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },

    attach() {
      const onVisibility = () => { hidden = doc.visibilityState === 'hidden'; reconcile(); };
      doc.addEventListener('visibilitychange', onVisibility);
      const stopTyping = trackTyping(doc, (t) => { typing = t; reconcile(); });
      hidden = doc.visibilityState === 'hidden';
      return () => { doc.removeEventListener('visibilitychange', onVisibility); stopTyping(); };
    },

    setContext(c) {
      if (c.visible === visible && c.stage === stage) return;
      visible = c.visible;
      stage = c.stage;
      reconcile();
    },

    toggle() {
      if (unlocked && prefs.on) {
        prefs = { ...prefs, on: false };
        save();
        reconcile();
        return;
      }
      failed = false;
      prefs = { ...prefs, on: true, hintSeen: true };
      unlocked = true;
      if (!context) {
        try { context = deps.createContext(); } catch { context = null; }
        // Made here, inside the press: some browsers refuse to start sound that was not started by a press.
        try { void context?.resume().catch(() => {}); } catch { /* resumed again by the engine */ }
      }
      if (!context) { failed = true; prefs = { ...prefs, on: false }; }
      save();
      reconcile();
    },

    setScene(scene) {
      prefs = { ...prefs, scene };
      save();
      reconcile();
    },

    setVolume(v) {
      prefs = { ...prefs, volume: clampVolume(v) };
      save();
      engine?.setVolume(prefs.volume);
      commit();
    },

    dismissHint() {
      prefs = { ...prefs, hintSeen: true };
      save();
      commit();
    },

    chime() {
      // Once per finished level: React may mount the card twice in development, and one bell is enough.
      const now = Date.now();
      if (!snapshot.playing || now - lastChime < 1500) return;
      lastChime = now;
      engine?.chime();
    },

    dispose() {
      disposed = true;
      listeners.clear();
      engine?.dispose();
      engine = null;
    },
  };
}

/** The real thing: the browser's AudioContext, and the engine fetched on demand. */
export function createDefaultController(): AmbienceController {
  let storage: Storage | null = null;
  try { storage = globalThis.localStorage ?? null; } catch { storage = null; }
  return createAmbienceController({
    storage,
    doc: document,
    createContext: () => {
      const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      return Ctor ? new Ctor({ latencyHint: 'playback' }) : null; // 'playback': the gentlest on the battery
    },
    loadEngine: () => import('./engine'),
  });
}
