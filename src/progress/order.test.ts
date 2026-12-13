import { describe, expect, test } from 'vitest';
import { newSeed, shuffledBySeed } from './order';

const opts = ['a', 'b', 'c'].map((id) => ({ id, text: id.toUpperCase() }));

describe('shuffledBySeed', () => {
  test('the same seed gives the same order, and keeps every option once', () => {
    expect(shuffledBySeed(opts, 'x1')).toEqual(shuffledBySeed(opts, 'x1'));
    expect(shuffledBySeed(opts, 'x1').map((o) => o.id).sort()).toEqual(['a', 'b', 'c']);
  });
  test('the order depends on the ids, not on the text, so both languages get the same order', () => {
    const zh = opts.map((o) => ({ ...o, text: '文字' + o.id }));
    expect(shuffledBySeed(zh, 's').map((o) => o.id)).toEqual(shuffledBySeed(opts, 's').map((o) => o.id));
  });
  test('different seeds give every position to every option', () => {
    const seen = [new Set<string>(), new Set<string>(), new Set<string>()];
    for (let i = 0; i < 300; i++) shuffledBySeed(opts, newSeed()).forEach((o, p) => seen[p].add(o.id));
    for (const s of seen) expect(s.size).toBe(3);
  });
});
