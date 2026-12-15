// The three soundscapes. Each is a small web of oscillators, noise and filters, built live in the browser.
// Rules every scene follows: no beat, no melody to remember, nothing sudden. Anything that moves does so slowly
// (LFOs below 0.1 Hz), and every level change the engine makes is a ramp of 2 seconds or more.
//
// To tune the sound, change the numbers marked LEVEL (how loud), TONE (the pitch and colour) and MOTION (how slowly it moves).

import type { SceneId } from './types';

export interface SceneEnv {
  ctx: BaseAudioContext;
  /** Where the dry sound goes. The engine fades this node when the scene starts and stops. */
  out: AudioNode;
  /** Where the reverb send goes. Faded together with `out`. */
  reverbIn: AudioNode;
  random: () => number;
  /** A looping noise buffer, made once per engine. */
  noise: (kind: 'pink' | 'brown') => AudioBuffer;
}

export interface SceneHandle {
  /** Schedules what this scene wants to play before `until` (audio clock seconds). */
  plan(until: number): void;
  /** Stops every source at the given audio time. */
  stop(at: number): void;
}

type Source = OscillatorNode | AudioBufferSourceNode;

/** A slow wobble: an oscillator below audible pitch, scaled by `depth`, added to `target`. */
function lfo(ctx: BaseAudioContext, hz: number, depth: number, target: AudioParam, sources: Source[]) {
  const osc = ctx.createOscillator();
  osc.frequency.value = hz;
  const g = ctx.createGain();
  g.gain.value = depth;
  osc.connect(g);
  g.connect(target);
  osc.start();
  sources.push(osc);
}

function tone(ctx: BaseAudioContext, to: AudioNode, sources: Source[], freq: number, type: OscillatorType, level: number, driftHz: number) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = level;
  osc.connect(g);
  g.connect(to);
  lfo(ctx, driftHz, 5, osc.detune, sources); // MOTION: the pitch drifts a few cents, so the tone breathes
  osc.start();
  sources.push(osc);
}

function loopingNoise(env: SceneEnv, kind: 'pink' | 'brown', sources: Source[]) {
  const src = env.ctx.createBufferSource();
  src.buffer = env.noise(kind);
  src.loop = true;
  src.start(env.ctx.currentTime, env.random() * src.buffer.duration); // a different place in the loop each time
  sources.push(src);
  return src;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.5) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function gainNode(ctx: BaseAudioContext, level: number) {
  const g = ctx.createGain();
  g.gain.value = level;
  return g;
}

/** 診室: a warm, low, open chord (A, E, B: no third, so it is neither happy nor sad) and a little air. */
function room(env: SceneEnv): SceneHandle {
  const { ctx, out, reverbIn } = env;
  const sources: Source[] = [];
  const lp = filter(ctx, 'lowpass', 620, 0.4); // TONE: lower is warmer and duller
  lp.connect(out);
  const send = gainNode(ctx, 0.35); // LEVEL: how much reverb
  lp.connect(send);
  send.connect(reverbIn);
  lfo(ctx, 0.021, 200, lp.frequency, sources); // MOTION: the brightness rises and falls over about a minute
  tone(ctx, lp, sources, 110, 'sine', 0.17, 0.041); // LEVEL
  tone(ctx, lp, sources, 164.81, 'triangle', 0.07, 0.057);
  tone(ctx, lp, sources, 246.94, 'sine', 0.05, 0.073);
  // The air of the room.
  const air = loopingNoise(env, 'pink', sources);
  const airLp = filter(ctx, 'lowpass', 450);
  const airGain = gainNode(ctx, 0.06); // LEVEL
  air.connect(airLp);
  airLp.connect(airGain);
  airGain.connect(out);
  lfo(ctx, 0.031, 0.015, airGain.gain, sources);
  return { plan() {}, stop(at) { sources.forEach((s) => s.stop(at)); } };
}

// A major pentatonic (D E F# A B): any two notes sound fine together, which is why nothing here can clash.
const PENTATONIC = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99];

/** One struck bell: a pure tone plus two faint, faster-fading overtones, panned a little, sent through the reverb. */
export function playBell(env: Pick<SceneEnv, 'ctx' | 'out' | 'reverbIn' | 'random'>, freq: number, at: number, peak: number, decay: number) {
  const { ctx, out, reverbIn, random } = env;
  // Placed a little left or right. A browser without a stereo panner (older Safari) plays it in the middle instead.
  let pan: AudioNode;
  if (typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = (random() * 2 - 1) * 0.4;
    pan = p;
  } else {
    pan = ctx.createGain();
  }
  pan.connect(out);
  const send = gainNode(ctx, 0.7); // LEVEL: how much of the bell goes into the reverb
  pan.connect(send);
  send.connect(reverbIn);
  // [overtone ratio, loudness, how much faster it fades]. 2.76 is not a whole number: that is what makes it a bell.
  for (const [ratio, amp, shorter] of [[1, 1, 1], [2, 0.28, 0.6], [2.76, 0.12, 0.35]] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    const env2 = ctx.createGain();
    const end = at + decay * shorter;
    env2.gain.setValueAtTime(0, at);
    env2.gain.linearRampToValueAtTime(peak * amp, at + 0.05);
    env2.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(env2);
    env2.connect(pan);
    osc.start(at);
    osc.stop(end + 0.1);
  }
}

/** 庭園: a faint pad underneath, and every 6 to 15 seconds one or two bells, left to ring out. */
function garden(env: SceneEnv): SceneHandle {
  const { ctx, out, reverbIn, random } = env;
  const sources: Source[] = [];
  const lp = filter(ctx, 'lowpass', 480, 0.4);
  lp.connect(out);
  const send = gainNode(ctx, 0.5);
  lp.connect(send);
  send.connect(reverbIn);
  lfo(ctx, 0.017, 120, lp.frequency, sources);
  tone(ctx, lp, sources, 146.83, 'sine', 0.06, 0.047); // LEVEL: the pad is meant to be barely there
  tone(ctx, lp, sources, 220, 'sine', 0.04, 0.061);

  let next: number | null = null;
  let last = -1;
  let stopped = false;
  const pick = () => { let i: number; do { i = Math.floor(random() * PENTATONIC.length); } while (i === last); last = i; return PENTATONIC[i]!; };
  return {
    plan(until) {
      if (stopped) return;
      if (next === null || next < ctx.currentTime) next = ctx.currentTime + 3 + random() * 4;
      while (next < until) {
        const peak = 0.09 + random() * 0.04; // LEVEL
        playBell({ ctx, out, reverbIn, random }, pick(), next, peak, 6 + random() * 2);
        if (random() < 0.4) playBell({ ctx, out, reverbIn, random }, pick(), next + 0.8 + random(), peak * 0.8, 6 + random() * 2);
        next += 6 + random() * 9; // MOTION: how often a bell comes
      }
    },
    stop(at) { stopped = true; sources.forEach((s) => s.stop(at)); },
  };
}

/** 細雨: a low, soft body of rain and a faint hiss above it, each swelling and easing very slowly. No thunder, no drops. */
function rain(env: SceneEnv): SceneHandle {
  const { ctx, out, reverbIn } = env;
  const sources: Source[] = [];
  const body = loopingNoise(env, 'brown', sources);
  const bodyLp = filter(ctx, 'lowpass', 1200, 0.4); // TONE: higher is a heavier, brighter rain
  const bodyGain = gainNode(ctx, 0.38); // LEVEL
  body.connect(bodyLp);
  bodyLp.connect(bodyGain);
  bodyGain.connect(out);
  lfo(ctx, 0.063, 0.12, bodyGain.gain, sources); // MOTION: the rain comes and goes over 15 seconds or so
  const hiss = loopingNoise(env, 'pink', sources);
  const hissHp = filter(ctx, 'highpass', 1500);
  const hissLp = filter(ctx, 'lowpass', 8000);
  const hissGain = gainNode(ctx, 0.12); // LEVEL: the patter of drops; this is what makes it rain and not wind
  hiss.connect(hissHp);
  hissHp.connect(hissLp);
  hissLp.connect(hissGain);
  hissGain.connect(out);
  const send = gainNode(ctx, 0.15);
  hissGain.connect(send);
  send.connect(reverbIn);
  lfo(ctx, 0.047, 0.035, hissGain.gain, sources);
  return { plan() {}, stop(at) { sources.forEach((s) => s.stop(at)); } };
}

// C major pentatonic, one octave up from middle C (C D E G A): soft, open, and nothing can clash.
const DAWN_NOTES = [523.25, 587.33, 659.25, 783.99, 880];

/**
 * One soft note, like a felt piano heard from the next room: a pure tone and a quieter octave, a gentle attack,
 * gone within about 4 seconds. Whole-number overtones only, so it is warmer than the garden's bells.
 */
function playSoftNote(env: Pick<SceneEnv, 'ctx' | 'out' | 'reverbIn' | 'random'>, freq: number, at: number, peak: number) {
  const { ctx, out, reverbIn } = env;
  const lp = filter(ctx, 'lowpass', 2400, 0.3); // TONE: takes the edge off
  lp.connect(out);
  const send = gainNode(ctx, 0.8); // LEVEL: mostly heard through the room
  lp.connect(send);
  send.connect(reverbIn);
  for (const [ratio, amp, length] of [[1, 1, 4.2], [2, 0.18, 2.6]] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    const g = ctx.createGain();
    const end = at + length;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak * amp, at + 0.12); // a soft touch, not a strike
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(g);
    g.connect(lp);
    osc.start(at);
    osc.stop(end + 0.1);
  }
}

/**
 * 晨光 (the prologue): an open C chord (C, G, D: no third) that swells and settles once every 10 seconds,
 * the same pace as the breathing circle on the first screen, and every 8 to 14 seconds one soft note.
 * Composed here, in code, for this page: there is no recording and no third-party music.
 */
function dawn(env: SceneEnv): SceneHandle {
  const { ctx, out, reverbIn, random } = env;
  const sources: Source[] = [];
  const lp = filter(ctx, 'lowpass', 700, 0.4);
  const breath = gainNode(ctx, 0.75); // LEVEL: the middle of the breath
  lp.connect(breath);
  breath.connect(out);
  const send = gainNode(ctx, 0.45);
  breath.connect(send);
  send.connect(reverbIn);
  lfo(ctx, 0.1, 0.25, breath.gain, sources); // MOTION: in and out over 10 seconds, between 0.5 and 1.0
  lfo(ctx, 0.019, 150, lp.frequency, sources); // MOTION: the light changes over about a minute
  tone(ctx, lp, sources, 130.81, 'sine', 0.15, 0.037); // C3
  tone(ctx, lp, sources, 196, 'triangle', 0.06, 0.053); // G3
  tone(ctx, lp, sources, 293.66, 'sine', 0.04, 0.067); // D4

  let next: number | null = null;
  let last = -1;
  let stopped = false;
  const pick = () => { let i: number; do { i = Math.floor(random() * DAWN_NOTES.length); } while (i === last); last = i; return DAWN_NOTES[i]!; };
  return {
    plan(until) {
      if (stopped) return;
      if (next === null || next < ctx.currentTime) next = ctx.currentTime + 4 + random() * 3;
      while (next < until) {
        playSoftNote({ ctx, out, reverbIn, random }, pick(), next, 0.06 + random() * 0.03); // LEVEL: quieter than the garden bells
        next += 8 + random() * 6; // MOTION: how often a note comes
      }
    },
    stop(at) { stopped = true; sources.forEach((s) => s.stop(at)); },
  };
}

export const SCENE_BUILDERS: Record<SceneId, (env: SceneEnv) => SceneHandle> = { room, garden, rain, dawn };
