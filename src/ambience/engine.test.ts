import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from './engine';
import { FakeContext, FakeGain, FakeOsc, FakeSource, seeded } from './fakeAudio';
import { MAX_VOLUME } from './scenes';

let ctx: FakeContext;
const make = (seed = 1) => createEngine({ context: ctx as unknown as AudioContext, random: seeded(seed) });
beforeEach(() => { vi.useFakeTimers(); ctx = new FakeContext(); });
afterEach(() => vi.useRealTimers());

/** Every linear ramp on a gain: how long it takes (from the value-set that opens it). */
function rampSeconds(g: FakeGain) {
  const out: number[] = [];
  g.gain.events.forEach((e, i) => {
    if (e.type !== 'linear') return;
    const open = [...g.gain.events.slice(0, i)].reverse().find((x) => x.type === 'set');
    out.push(e.time - (open?.time ?? 0));
  });
  return out;
}
const allGains = () => ctx.gains;
/** A bell is a note that dies away: an oscillator that is started and then stopped several seconds later. */
const bells = () => ctx.oscillators.filter((o) => o.startedAt !== null && o.stoppedAt !== null && o.stoppedAt - o.startedAt > 2 && o.frequency.value > 100);

describe('engine: nothing happens until it is asked to', () => {
  it('builds no audio nodes when it is created', () => {
    make();
    expect(ctx.nodes.filter((n) => n.kind !== 'destination')).toHaveLength(0);
  });

  it('start() resumes the context, and the output goes through a limiter to the speakers', () => {
    const e = make();
    e.start('room');
    expect(ctx.state).toBe('running');
    const comp = ctx.of('compressor');
    expect(comp).toHaveLength(1);
    expect(comp[0]!.connections).toContain(ctx.destination);
    expect(e.getState()).toMatchObject({ running: true, scene: 'room' });
  });

  it('starts quietly: the master level is 0.25 by default, reached by a slow fade, never a jump', () => {
    const e = make();
    e.start('room');
    expect(e.getState().volume).toBe(0.25);
    const fades = allGains().flatMap(rampSeconds);
    expect(fades.length).toBeGreaterThan(0);
    expect(Math.min(...fades)).toBeGreaterThanOrEqual(2);
  });
});

describe('engine: the three soundscapes', () => {
  it('room: a few steady low tones plus a bed of soft noise, no bells', () => {
    const e = make();
    e.start('room');
    const tones = ctx.oscillators.filter((o) => o.frequency.value >= 50);
    expect(tones.length).toBeGreaterThanOrEqual(2);
    expect(tones.length).toBeLessThanOrEqual(4);
    expect(tones.every((o) => o.frequency.value < 400)).toBe(true);
    expect(tones.every((o) => o.type === 'sine' || o.type === 'triangle')).toBe(true);
    expect(ctx.of<FakeSource>('bufferSource').some((s) => s.loop)).toBe(true);
    e.planUntil(120);
    expect(bells()).toHaveLength(0);
  });

  it('garden: sparse bells, 6 to 15 seconds apart, one or two notes each, on a pentatonic scale', () => {
    const e = make(4);
    e.start('garden');
    const before = ctx.oscillators.length;
    e.planUntil(200);
    const notes = ctx.oscillators.slice(before).filter((o) => o.frequency.value >= 200 && o.stoppedAt! - o.startedAt! > 2);
    expect(notes.length).toBeGreaterThan(6);
    // group the partials of one note (same start time), then the notes of one event (within 3 s of each other)
    const starts = [...new Set(notes.map((o) => o.startedAt!))].sort((a, b) => a - b);
    const events: number[][] = [];
    for (const t of starts) {
      const last = events[events.length - 1];
      if (last && t - last[last.length - 1]! < 3) last.push(t); else events.push([t]);
    }
    expect(events.length).toBeGreaterThan(8);
    expect(events.every((ev) => ev.length <= 2)).toBe(true);
    for (let i = 1; i < events.length; i++) {
      const gap = events[i]![0]! - events[i - 1]![0]!;
      expect(gap).toBeGreaterThanOrEqual(6);
      expect(gap).toBeLessThanOrEqual(15.01);
    }
    // fundamentals only (the lowest partial of each note) belong to a pentatonic set: D E F# A B across octaves
    const pentatonic = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99];
    const fundamentals = starts.map((t) => Math.min(...notes.filter((o) => o.startedAt === t).map((o) => o.frequency.value)));
    for (const f of fundamentals) expect(pentatonic.some((p) => Math.abs(p - f) < 0.5)).toBe(true);
  });

  it('garden: bells go through the generated reverb (a convolver with a generated impulse response)', () => {
    const e = make();
    e.start('garden');
    const conv = ctx.of<import('./fakeAudio').FakeConvolver>('convolver');
    expect(conv).toHaveLength(1);
    expect(conv[0]!.buffer).not.toBeNull();
    expect(conv[0]!.buffer!.duration).toBeGreaterThan(2);
  });

  it('rain: filtered noise with slow swells, no pitched tone and no events', () => {
    const e = make();
    e.start('rain');
    expect(ctx.of<FakeSource>('bufferSource').some((s) => s.loop)).toBe(true);
    expect(ctx.oscillators.every((o) => o.frequency.value <= 1)).toBe(true); // only slow LFOs
    expect(ctx.of('biquad').length).toBeGreaterThanOrEqual(2);
    const n = ctx.nodes.length;
    e.planUntil(300);
    expect(ctx.nodes.length).toBe(n); // nothing is added over time: no thunder, no drops
  });

  it('dawn (the prologue): a pad that swells with a 10-second breath, and a few soft notes on a C pentatonic, 8 to 14 seconds apart', () => {
    const e = make(7);
    e.start('dawn');
    const pad = ctx.oscillators.filter((o) => o.frequency.value >= 50 && o.startedAt !== null && o.stoppedAt === null);
    expect(pad.length).toBeGreaterThanOrEqual(2);
    expect(pad.every((o) => o.frequency.value < 400)).toBe(true);
    // the breath: one LFO at 0.1 Hz (a 10 s cycle, the same as the breathing circle on the first screen)
    expect(ctx.oscillators.some((o) => Math.abs(o.frequency.value - 0.1) < 1e-9)).toBe(true);
    const before = ctx.oscillators.length;
    e.planUntil(240);
    const notes = ctx.oscillators.slice(before).filter((o) => o.frequency.value >= 200 && o.stoppedAt! - o.startedAt! > 2);
    const starts = [...new Set(notes.map((o) => o.startedAt!))].sort((a, b) => a - b);
    expect(starts.length).toBeGreaterThan(12);
    for (let i = 1; i < starts.length; i++) {
      const gap = starts[i]! - starts[i - 1]!;
      expect(gap).toBeGreaterThanOrEqual(8);
      expect(gap).toBeLessThanOrEqual(14.01);
    }
    // warmer than a bell: only whole-number overtones (no 2.76), and each note fades within 5 seconds
    const c = [523.25, 587.33, 659.25, 783.99, 880];
    for (const t of starts) {
      const partials = notes.filter((o) => o.startedAt === t);
      const f0 = Math.min(...partials.map((o) => o.frequency.value));
      expect(c.some((p) => Math.abs(p - f0) < 0.5)).toBe(true);
      for (const o of partials) expect(Number.isInteger(Math.round((o.frequency.value / f0) * 1000) / 1000)).toBe(true);
      for (const o of partials) expect(o.stoppedAt! - o.startedAt!).toBeLessThanOrEqual(5.2);
    }
  });

  it('every scene keeps its slow movement slow: LFOs are below 0.2 Hz', () => {
    for (const id of ['room', 'garden', 'rain', 'dawn'] as const) {
      ctx = new FakeContext();
      const e = make();
      e.start(id);
      const lfos = ctx.oscillators.filter((o) => o.frequency.value < 5);
      expect(lfos.length, id).toBeGreaterThan(0);
      for (const o of lfos) expect(o.frequency.value, id).toBeLessThan(0.2);
    }
  });
});

describe('engine: switching, volume, ducking', () => {
  it('switching soundscape crossfades over at least 2 seconds and only then stops the old one', () => {
    const e = make();
    e.start('room');
    ctx.currentTime = 10;
    const oldOscs = [...ctx.oscillators];
    e.setScene('rain');
    expect(e.getState().scene).toBe('rain');
    for (const o of oldOscs) {
      expect(o.stoppedAt).not.toBeNull();
      expect(o.stoppedAt! - 10).toBeGreaterThanOrEqual(2);
    }
    const fades = allGains().flatMap(rampSeconds);
    expect(Math.min(...fades)).toBeGreaterThanOrEqual(2);
  });

  it('setScene before start only remembers the choice', () => {
    const e = make();
    e.setScene('garden');
    expect(ctx.nodes.filter((n) => n.kind !== 'destination')).toHaveLength(0);
    e.start('garden');
    expect(e.getState().scene).toBe('garden');
  });

  it('volume is clamped and moves the master level', () => {
    const e = make();
    e.start('room');
    e.setVolume(0.4);
    expect(e.getState().volume).toBe(0.4);
    e.setVolume(5);
    expect(e.getState().volume).toBe(MAX_VOLUME);
    e.setVolume(-1);
    expect(e.getState().volume).toBe(0);
    e.setVolume(Number.NaN);
    expect(e.getState().volume).toBe(0);
  });

  it('ducking goes down to 40% within 2 seconds and back up to 100% the same way', () => {
    const e = make();
    e.start('room');
    ctx.currentTime = 20;
    e.setDucked(true);
    expect(e.getState().ducked).toBe(true);
    const down = allGains().filter((g) => g.gain.events.some((ev) => ev.type === 'linear' && Math.abs(ev.value - 0.4) < 1e-9));
    expect(down).toHaveLength(1);
    const ev = down[0]!.gain.events.filter((x) => x.type === 'linear').pop()!;
    expect(ev.time - 20).toBeLessThanOrEqual(2);
    expect(ev.time - 20).toBeGreaterThan(1);
    ctx.currentTime = 30;
    e.setDucked(false);
    const up = down[0]!.gain.events.filter((x) => x.type === 'linear').pop()!;
    expect(up.value).toBe(1);
    expect(up.time - 30).toBeLessThanOrEqual(2);
    expect(e.getState().ducked).toBe(false);
  });

  it('ducking the same way twice does nothing the second time', () => {
    const e = make();
    e.start('room');
    e.setDucked(true);
    const n = allGains().flatMap((g) => g.gain.events).length;
    e.setDucked(true);
    expect(allGains().flatMap((g) => g.gain.events).length).toBe(n);
  });
});

describe('engine: leaving and coming back', () => {
  it('fadeOut() fades the master to zero over at least 2 seconds, then suspends the context', async () => {
    const e = make();
    e.start('room');
    ctx.currentTime = 50;
    const done = e.fadeOut();
    expect(e.getState().running).toBe(false);
    const master = allGains().find((g) => g.gain.events.some((x) => x.type === 'linear' && x.value === 0 && x.time >= 52));
    expect(master).toBeTruthy();
    expect(ctx.state).toBe('running'); // still fading
    await vi.advanceTimersByTimeAsync(4000);
    await done;
    expect(ctx.state).toBe('suspended');
  });

  it('start() right after fadeOut() cancels the pending suspend', async () => {
    const e = make();
    e.start('room');
    void e.fadeOut();
    await vi.advanceTimersByTimeAsync(500);
    e.start('room');
    await vi.advanceTimersByTimeAsync(5000);
    expect(ctx.state).toBe('running');
    expect(e.getState().running).toBe(true);
  });

  it('start() after a fade-out resumes the same scene instead of building another one', async () => {
    const e = make();
    e.start('room');
    const count = ctx.oscillators.length;
    const p = e.fadeOut();
    await vi.advanceTimersByTimeAsync(4000);
    await p;
    e.start('room');
    expect(ctx.oscillators.length).toBe(count);
    expect(ctx.state).toBe('running');
  });

  it('dispose() closes the context', async () => {
    const e = make();
    e.start('room');
    e.dispose();
    await vi.advanceTimersByTimeAsync(10);
    expect(ctx.state).toBe('closed');
    expect(e.getState().running).toBe(false);
  });
});

describe('engine: the completion chime', () => {
  it('is silent when no soundscape is playing', () => {
    const e = make();
    expect(e.chime()).toBe(false);
    e.start('room');
    void e.fadeOut();
    expect(e.chime()).toBe(false);
    expect(bells()).toHaveLength(0);
  });

  it('plays one soft two-note bell while a soundscape is playing', () => {
    const e = make();
    e.start('room');
    const before = ctx.oscillators.length;
    expect(e.chime()).toBe(true);
    const added = ctx.oscillators.slice(before) as FakeOsc[];
    expect(added.length).toBeGreaterThanOrEqual(2);
    expect(added.every((o) => o.startedAt !== null && o.stoppedAt !== null)).toBe(true);
    expect(bells().length).toBeGreaterThanOrEqual(2);
  });
});
