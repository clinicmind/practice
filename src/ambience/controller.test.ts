import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAmbienceController, type EngineModule } from './controller';
import { PREFS_KEY } from './prefs';
import type { AmbienceEngine } from './types';

/** A stand-in engine that records what the controller asks of it. */
function fakeEngine() {
  const calls: string[] = [];
  const st = { running: false, scene: null as string | null, volume: 0.25, ducked: false };
  const engine: AmbienceEngine = {
    start(scene) { calls.push(`start:${scene}`); st.running = true; st.scene = scene; },
    setScene(scene) { calls.push(`scene:${scene}`); st.scene = scene; },
    setVolume(v) { calls.push(`volume:${v}`); st.volume = v; },
    setDucked(d) { calls.push(`ducked:${d}`); st.ducked = d; },
    fadeOut() { calls.push('fadeOut'); st.running = false; return Promise.resolve(); },
    chime() { calls.push('chime'); return st.running; },
    planUntil() {},
    dispose() { calls.push('dispose'); },
    getState: () => ({ ...st }) as ReturnType<AmbienceEngine['getState']>,
  };
  return { engine, calls };
}

function memory(initial?: unknown): Storage {
  const m = new Map<string, string>(initial === undefined ? [] : [[PREFS_KEY, JSON.stringify(initial)]]);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: () => null, get length() { return m.size; } };
}

let created = 0, loads = 0, fake: ReturnType<typeof fakeEngine>;
const setup = (storage: Storage | null = memory()) => {
  const c = createAmbienceController({
    storage,
    doc: document,
    createContext: () => { created++; return {} as AudioContext; },
    loadEngine: async (): Promise<EngineModule> => { loads++; return { createEngine: () => fake.engine }; },
  });
  c.setContext({ visible: true, stage: 'foundations' });
  return c;
};
const flush = () => vi.advanceTimersByTimeAsync(0);
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => { vi.useFakeTimers(); created = 0; loads = 0; fake = fakeEngine(); document.body.innerHTML = '<textarea id="t"></textarea><button id="b">b</button>'; });
afterEach(() => { vi.useRealTimers(); setHidden(false); });

describe('controller: off until asked', () => {
  it('creates no audio context and loads no engine code before the first press', async () => {
    const c = setup();
    c.attach();
    await flush();
    expect(created).toBe(0);
    expect(loads).toBe(0);
    expect(c.getState()).toMatchObject({ playing: false, resumable: false });
    expect(c.getState().prefs.on).toBe(false);
  });

  it('the first press creates exactly one context, loads the engine, and plays the stage default', async () => {
    const c = setup();
    c.attach();
    c.toggle();
    expect(created).toBe(1); // created inside the press itself, which browsers require
    expect(c.getState().loading).toBe(true);
    await flush();
    expect(loads).toBe(1);
    expect(fake.calls).toContain('start:room');
    expect(c.getState()).toMatchObject({ playing: true, loading: false });
    c.toggle();
    await flush();
    c.toggle();
    await flush();
    expect(created).toBe(1);
    expect(loads).toBe(1);
  });

  it('an unsupported browser fails quietly and says so', async () => {
    const c = createAmbienceController({ storage: memory(), doc: document, createContext: () => null, loadEngine: async () => ({ createEngine: () => fake.engine }) });
    c.setContext({ visible: true, stage: 'foundations' });
    c.toggle();
    await flush();
    expect(c.getState()).toMatchObject({ playing: false, failed: true });
    expect(loads).toBe(0);
  });

  it('an engine that fails to load fails quietly and says so', async () => {
    const c = createAmbienceController({ storage: memory(), doc: document, createContext: () => ({}) as AudioContext, loadEngine: async () => { throw new Error('offline'); } });
    c.setContext({ visible: true, stage: 'foundations' });
    c.toggle();
    await flush();
    expect(c.getState()).toMatchObject({ playing: false, failed: true, loading: false });
  });
});

describe('controller: soundscape choice', () => {
  it.each([['foundations', 'room'], ['eft', 'garden'], ['dbt', 'rain']])('stage %s starts with %s', async (stage, scene) => {
    const c = setup();
    c.setContext({ visible: true, stage });
    c.toggle();
    await flush();
    expect(fake.calls).toContain(`start:${scene}`);
  });

  it("the learner's own choice wins over the stage, and is remembered", async () => {
    const storage = memory();
    const c = setup(storage);
    c.setContext({ visible: true, stage: 'dbt' });
    c.toggle();
    await flush();
    c.setScene('garden');
    expect(fake.calls).toContain('scene:garden');
    c.setContext({ visible: true, stage: 'eft' });
    c.setContext({ visible: true, stage: 'foundations' });
    expect(c.getState().scene).toBe('garden');
    expect(JSON.parse(storage.getItem(PREFS_KEY)!)).toMatchObject({ scene: 'garden', on: true });
  });

  it('with no choice of their own, the soundscape follows the stage while playing', async () => {
    const c = setup();
    c.toggle();
    await flush();
    c.setContext({ visible: true, stage: 'dbt' });
    expect(fake.calls).toContain('scene:rain');
  });

  it('volume is stored and passed to the engine', async () => {
    const storage = memory();
    const c = setup(storage);
    c.toggle();
    await flush();
    c.setVolume(0.4);
    expect(fake.calls).toContain('volume:0.4');
    expect(JSON.parse(storage.getItem(PREFS_KEY)!).volume).toBe(0.4);
  });
});

describe('controller: a reload never autoplays', () => {
  it('keeps the preference but waits for a press', async () => {
    const c = setup(memory({ on: true, scene: 'rain', volume: 0.3, hintSeen: true }));
    c.attach();
    await flush();
    expect(created).toBe(0);
    expect(loads).toBe(0);
    expect(c.getState()).toMatchObject({ playing: false, resumable: true, scene: 'rain' });
    expect(c.getState().prefs.volume).toBe(0.3);
  });

  it('one press then plays with the saved soundscape and volume', async () => {
    const c = setup(memory({ on: true, scene: 'rain', volume: 0.3, hintSeen: true }));
    c.toggle();
    await flush();
    expect(fake.calls).toContain('start:rain');
    expect(fake.calls).toContain('volume:0.3');
    expect(c.getState()).toMatchObject({ playing: true, resumable: false });
  });

  it('turning it off is remembered', async () => {
    const storage = memory();
    const c = setup(storage);
    c.toggle(); await flush();
    c.toggle(); await flush();
    expect(c.getState().playing).toBe(false);
    expect(JSON.parse(storage.getItem(PREFS_KEY)!).on).toBe(false);
    expect(fake.calls).toContain('fadeOut');
  });

  it('works with storage that throws', async () => {
    const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() {}, clear() {}, key: () => null, length: 0 } as Storage;
    const c = setup(broken);
    c.toggle();
    await flush();
    expect(c.getState().playing).toBe(true);
    expect(() => c.setVolume(0.5)).not.toThrow();
  });
});

describe('controller: where it plays', () => {
  it('fades out when the learner goes to a page without sound, and comes back with them', async () => {
    const c = setup();
    c.toggle(); await flush();
    c.setContext({ visible: false, stage: 'foundations' });
    expect(fake.calls).toContain('fadeOut');
    expect(c.getState()).toMatchObject({ playing: false, visible: false });
    expect(c.getState().prefs.on).toBe(true); // their wish stays
    c.setContext({ visible: true, stage: 'foundations' });
    expect(fake.calls.filter((x) => x.startsWith('start:')).length).toBe(2);
    expect(c.getState().playing).toBe(true);
  });

  it('does not play, and will not start, on a page without sound', async () => {
    const c = setup();
    c.setContext({ visible: false, stage: 'foundations' });
    c.toggle(); await flush();
    expect(fake.calls.filter((x) => x.startsWith('start:'))).toHaveLength(0);
  });
});

describe('controller: tab visibility', () => {
  it('fades out when the tab is hidden and fades back in when it returns, if it was on', async () => {
    const c = setup();
    c.attach();
    c.toggle(); await flush();
    setHidden(true);
    expect(fake.calls).toContain('fadeOut');
    expect(c.getState().playing).toBe(false);
    setHidden(false);
    expect(fake.calls.filter((x) => x.startsWith('start:')).length).toBe(2);
    expect(c.getState().playing).toBe(true);
  });

  it('a hidden tab that was off stays off when it returns', async () => {
    const c = setup();
    c.attach();
    setHidden(true);
    setHidden(false);
    await flush();
    expect(created).toBe(0);
    expect(fake.calls).toEqual([]);
  });
});

describe('controller: ducking', () => {
  it('turns the sound down while a textarea has focus and back up two seconds after it loses it', async () => {
    const c = setup();
    c.attach();
    c.toggle(); await flush();
    document.getElementById('t')!.focus();
    expect(fake.calls).toContain('ducked:true');
    document.getElementById('b')!.focus();
    await vi.advanceTimersByTimeAsync(1900);
    expect(fake.calls).not.toContain('ducked:false');
    await vi.advanceTimersByTimeAsync(200);
    expect(fake.calls).toContain('ducked:false');
  });

  it('applies the ducking that was already in force when the engine finishes loading', async () => {
    const c = setup();
    c.attach();
    document.getElementById('t')!.focus();
    c.toggle(); await flush();
    expect(fake.calls).toContain('ducked:true');
  });
});

describe('controller: first-time hint and chime', () => {
  it('shows the hint once, until it is dismissed or the sound is turned on', async () => {
    const storage = memory();
    const c = setup(storage);
    expect(c.getState().showHint).toBe(true);
    c.dismissHint();
    expect(c.getState().showHint).toBe(false);
    expect(JSON.parse(storage.getItem(PREFS_KEY)!).hintSeen).toBe(true);
    expect(setup(storage).getState().showHint).toBe(false);
  });

  it('never shows the hint on a page without sound, or once the sound is on', async () => {
    const c = setup();
    c.setContext({ visible: false, stage: 'foundations' });
    expect(c.getState().showHint).toBe(false);
    c.setContext({ visible: true, stage: 'foundations' });
    c.toggle(); await flush();
    expect(c.getState().showHint).toBe(false);
  });

  it('chime() only reaches the engine while the sound is playing', async () => {
    const c = setup();
    c.chime();
    expect(fake.calls).not.toContain('chime');
    expect(created).toBe(0);
    c.toggle(); await flush();
    c.chime();
    expect(fake.calls).toContain('chime');
  });

  it('rings once even if asked twice in a moment', async () => {
    const c = setup();
    c.toggle(); await flush();
    c.chime(); c.chime();
    expect(fake.calls.filter((x) => x === 'chime')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2000);
    c.chime();
    expect(fake.calls.filter((x) => x === 'chime')).toHaveLength(2);
  });
});

describe('controller: pressed, then the page changes before the sound code has arrived', () => {
  function slowSetup() {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const suspend = vi.fn(async () => {});
    const resume = vi.fn(async () => {});
    const c = createAmbienceController({
      storage: memory(), doc: document,
      createContext: () => ({ suspend, resume }) as unknown as AudioContext,
      loadEngine: async () => { await gate; return { createEngine: () => fake.engine }; },
    });
    c.setContext({ visible: true, stage: 'foundations' });
    c.attach();
    return { c, release, suspend };
  }

  it('does not leave a running audio context behind when the tab is hidden before the engine loads', async () => {
    const { c, release, suspend } = slowSetup();
    c.toggle();
    setHidden(true);
    release();
    await flush();
    expect(fake.calls.filter((x) => x.startsWith('start:'))).toHaveLength(0); // nothing plays in a hidden tab
    expect(suspend).toHaveBeenCalled(); // and the context the press woke up is put back to sleep
    setHidden(false);
    expect(fake.calls).toContain('start:room'); // back in front: the sound the learner asked for begins
    expect(c.getState().playing).toBe(true);
  });

  it('does the same when the learner leaves for a page without sound', async () => {
    const { c, release, suspend } = slowSetup();
    c.toggle();
    c.setContext({ visible: false, stage: 'foundations' });
    release();
    await flush();
    expect(fake.calls.filter((x) => x.startsWith('start:'))).toHaveLength(0);
    expect(suspend).toHaveBeenCalled();
  });
});
