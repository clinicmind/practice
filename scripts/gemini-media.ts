/**
 * Pictures for the site from Google's official Gemini API, made in batches the owner approves first.
 *
 *   npx tsx scripts/gemini-media.ts estimate media/gemini/batches/<name>.json   # list + cost, no network, no key
 *   npx tsx scripts/gemini-media.ts generate media/gemini/batches/<name>.json   # needs GEMINI_API_KEY
 *
 * Normally run by .github/workflows/gemini-media.yml, which reads the key from the repository secret
 * GEMINI_API_KEY and uploads the pictures as a workflow artifact. Nothing is committed or shown to students
 * from here: approved pictures still go through scripts/make-illustrations.py.
 *
 * Guards, each tested in gemini-media.test.ts:
 * - `generate` refuses a batch without `approved` (the date the owner said yes and the amount he agreed to),
 *   and refuses when the estimate is over that amount.
 * - A model or size missing from PRICES is refused, so nothing runs at an unknown cost.
 * - One request per picture and no automatic retry, so a failure is never paid for twice.
 * - The key goes in a header, never in the URL, a log or the report.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** US$ per output picture, standard (not batch) rate. Source: https://ai.google.dev/gemini-api/docs/pricing, read 2026-12-18. */
export const PRICES = {
  checkedOn: '2026-12-18',
  images: {
    'gemini-3-pro-image': { '1K': 0.134, '2K': 0.134, '4K': 0.24 },
    'gemini-3.1-flash-image': { '0.5K': 0.045, '1K': 0.067, '2K': 0.101, '4K': 0.151 },
  } as Record<string, Record<string, number>>,
};

export type Item = { id: string; model: string; imageSize: string; aspectRatio: string; prompt: string };
export type Batch = {
  name: string;
  /** What the pictures are for, in plain words, for the owner. */
  purpose: string;
  /** Put in front of every prompt: house style and limits (fictional people only, no text in the picture). */
  style: string;
  items: Item[];
  /** Filled in only after the owner agrees to this list and cost. */
  approved?: { on: string; maxUsd: number };
};

const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
const RATIOS = new Set(['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']);

export function parseBatch(raw: unknown): Batch {
  const b = raw as Batch;
  if (!b || typeof b.name !== 'string' || !ID.test(b.name)) throw new Error('batch name must be lower-case letters, digits and -');
  if (typeof b.purpose !== 'string' || typeof b.style !== 'string') throw new Error('batch needs purpose and style');
  if (!Array.isArray(b.items) || b.items.length === 0) throw new Error('batch has no items');
  const seen = new Set<string>();
  for (const it of b.items) {
    if (typeof it.id !== 'string' || !ID.test(it.id)) throw new Error(`bad item id: ${String(it.id)}`);
    if (seen.has(it.id)) throw new Error(`item id used twice: ${it.id}`);
    seen.add(it.id);
    if (!RATIOS.has(it.aspectRatio)) throw new Error(`${it.id}: unsupported aspect ratio ${it.aspectRatio}`);
    if (typeof it.prompt !== 'string' || it.prompt.trim().length < 3) throw new Error(`${it.id}: empty prompt`);
  }
  if (b.approved && !(typeof b.approved.on === 'string' && b.approved.maxUsd > 0)) throw new Error('approved needs on and maxUsd');
  return b;
}

const usd = (n: number) => `US$${n.toFixed(2)}`;

export function estimateBatch(b: Batch) {
  const lines = b.items.map((it) => {
    const price = PRICES.images[it.model]?.[it.imageSize];
    if (price === undefined) throw new Error(`${it.id}: no price for ${it.model} at ${it.imageSize}; check the pricing page and add it`);
    return { id: it.id, model: it.model, size: `${it.imageSize} ${it.aspectRatio}`, usd: price };
  });
  const totalUsd = lines.reduce((s, l) => s + l.usd, 0);
  const markdown = [
    `### ${b.name}`, '', b.purpose, '',
    '| # | picture | model | size | cost |', '|---|---|---|---|---|',
    ...lines.map((l, i) => `| ${i + 1} | ${l.id} | ${l.model} | ${l.size} | ${usd(l.usd)} |`),
    '', `Total: **${usd(totalUsd)}** for ${lines.length} pictures (prices read ${PRICES.checkedOn}).`,
  ].join('\n');
  return { lines, totalUsd, markdown };
}

type Part = { text?: string; inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } };
type Reply = { candidates?: { finishReason?: string; content?: { parts?: Part[] } }[]; error?: { message?: string } };

export async function generateBatch(b: Batch, opts: { apiKey: string; outDir: string; fetch?: typeof fetch }) {
  const est = estimateBatch(b);
  if (!b.approved) throw new Error('This batch has not been approved by the owner; add "approved" only after he agrees to the list and cost.');
  if (est.totalUsd > b.approved.maxUsd + 1e-9) throw new Error(`Estimate ${usd(est.totalUsd)} is over the approved ${usd(b.approved.maxUsd)}.`);
  if (!opts.apiKey) throw new Error('GEMINI_API_KEY is not set');
  const doFetch = opts.fetch ?? fetch;
  mkdirSync(opts.outDir, { recursive: true });
  const made: string[] = [];
  const failed: { id: string; reason: string }[] = [];
  const report: { id: string; file?: string; usd: number; model: string; prompt: string; error?: string }[] = [];

  for (const [i, it] of b.items.entries()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${it.model}:generateContent`;
    const body = {
      contents: [{ role: 'user', parts: [{ text: `${b.style}\n\n${it.prompt}` }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: it.aspectRatio, imageSize: it.imageSize } },
    };
    let reason = '';
    try {
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'x-goog-api-key': opts.apiKey, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as Reply;
      if (!res.ok) reason = `HTTP ${res.status}: ${json.error?.message ?? 'error'}`.slice(0, 300);
      else {
        const cand = json.candidates?.[0];
        const img = cand?.content?.parts?.find((p) => p.inlineData?.data || p.inline_data?.data);
        const data = img?.inlineData?.data ?? img?.inline_data?.data;
        const mime = img?.inlineData?.mimeType ?? img?.inline_data?.mime_type ?? 'image/png';
        if (!data) reason = `no image returned (${cand?.finishReason ?? 'no reason given'})`;
        else {
          const file = `${it.id}.${mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png'}`;
          writeFileSync(join(opts.outDir, file), Buffer.from(data, 'base64'));
          made.push(it.id);
          report.push({ id: it.id, file, usd: est.lines[i].usd, model: it.model, prompt: it.prompt });
          continue;
        }
      }
    } catch (e) {
      reason = `request failed: ${(e as Error).message}`.slice(0, 300);
    }
    failed.push({ id: it.id, reason });
    report.push({ id: it.id, usd: est.lines[i].usd, model: it.model, prompt: it.prompt, error: reason });
  }
  writeFileSync(join(opts.outDir, 'report.json'), JSON.stringify({ batch: b.name, approved: b.approved, estimateUsd: est.totalUsd, items: report }, null, 2));
  return { made, failed, estimateUsd: est.totalUsd };
}

async function main() {
  const [mode, file] = process.argv.slice(2);
  if (!file || (mode !== 'estimate' && mode !== 'generate')) {
    console.error('usage: tsx scripts/gemini-media.ts estimate|generate media/gemini/batches/<name>.json');
    process.exit(2);
  }
  const b = parseBatch(JSON.parse(readFileSync(resolve(file), 'utf8')));
  const est = estimateBatch(b);
  console.log(est.markdown);
  if (mode === 'estimate') return;
  const out = resolve('out', 'gemini', b.name);
  const r = await generateBatch(b, { apiKey: process.env.GEMINI_API_KEY ?? '', outDir: out });
  console.log(`\nMade ${r.made.length} of ${b.items.length}. Files in ${out}`);
  for (const f of r.failed) console.log(`- ${f.id}: ${f.reason}`);
  if (r.made.length === 0) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => { console.error((e as Error).message); process.exit(1); });
}
