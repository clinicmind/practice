import { beforeEach, describe, expect, test } from 'vitest';
import { clearManual, KEY, loadManual, saveManual } from './storage';

const state = { batch: ['a', 'b'], result: { importedAt: '2026-12-05T00:00:00.000Z', results: { a: [{ met: true, evidence: 'x' }, { met: false, evidence: '' }, { met: false, evidence: '' }] } } };

beforeEach(() => localStorage.clear());

describe('manual calibration storage (this browser only)', () => {
  test('round-trips, and clear removes it', () => {
    saveManual(state);
    expect(loadManual()).toEqual(state);
    clearManual();
    expect(loadManual()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  test('garbage or a wrong shape reads as nothing, never throws', () => {
    localStorage.setItem(KEY, '{nope');
    expect(loadManual()).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ batch: 'x' }));
    expect(loadManual()).toBeNull();
  });
  test('keeps working when storage is blocked', () => {
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); }, configurable: true });
    try {
      expect(() => saveManual(state)).not.toThrow();
      expect(loadManual()).toBeNull();
      expect(() => clearManual()).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', real);
    }
  });
  test('stores no answer text, only ids, judgments and the quoted evidence', () => {
    saveManual(state);
    expect(localStorage.getItem(KEY)).not.toMatch(/answer|client/i);
  });
});
