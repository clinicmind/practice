/**
 * A stable shuffle. The order depends only on the `seed` and on each item's `id`, so it is the same on every render
 * and the same in both languages (the ids do not change), but different for a different seed.
 */
export function shuffledBySeed<T extends { id: string }>(items: readonly T[], seed: string): T[] {
  const key = (id: string) => {
    // FNV-1a over seed + id; the string is short, so this is cheap.
    let h = 2166136261;
    const s = `${seed}|${id}`;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    // Final mix (murmur3): ids that differ only in the last character would otherwise be ordered by the same few bits.
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
    return h >>> 0;
  };
  return items.map((o, i) => ({ o, k: key(o.id), i })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.o);
}

/** A new seed each time a question is shown. */
export const newSeed = (): string => Math.random().toString(36).slice(2);
