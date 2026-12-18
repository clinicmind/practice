import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { estimateBatch, generateBatch, parseBatch, PRICES, type Batch } from './gemini-media';

const batch = (over: Partial<Batch> = {}): Batch => ({
  name: 'test-batch',
  purpose: 'Two fictional test pictures',
  style: 'Soft watercolour, no text, no real people.',
  items: [
    { id: 'one', model: 'gemini-3-pro-image', imageSize: '2K', aspectRatio: '16:9', prompt: 'A quiet room with two chairs' },
    { id: 'two', model: 'gemini-3.1-flash-image', imageSize: '1K', aspectRatio: '1:1', prompt: 'A small lamp on a desk' },
  ],
  ...over,
});

const PNG = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
function fakeFetch(calls: { url: string; body: any; key: string | null }[], reply: (i: number) => unknown = () => ({
  candidates: [{ content: { parts: [{ text: 'here' }, { inlineData: { mimeType: 'image/png', data: PNG } }] } }],
})) {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)), key: new Headers(init.headers).get('x-goog-api-key') });
    return new Response(JSON.stringify(reply(calls.length - 1)), { status: 200 });
  }) as unknown as typeof fetch;
}

describe('estimateBatch', () => {
  test('prices each picture from the price table and adds them up', () => {
    const e = estimateBatch(batch());
    expect(e.lines.map((l) => l.usd)).toEqual([PRICES.images['gemini-3-pro-image']['2K'], PRICES.images['gemini-3.1-flash-image']['1K']]);
    expect(e.totalUsd).toBeCloseTo(0.134 + 0.067, 5);
    expect(e.markdown).toContain('one');
    expect(e.markdown).toContain('US$0.20');
  });

  test('refuses a model or size that has no price, so nothing runs at an unknown cost', () => {
    expect(() => estimateBatch(batch({ items: [{ id: 'x', model: 'some-new-model', imageSize: '1K', aspectRatio: '1:1', prompt: 'p' }] }))).toThrow(/no price/);
    expect(() => estimateBatch(batch({ items: [{ id: 'x', model: 'gemini-3-pro-image', imageSize: '0.5K', aspectRatio: '1:1', prompt: 'p' }] }))).toThrow(/no price/);
  });
});

describe('parseBatch', () => {
  test('rejects bad ids, duplicate ids and an empty list', () => {
    expect(() => parseBatch({ ...batch(), items: [] })).toThrow();
    expect(() => parseBatch({ ...batch(), items: [batch().items[0], batch().items[0]] })).toThrow(/twice/);
    expect(() => parseBatch({ ...batch(), items: [{ ...batch().items[0], id: '../x' }] })).toThrow(/id/);
    expect(parseBatch(batch()).items).toHaveLength(2);
  });
});

describe('generateBatch', () => {
  const key = 'test-key';

  test('generates nothing without a recorded approval', async () => {
    const calls: never[] = [];
    await expect(generateBatch(batch(), { apiKey: key, outDir: mkdtempSync(join(tmpdir(), 'g-')), fetch: fakeFetch(calls) })).rejects.toThrow(/approved/);
    expect(calls).toHaveLength(0);
  });

  test('generates nothing when the estimate is over the approved amount', async () => {
    const calls: never[] = [];
    const b = batch({ approved: { on: '2026-12-18', maxUsd: 0.1 } });
    await expect(generateBatch(b, { apiKey: key, outDir: mkdtempSync(join(tmpdir(), 'g-')), fetch: fakeFetch(calls) })).rejects.toThrow(/over/);
    expect(calls).toHaveLength(0);
  });

  test('with approval: one request per picture, key in a header, writes the files and a report', async () => {
    const calls: { url: string; body: any; key: string | null }[] = [];
    const out = mkdtempSync(join(tmpdir(), 'g-'));
    const b = batch({ approved: { on: '2026-12-18', maxUsd: 0.5 } });
    const r = await generateBatch(b, { apiKey: key, outDir: out, fetch: fakeFetch(calls) });
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent');
    expect(calls[0].url).not.toContain(key);
    expect(calls[0].key).toBe(key);
    expect(calls[0].body.contents[0].parts[0].text).toBe('Soft watercolour, no text, no real people.\n\nA quiet room with two chairs');
    expect(calls[0].body.generationConfig).toEqual({ responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9', imageSize: '2K' } });
    expect(existsSync(join(out, 'one.png'))).toBe(true);
    expect(r.made).toEqual(['one', 'two']);
    const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    expect(report.items[0]).toMatchObject({ id: 'one', file: 'one.png', usd: 0.134 });
    expect(JSON.stringify(report)).not.toContain(key);
  });

  test('a picture that fails is listed and not retried; the rest still run', async () => {
    const calls: { url: string; body: any; key: string | null }[] = [];
    const out = mkdtempSync(join(tmpdir(), 'g-'));
    const b = batch({ approved: { on: '2026-12-18', maxUsd: 0.5 } });
    const r = await generateBatch(b, {
      apiKey: key, outDir: out,
      fetch: fakeFetch(calls, (i) => (i === 0 ? { candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }] } : {
        candidates: [{ content: { parts: [{ inline_data: { mime_type: 'image/jpeg', data: PNG } }] } }],
      })),
    });
    expect(calls).toHaveLength(2);
    expect(r.failed).toEqual([{ id: 'one', reason: expect.stringMatching(/no image/) }]);
    expect(existsSync(join(out, 'two.jpg'))).toBe(true);
  });
});
