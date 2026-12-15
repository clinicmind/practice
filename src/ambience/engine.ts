// The sound engine. Loaded on demand (dynamic import) the first time the learner turns the sound on.
// It takes an AudioContext that already exists; it never makes one, so nothing here can start sound by itself.
//
// Signal path:  scene -> bus -> duck -> master -> limiter -> speakers
//               scene reverb send -> convolver (generated room) -> bus
//
// Timings (seconds). Every one of them is 2 or more: nothing in the sound changes level suddenly.
//   FADE_IN 3 · FADE_OUT 2.5 · CROSSFADE 4 · DUCK 2.   (The volume slider is the one exception: 0.3 s, so it feels direct.)

import { DEFAULT_VOLUME, clampVolume } from './scenes';
import { brownNoise, impulseResponse, makeLoopable, pinkNoise } from './noise';
import { SCENE_BUILDERS, playBell, type SceneEnv, type SceneHandle } from './sceneBuilders';
import type { AmbienceEngine, SceneId } from './types';

export const FADE_IN = 3;
export const FADE_OUT = 2.5;
export const CROSSFADE = 4;
export const DUCK_SECONDS = 2;
export const DUCK_LEVEL = 0.4;
const SLIDER_SECONDS = 0.3;
const NOISE_SECONDS = 10;
const NOISE_BLEND = 1;
const PLAN_AHEAD = 4;

export interface EngineOptions {
  context: AudioContext;
  /** Defaults to Math.random. Tests and the preview renderer pass a seeded one so the sound repeats exactly. */
  random?: () => number;
}

interface Graph { bus: GainNode; duck: GainNode; master: GainNode; conv: ConvolverNode; chimeOut: GainNode; chimeSend: GainNode }
interface Live { id: SceneId; gain: GainNode; send: GainNode; handle: SceneHandle }

export function createEngine({ context: ctx, random = Math.random }: EngineOptions): AmbienceEngine {
  let graph: Graph | null = null;
  let current: Live | null = null;
  let pendingScene: SceneId | null = null;
  let running = false;
  let ducked = false;
  let volume = DEFAULT_VOLUME;
  let token = 0; // a start() after a fadeOut() cancels that fadeOut's pending suspend
  let planner: ReturnType<typeof setInterval> | undefined;
  const noiseCache = new Map<'pink' | 'brown', AudioBuffer>();

  /** Moves a level to `to` over `secs` seconds, starting from wherever it is now. */
  function ramp(p: AudioParam, to: number, secs: number) {
    const t = ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(to, t + secs);
  }

  function fill(n: number, make: (len: number) => [Float32Array, Float32Array]) {
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    const [l, r] = make(n);
    buf.getChannelData(0).set(l);
    buf.getChannelData(1).set(r);
    return buf;
  }

  function noise(kind: 'pink' | 'brown'): AudioBuffer {
    let buf = noiseCache.get(kind);
    if (!buf) {
      const n = Math.floor(ctx.sampleRate * NOISE_SECONDS);
      const blend = Math.floor(ctx.sampleRate * NOISE_BLEND);
      const gen = kind === 'pink' ? pinkNoise : brownNoise;
      buf = fill(n, () => [makeLoopable(gen(n + blend, random), blend), makeLoopable(gen(n + blend, random), blend)]);
      noiseCache.set(kind, buf);
    }
    return buf;
  }

  function ensureGraph(): Graph {
    if (graph) return graph;
    const bus = ctx.createGain();
    const duck = ctx.createGain();
    duck.gain.value = ducked ? DUCK_LEVEL : 1;
    const master = ctx.createGain();
    master.gain.value = 0;
    // A safety net, not an effect: it only works if something gets loud.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 12;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.01;
    limiter.release.value = 0.4;
    bus.connect(duck);
    duck.connect(master);
    master.connect(limiter);
    limiter.connect(ctx.destination);
    // The room: a generated reverb tail, about 3 seconds long.
    const conv = ctx.createConvolver();
    conv.buffer = fill(Math.floor(ctx.sampleRate * 3.2), (n) => impulseResponse(ctx.sampleRate, n / ctx.sampleRate, 2.6, random));
    const wet = ctx.createGain();
    wet.gain.value = 0.9;
    conv.connect(wet);
    wet.connect(bus);
    const chimeOut = ctx.createGain();
    chimeOut.connect(bus);
    const chimeSend = ctx.createGain();
    chimeSend.connect(conv);
    graph = { bus, duck, master, conv, chimeOut, chimeSend };
    return graph;
  }

  function build(id: SceneId, immediate: boolean): Live {
    const g = ensureGraph();
    const gain = ctx.createGain();
    const send = ctx.createGain();
    gain.gain.value = immediate ? 1 : 0;
    send.gain.value = immediate ? 1 : 0;
    gain.connect(g.bus);
    send.connect(g.conv);
    const env: SceneEnv = { ctx, out: gain, reverbIn: send, random, noise };
    const handle = SCENE_BUILDERS[id](env);
    if (!immediate) { ramp(gain.gain, 1, CROSSFADE); ramp(send.gain, 1, CROSSFADE); }
    return { id, gain, send, handle };
  }

  function retire(old: Live, secs: number) {
    ramp(old.gain.gain, 0, secs);
    ramp(old.send.gain, 0, secs);
    old.handle.stop(ctx.currentTime + secs + 0.5);
    setTimeout(() => { try { old.gain.disconnect(); old.send.disconnect(); } catch { /* already gone */ } }, (secs + 1) * 1000);
  }

  function planUntil(time: number) { current?.handle.plan(time); }
  function startPlanner() {
    if (planner) return;
    planner = setInterval(() => planUntil(ctx.currentTime + PLAN_AHEAD), 1000);
    planUntil(ctx.currentTime + PLAN_AHEAD);
  }
  function stopPlanner() { if (planner) { clearInterval(planner); planner = undefined; } }

  return {
    start(scene) {
      token++;
      const g = ensureGraph();
      try { void ctx.resume()?.catch?.(() => {}); } catch { /* an offline context has nothing to resume */ }
      if (running) { if (current?.id !== scene) this.setScene(scene); return; }
      if (current && current.id !== scene) { retire(current, 0.1); current = null; } // it was suspended: swap without a fade
      current ??= build(scene, true);
      pendingScene = null;
      running = true;
      ramp(g.master.gain, volume, FADE_IN);
      startPlanner();
    },

    setScene(scene) {
      if (!running || !current) { pendingScene = scene; return; }
      if (current.id === scene) return;
      retire(current, CROSSFADE);
      current = build(scene, false);
    },

    setVolume(v) {
      volume = clampVolume(v);
      if (graph && running) ramp(graph.master.gain, volume, SLIDER_SECONDS);
    },

    setDucked(d) {
      if (d === ducked) return;
      ducked = d;
      if (graph) ramp(graph.duck.gain, d ? DUCK_LEVEL : 1, DUCK_SECONDS);
    },

    fadeOut() {
      if (!running || !graph) return Promise.resolve();
      running = false;
      const mine = ++token;
      stopPlanner();
      ramp(graph.master.gain, 0, FADE_OUT);
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          // Suspended only once the fade is done, and only if nobody has started it again meanwhile.
          const done = token === mine ? ctx.suspend?.().catch(() => {}) : undefined;
          void Promise.resolve(done).then(() => resolve());
        }, (FADE_OUT + 0.2) * 1000);
      });
    },

    chime() {
      if (!running || !graph) return false;
      const base = { ctx, out: graph.chimeOut, reverbIn: graph.chimeSend, random };
      const t = ctx.currentTime + 0.05;
      playBell(base, 587.33, t, 0.09, 5); // D5, then the A above it: an open fifth, like a door closing softly
      playBell(base, 880, t + 0.45, 0.07, 5.5);
      return true;
    },

    planUntil,

    dispose() {
      running = false;
      token++;
      stopPlanner();
      current = null;
      void Promise.resolve(ctx.close?.()).catch(() => {});
    },

    getState: () => ({ running, scene: current?.id ?? pendingScene, volume, ducked }),
  };
}
