import { describe, expect, test } from 'vitest';
import { Mem } from '../test/appHarness';
import {
  CHECKINS_KEY, GROWTH_PREFIX, MAX_CHECKINS, MAX_NOTE, MAX_PLAN, addCheckIn, clearGrowth, loadCheckIns, loadMoments, loadNotes,
  loadSeen, loadSettings, markMoment, markSeen, saveNote, saveSettings,
} from './storage';

describe('growth storage: this browser only, every key under cm.practice.growth', () => {
  test('settings round-trip; bad values are dropped, not trusted', () => {
    const s = new Mem();
    expect(loadSettings(s)).toEqual({});
    saveSettings(s, { goal: 3, plan: '  After my Tuesday class, one client in the library.  ' });
    saveSettings(s, { paused: ['2026-12-21'] });
    saveSettings(s, { reminder: { weekday: 1, time: '18:30' } });
    expect(loadSettings(s)).toEqual({ goal: 3, plan: 'After my Tuesday class, one client in the library.', paused: ['2026-12-21'], reminder: { weekday: 1, time: '18:30' } });
    s.setItem(`${GROWTH_PREFIX}.settings.v1`, JSON.stringify({ goal: 4, plan: 7, paused: ['soon'], reminder: { weekday: 9, time: '25:00' } }));
    expect(loadSettings(s)).toEqual({});
    s.setItem(`${GROWTH_PREFIX}.settings.v1`, '{not json');
    expect(loadSettings(s)).toEqual({});
  });
  test('the if-then plan is kept short', () => {
    const s = new Mem();
    saveSettings(s, { plan: 'x'.repeat(MAX_PLAN + 50) });
    expect(loadSettings(s).plan).toHaveLength(MAX_PLAN);
  });
  test('check-ins keep when and how many criteria, never the text, and the list has a limit', () => {
    const s = new Mem();
    addCheckIn(s, { itemId: 'intake-e01', at: '2026-12-01T10:00:00.000Z', met: 2 });
    expect(loadCheckIns(s)).toEqual([{ itemId: 'intake-e01', at: '2026-12-01T10:00:00.000Z', met: 2 }]);
    expect(Object.keys(JSON.parse(s.getItem(CHECKINS_KEY)!)[0]).sort()).toEqual(['at', 'itemId', 'met']);
    for (let i = 0; i < MAX_CHECKINS + 5; i++) addCheckIn(s, { itemId: `i-e${i}`, at: '2026-12-01T10:00:00.000Z', met: 3 });
    expect(loadCheckIns(s)).toHaveLength(MAX_CHECKINS);
  });
  test('badges seen and moments celebrated are remembered once', () => {
    const s = new Mem();
    markSeen(s, ['summary', 'looked-back']);
    markSeen(s, ['summary']);
    expect(loadSeen(s)).toEqual(['summary', 'looked-back']);
    expect(markMoment(s, 'foundations/intake/easy')).toBe(true);
    expect(markMoment(s, 'foundations/intake/easy')).toBe(false);
    expect(loadMoments(s)).toEqual(['foundations/intake/easy']);
  });
  test('then-and-now notes per module, kept short', () => {
    const s = new Mem();
    saveNote(s, 'intake', { then: 'I waited before asking.', next: 'x'.repeat(MAX_NOTE + 9) });
    expect(loadNotes(s).intake.then).toBe('I waited before asking.');
    expect(loadNotes(s).intake.next).toHaveLength(MAX_NOTE);
  });
  test('the student can clear all of it; nothing else is touched', () => {
    const s = new Mem();
    s.setItem('cm.practice.v1', 'answers');
    saveSettings(s, { goal: 2 });
    addCheckIn(s, { itemId: 'a-e01', at: '2026-12-01T10:00:00.000Z', met: 1 });
    clearGrowth(s);
    expect([...s.m.keys()]).toEqual(['cm.practice.v1']);
  });
  test('a storage that throws is survived', () => {
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); }, key: () => null, length: 0, clear: () => {} } as unknown as Storage;
    expect(loadSettings(broken)).toEqual({});
    expect(() => saveSettings(broken, { goal: 2 })).not.toThrow();
    expect(markMoment(broken, 'k')).toBe(true);
  });
});
