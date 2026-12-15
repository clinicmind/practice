// Renders each soundscape offline, in the headless Chromium that Playwright ships, into docs/audio-previews/<scene>.ogg
// (10 s, mono, 64 kbps, encoded with ffmpeg). Without ffmpeg it stops with a message and writes nothing.
// Same engine code as the live site (src/ambience/engine.ts, bundled with esbuild), same default volume, a fixed random seed
// so every render is identical. For listening and level checks only: the files are not part of the site.
//
//   npx tsx scripts/render-ambience-previews.ts [seconds=10] [sampleRate=32000]

import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const seconds = Number(process.argv[2] ?? 10);
const sampleRate = Number(process.argv[3] ?? 32000);
const SCENES = ['room', 'garden', 'rain', 'dawn'] as const;

function wav(left: Int16Array, right: Int16Array, rate: number): Buffer {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(left[i]!, 44 + i * 4); buf.writeInt16LE(right[i]!, 46 + i * 4); }
  return buf;
}

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
function report(name: string, l: Int16Array, r: Int16Array, rate: number) {
  let sq = 0, peak = 0;
  for (let i = 0; i < l.length; i++) { const a = l[i]! / 32768, b = r[i]! / 32768; sq += (a * a + b * b) / 2; peak = Math.max(peak, Math.abs(a), Math.abs(b)); }
  const rms = Math.sqrt(sq / l.length);
  // RMS in 4-second windows: shows the slow swells (and the fade-in) as numbers.
  const win = rate * 4, windows: string[] = [];
  for (let s = 0; s + win <= l.length; s += win) {
    let w = 0;
    for (let i = s; i < s + win; i++) { const a = l[i]! / 32768, b = r[i]! / 32768; w += (a * a + b * b) / 2; }
    windows.push(db(Math.sqrt(w / win)).toFixed(1));
  }
  console.log(`${name.padEnd(7)} rms ${db(rms).toFixed(1)} dBFS   peak ${db(peak).toFixed(1)} dBFS   4 s windows (dBFS): ${windows.join('  ')}`);
}

async function main() {
  const out = await build({ entryPoints: [join(root, 'src/ambience/engine.ts')], bundle: true, format: 'iife', globalName: 'AmbienceEngine', write: false, minify: true, target: 'es2020' });
  const code = out.outputFiles[0]!.text;
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('ffmpeg not found: install it to write the .ogg previews.'); process.exit(1); }
  mkdirSync(join(root, 'docs/audio-previews'), { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'amb-'));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    await page.addScriptTag({ content: 'window.__name = (f) => f;' }); // tsx adds __name() calls to the function sent to the page
    await page.addScriptTag({ content: code });
    for (const [i, scene] of SCENES.entries()) {
      const data = await page.evaluate(async ({ scene, seconds, sampleRate, seed }) => {
        // A seeded random source, so the render is the same every time.
        let s = seed >>> 0;
        const random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
        const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * seconds), sampleRate);
        const engine = (window as unknown as { AmbienceEngine: { createEngine(o: { context: unknown; random: () => number }): { start(s: string): void; planUntil(t: number): void } } })
          .AmbienceEngine.createEngine({ context: ctx, random });
        engine.start(scene);
        engine.planUntil(seconds); // everything the soundscape would schedule over the length of the clip (bells, for the garden)
        const buf = await ctx.startRendering();
        const toInt16 = (f: Float32Array) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(f[i]! * 32767))); return o; };
        const b64 = (a: Int16Array) => { let t = ''; const u = new Uint8Array(a.buffer); for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(t); };
        return { l: b64(toInt16(buf.getChannelData(0))), r: b64(toInt16(buf.getChannelData(1))) };
      }, { scene, seconds, sampleRate, seed: 20261215 + i });
      const dec = (b: string) => { const u = Buffer.from(b, 'base64'); return new Int16Array(u.buffer, u.byteOffset, u.length / 2); };
      const l = dec(data.l), r = dec(data.r);
      const wavPath = join(tmp, `${scene}.wav`);
      writeFileSync(wavPath, wav(l, r, sampleRate));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavPath, '-ac', '1', '-c:a', 'libvorbis', '-b:a', '64k', join(root, 'docs/audio-previews', `${scene}.ogg`)]);
      report(scene, l, r, sampleRate);
    }
  } finally {
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}
void main();
