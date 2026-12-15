import { describe, expect, it } from 'vitest';
import { seeded } from './fakeAudio';
import { brownNoise, impulseResponse, makeLoopable, pinkNoise, whiteNoise } from './noise';

const stats = (a: Float32Array) => {
  let sum = 0, sq = 0, peak = 0;
  for (const x of a) { sum += x; sq += x * x; peak = Math.max(peak, Math.abs(x)); }
  return { mean: sum / a.length, rms: Math.sqrt(sq / a.length), peak };
};

describe('noise generators', () => {
  it('white, pink and brown noise are finite, centred and stay inside ±1', () => {
    for (const make of [whiteNoise, pinkNoise, brownNoise]) {
      const a = make(44100, seeded(7));
      expect(a).toHaveLength(44100);
      expect([...a].every(Number.isFinite)).toBe(true);
      const s = stats(a);
      expect(Math.abs(s.mean)).toBeLessThan(0.08);
      expect(s.peak).toBeLessThanOrEqual(1);
      expect(s.rms).toBeGreaterThan(0.05);
    }
  });

  it('brown noise carries its energy in the low frequencies, white noise does not', () => {
    // First difference is a crude high-pass: brown noise changes slowly from one sample to the next.
    const roughness = (a: Float32Array) => { let d = 0, e = 0; for (let i = 1; i < a.length; i++) { d += (a[i]! - a[i - 1]!) ** 2; e += a[i]! ** 2; } return d / e; };
    expect(roughness(brownNoise(20000, seeded(3)))).toBeLessThan(0.2);
    expect(roughness(whiteNoise(20000, seeded(3)))).toBeGreaterThan(1.5);
    expect(roughness(pinkNoise(20000, seeded(3)))).toBeLessThan(roughness(whiteNoise(20000, seeded(3))));
  });

  it('is repeatable for the same random source', () => {
    expect([...pinkNoise(50, seeded(5))]).toEqual([...pinkNoise(50, seeded(5))]);
  });

  it('a loopable buffer has no jump where the end meets the start', () => {
    const n = 20000;
    const raw = brownNoise(n + 2000, seeded(11));
    const loop = makeLoopable(raw, 2000);
    expect(loop).toHaveLength(n);
    const typicalStep = Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(loop[i + 1000]! - loop[i + 999]!)));
    expect(Math.abs(loop[0]! - loop[n - 1]!)).toBeLessThanOrEqual(typicalStep * 3 + 1e-6);
  });

  it('a reverb impulse response decays to near silence and is not loud', () => {
    const ir = impulseResponse(44100, 3, 2.2, seeded(2));
    expect(ir).toHaveLength(2);
    for (const ch of ir) {
      expect(ch).toHaveLength(44100 * 3);
      const head = stats(ch.subarray(0, 4410)), tail = stats(ch.subarray(ch.length - 4410));
      expect(tail.rms).toBeLessThan(head.rms * 0.02);
      expect(head.peak).toBeLessThanOrEqual(1);
    }
    expect(ir[0]).not.toEqual(ir[1]); // the two ears differ, so the room has width
  });
});
