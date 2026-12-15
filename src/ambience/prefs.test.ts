import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, PREFS_KEY, loadPrefs, savePrefs } from './prefs';
import { MAX_VOLUME, defaultSceneFor, isSceneId, sceneFor } from './scenes';

function memory(initial?: string): Storage {
  const m = new Map<string, string>(initial === undefined ? [] : [[PREFS_KEY, initial]]);
  return {
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); },
    clear: () => m.clear(), key: () => null, get length() { return m.size; },
  };
}
const broken: Storage = {
  getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); },
  clear() {}, key: () => null, length: 0,
};

describe('ambience preferences', () => {
  it('uses the key cm-ambience and starts off, quiet, with no chosen soundscape', () => {
    expect(PREFS_KEY).toBe('cm-ambience');
    expect(DEFAULT_PREFS).toEqual({ on: false, scene: null, volume: 0.25, hintSeen: false });
  });

  it('round-trips what was saved', () => {
    const s = memory();
    savePrefs(s, { on: true, scene: 'rain', volume: 0.4, hintSeen: true });
    expect(loadPrefs(s)).toEqual({ on: true, scene: 'rain', volume: 0.4, hintSeen: true });
  });

  it('falls back to the defaults for missing, garbled or wrong-typed data', () => {
    expect(loadPrefs(memory())).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(memory('{not json'))).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(memory('"a string"'))).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(memory(JSON.stringify({ on: 'yes', scene: 'thunder', volume: 'loud', hintSeen: 1 })))).toEqual(DEFAULT_PREFS);
  });

  it('keeps the volume inside the allowed range', () => {
    expect(loadPrefs(memory(JSON.stringify({ volume: 9 }))).volume).toBe(MAX_VOLUME);
    expect(loadPrefs(memory(JSON.stringify({ volume: -3 }))).volume).toBe(0);
  });

  it('does not crash when storage is blocked or missing', () => {
    expect(loadPrefs(broken)).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(null)).toEqual(DEFAULT_PREFS);
    expect(() => savePrefs(broken, DEFAULT_PREFS)).not.toThrow();
    expect(() => savePrefs(null, DEFAULT_PREFS)).not.toThrow();
  });
});

describe('default soundscape by stage', () => {
  it('maps foundations to the room, EFT to the garden, DBT to rain; anything else to the room', () => {
    expect(defaultSceneFor('foundations')).toBe('room');
    expect(defaultSceneFor('eft')).toBe('garden');
    expect(defaultSceneFor('dbt')).toBe('rain');
    expect(defaultSceneFor('demo')).toBe('room');
    expect(defaultSceneFor(undefined)).toBe('room');
  });
});

describe('the prologue has its own music', () => {
  it('always plays dawn on the prologue, whatever the learner picked elsewhere', () => {
    expect(sceneFor('prologue', null)).toBe('dawn');
    expect(sceneFor('prologue', 'rain')).toBe('dawn');
    expect(sceneFor('foundations', 'rain')).toBe('rain');
    expect(sceneFor('eft', null)).toBe('garden');
  });
  it('dawn is not one of the soundscapes a learner picks, so it is never saved as a choice', () => {
    expect(isSceneId('dawn')).toBe(false);
  });
});
