// Noise and reverb tails made from random numbers. No audio files anywhere.
// `rand` returns numbers in [0, 1). It is a parameter so tests (and the preview renderer) get the same sound every time.

type Rand = () => number;

export function whiteNoise(n: number, rand: Rand): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rand() * 2 - 1;
  return out;
}

/** Pink noise (equal energy per octave: soft, like air in a room). Paul Kellet's filter. */
export function pinkNoise(n: number, rand: Rand): Float32Array {
  const out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11));
    b6 = w * 0.115926;
  }
  return out;
}

/** Brown noise (energy falls fast with pitch: a low rumble, the body of rain). A leaky integral of white noise. */
export function brownNoise(n: number, rand: Rand): Float32Array {
  const out = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) {
    last = (last + 0.02 * (rand() * 2 - 1)) / 1.02;
    out[i] = Math.max(-1, Math.min(1, last * 3.5));
  }
  return out;
}

/**
 * Turns `raw` (n + fade samples) into a loop of n samples with no click where the end meets the start:
 * the first `fade` samples are blended, equal-power, with the extra samples that follow the loop.
 */
export function makeLoopable(raw: Float32Array, fade: number): Float32Array {
  const n = raw.length - fade;
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    out[i] = raw[i]! * Math.sqrt(w) + raw[n + i]! * Math.sqrt(1 - w);
  }
  return out;
}

/**
 * A reverb tail: noise that dies away (60 dB down after `rt60` seconds) and loses its high end as it goes, like a soft room.
 * One array per ear, different noise in each, so the room has width. The convolver normalises the level.
 */
export function impulseResponse(sampleRate: number, seconds: number, rt60: number, rand: Rand): [Float32Array, Float32Array] {
  const n = Math.floor(sampleRate * seconds);
  const make = () => {
    const ch = new Float32Array(n);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const env = Math.pow(10, (-3 * t) / rt60) * Math.min(1, t / 0.012); // 12 ms swell-in: no click at the start
      const damp = 0.15 + 0.6 * Math.exp(-t / 0.6); // one-pole low-pass that opens less as the tail goes on
      y += damp * ((rand() * 2 - 1) - y);
      ch[i] = y * env;
    }
    return ch;
  };
  return [make(), make()];
}
