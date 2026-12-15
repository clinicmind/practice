// A stand-in for the Web Audio API, for tests only (never imported by the app).
// It records what the engine builds and schedules, so tests can check the shape of the sound without a sound card.

export interface ParamEvent { type: 'set' | 'linear' | 'exp' | 'target' | 'cancel'; value: number; time: number; timeConstant?: number }

export class FakeParam {
  value: number;
  events: ParamEvent[] = [];
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v: number, t: number) { this.events.push({ type: 'set', value: v, time: t }); this.value = v; return this; }
  linearRampToValueAtTime(v: number, t: number) { this.events.push({ type: 'linear', value: v, time: t }); this.value = v; return this; }
  exponentialRampToValueAtTime(v: number, t: number) { this.events.push({ type: 'exp', value: v, time: t }); this.value = v; return this; }
  setTargetAtTime(v: number, t: number, tc: number) { this.events.push({ type: 'target', value: v, time: t, timeConstant: tc }); this.value = v; return this; }
  cancelScheduledValues(t: number) { this.events.push({ type: 'cancel', value: this.value, time: t }); return this; }
  cancelAndHoldAtTime(t: number) { return this.cancelScheduledValues(t); }
}

export class FakeNode {
  connections: FakeNode[] = [];
  constructor(public kind: string, public ctx: FakeContext) { ctx.nodes.push(this); }
  connect<T extends FakeNode | FakeParam>(n: T): T { if (n instanceof FakeNode) this.connections.push(n); return n; }
  disconnect() { this.connections = []; }
}
export class FakeGain extends FakeNode { gain = new FakeParam(1); constructor(c: FakeContext) { super('gain', c); } }
export class FakeOsc extends FakeNode {
  type = 'sine'; frequency = new FakeParam(440); detune = new FakeParam(0);
  startedAt: number | null = null; stoppedAt: number | null = null;
  constructor(c: FakeContext) { super('oscillator', c); }
  start(t = 0) { this.startedAt = t; }
  stop(t = 0) { this.stoppedAt = t; }
}
export class FakeBiquad extends FakeNode {
  type = 'lowpass'; frequency = new FakeParam(350); Q = new FakeParam(1); gain = new FakeParam(0);
  constructor(c: FakeContext) { super('biquad', c); }
}
export class FakeBuffer {
  private data: Float32Array[];
  constructor(public numberOfChannels: number, public length: number, public sampleRate: number) {
    this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  get duration() { return this.length / this.sampleRate; }
  getChannelData(c: number) { return this.data[c]!; }
}
export class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null; loop = false; playbackRate = new FakeParam(1);
  startedAt: number | null = null; stoppedAt: number | null = null;
  constructor(c: FakeContext) { super('bufferSource', c); }
  start(t = 0) { this.startedAt = t; }
  stop(t = 0) { this.stoppedAt = t; }
}
export class FakeConvolver extends FakeNode { buffer: FakeBuffer | null = null; normalize = true; constructor(c: FakeContext) { super('convolver', c); } }
export class FakeCompressor extends FakeNode {
  threshold = new FakeParam(-24); knee = new FakeParam(30); ratio = new FakeParam(12); attack = new FakeParam(0.003); release = new FakeParam(0.25);
  constructor(c: FakeContext) { super('compressor', c); }
}
export class FakePanner extends FakeNode { pan = new FakeParam(0); constructor(c: FakeContext) { super('panner', c); } }

export class FakeContext {
  nodes: FakeNode[] = [];
  currentTime = 0;
  sampleRate = 44100;
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  destination: FakeNode;
  constructor() { this.destination = new FakeNode('destination', this); }
  createGain() { return new FakeGain(this); }
  createOscillator() { return new FakeOsc(this); }
  createBiquadFilter() { return new FakeBiquad(this); }
  createBuffer(ch: number, len: number, rate: number) { return new FakeBuffer(ch, len, rate); }
  createBufferSource() { return new FakeSource(this); }
  createConvolver() { return new FakeConvolver(this); }
  createDynamicsCompressor() { return new FakeCompressor(this); }
  createStereoPanner() { return new FakePanner(this); }
  async resume() { if (this.state !== 'closed') this.state = 'running'; }
  async suspend() { if (this.state !== 'closed') this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
  of<T extends FakeNode>(kind: string): T[] { return this.nodes.filter((n) => n.kind === kind) as T[]; }
  get oscillators() { return this.of<FakeOsc>('oscillator'); }
  get gains() { return this.of<FakeGain>('gain'); }
}

/** Makes a deterministic random source: the same seed gives the same sequence. */
export function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
}
