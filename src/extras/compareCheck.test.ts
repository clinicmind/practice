import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { buildContent } from '../../scripts/build-content';
import { ModuleBundleSchema, isDecision, type DecisionPoint, type ModuleBundle } from '../content/schema';
import {
  COMPARE_KEY, COMPARE_COUNT, candidatePairs, drawQuestions, loadCompareResults, saveCompareResult,
} from './compareCheck';

// All text is fictional.
function bundle(choices: { fits: ('strong' | 'workable' | 'weak')[] }[]): ModuleBundle {
  const turns = choices.flatMap((c, i) => [
    { id: `c${i}`, speaker: 'client' as const, text: `Client line ${i}` },
    {
      id: `d${i}`, type: 'choice' as const, prompt: `Prompt ${i}`, actual: 'x', rationale: 'SECRET-RATIONALE',
      options: c.fits.map((fit, k) => ({ id: 'abc'[k], text: `Option ${i}${'abc'[k]}`, fit, note: `Note ${i}${'abc'[k]}` })),
    },
  ]);
  return {
    meta: { slug: 'm', title: 'M', version: '1.0.0', intro: 'i', skills: ['a', 'b'], reflection_prompts: [{ id: 'r', text: 'r' }] },
    sessions: [{ id: 's1', title: 'S', turns, notes: { goals: 'g', alliance: 'a', formulation_update: 'f' } }],
    drills: [],
  };
}
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

describe('candidatePairs', () => {
  test('pairs a strong option with a weak one, and falls back to workable only when there is no weak', () => {
    const b = bundle([{ fits: ['strong', 'workable', 'weak'] }, { fits: ['strong', 'workable', 'workable'] }, { fits: ['workable', 'strong', 'weak'] }]);
    const p = candidatePairs(b);
    expect(p.map((x) => [x.decisionId, x.strongId, x.otherId, x.otherFit])).toEqual([
      ['d0', 'a', 'c', 'weak'], ['d1', 'a', 'b', 'workable'], ['d2', 'b', 'c', 'weak'],
    ]);
  });
  test('skips a decision that has no strong option or nothing to compare it with, and free decisions', () => {
    const b = bundle([{ fits: ['strong', 'strong', 'strong'] }]);
    expect(candidatePairs(b)).toEqual([]);
    const free = bundle([]);
    free.sessions[0].turns.push({ id: 'df', type: 'free', prompt: 'p', actual: 'a', rationale: 'r' } as DecisionPoint);
    expect(candidatePairs(free)).toEqual([]);
  });
});

describe('drawQuestions', () => {
  const b = bundle(Array.from({ length: 8 }, () => ({ fits: ['strong', 'workable', 'weak'] as const })).map((c) => ({ fits: [...c.fits] })));
  test('draws 5 different decision points, each with exactly one strong and one weak/workable option', () => {
    for (let s = 1; s <= 40; s++) {
      const qs = drawQuestions(b, seeded(s));
      expect(qs).toHaveLength(COMPARE_COUNT);
      expect(new Set(qs.map((q) => q.decisionId)).size).toBe(COMPARE_COUNT);
      for (const q of qs) {
        expect(q.options).toHaveLength(2);
        expect(q.options.filter((o) => o.fit === 'strong')).toHaveLength(1);
        expect(['weak', 'workable']).toContain(q.options.find((o) => o.fit !== 'strong')!.fit);
      }
    }
  });
  test('uses weak whenever the decision point has one', () => {
    for (let s = 1; s <= 20; s++) for (const q of drawQuestions(b, seeded(s))) expect(q.options.map((o) => o.fit).sort()).toEqual(['strong', 'weak']);
  });
  test('the order of the two options is random, and a redo draws again', () => {
    const firsts = new Set<string>(); const sets = new Set<string>();
    for (let s = 1; s <= 60; s++) {
      const qs = drawQuestions(b, seeded(s));
      firsts.add(qs[0].options[0].fit);
      sets.add(qs.map((q) => q.decisionId).join());
    }
    expect(firsts.size).toBe(2);
    expect(sets.size).toBeGreaterThan(1);
  });
  test('shows the situation and the client\'s words, never the walkthrough rationale or the model line', () => {
    const q = drawQuestions(b, seeded(3))[0];
    expect(q.clientLine).toMatch(/^Client line/);
    expect(JSON.stringify(q)).not.toContain('SECRET-RATIONALE');
    expect(JSON.stringify(q)).not.toContain('"actual"');
  });
  test('a module with fewer than 5 usable decision points draws what it has', () => {
    expect(drawQuestions(bundle([{ fits: ['strong', 'workable', 'weak'] }]), seeded(1))).toHaveLength(1);
  });
  test('draws are the same for the same random source (so ids are what is compared, not wording)', () => {
    expect(drawQuestions(b, seeded(9))).toEqual(drawQuestions(b, seeded(9)));
  });
});

describe('results are kept in this browser only', () => {
  class Mem implements Storage {
    m = new Map<string, string>(); get length() { return this.m.size; } clear() { this.m.clear(); }
    getItem(k: string) { return this.m.get(k) ?? null; } key(i: number) { return [...this.m.keys()][i] ?? null; }
    removeItem(k: string) { this.m.delete(k); } setItem(k: string, v: string) { this.m.set(k, v); }
  }
  test('saves the latest result per module and reads it back', () => {
    const st = new Mem();
    expect(loadCompareResults(st)).toEqual({});
    saveCompareResult('foundations/intake', { correct: 3, total: 5, at: '2026-12-06T00:00:00.000Z' }, st);
    saveCompareResult('foundations/intake', { correct: 4, total: 5, at: '2026-12-07T00:00:00.000Z' }, st);
    saveCompareResult('eft/eft-focusing', { correct: 1, total: 3, at: '2026-12-07T00:00:00.000Z' }, st);
    const r = loadCompareResults(st);
    expect(r['foundations/intake']).toMatchObject({ correct: 4, total: 5 });
    expect(Object.keys(r)).toHaveLength(2);
    expect(st.getItem(COMPARE_KEY)).not.toBeNull();
  });
  test('bad stored data reads as empty, and a broken storage does not throw', () => {
    const st = new Mem(); st.setItem(COMPARE_KEY, '{nope');
    expect(loadCompareResults(st)).toEqual({});
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } } as unknown as Storage;
    expect(loadCompareResults(broken)).toEqual({});
    expect(() => saveCompareResult('a/b', { correct: 1, total: 1, at: 'x' }, broken)).not.toThrow();
  });
});

describe('real course content', () => {
  let out: string;
  beforeAll(async () => {
    out = mkdtempSync(join(tmpdir(), 'cmp-real-'));
    for (const locale of ['en', 'zh-Hant'] as const) await buildContent({ contentDir: 'content', outDir: out, locale });
  }, 120_000);
  const modules = (locale: string) => {
    const base = join(out, locale);
    return readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((st) =>
      readdirSync(join(base, st.name), { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(base, st.name, d.name, 'module.json')))
        .map((d) => `${st.name}/${d.name}`));
  };
  const load = (locale: string, key: string) => ModuleBundleSchema.parse(JSON.parse(readFileSync(join(out, locale, key, 'module.json'), 'utf8')));

  test('every reviewed module has enough strong-versus-weak pairs, and both languages give the same ids', () => {
    const en = modules('en');
    expect(en.length).toBeGreaterThanOrEqual(8);
    for (const key of en) {
      const a = candidatePairs(load('en', key));
      expect(a.length, key).toBeGreaterThanOrEqual(3);
      expect(a.every((p) => p.otherFit === 'weak' || !load('en', key).sessions.flatMap((s) => s.turns).filter(isDecision).find((d) => d.id === p.decisionId)!.options!.some((o) => o.fit === 'weak')), key).toBe(true);
      if (modules('zh-Hant').includes(key)) {
        const b = candidatePairs(load('zh-Hant', key));
        expect(b.map((p) => [p.sessionId, p.decisionId, p.strongId, p.otherId, p.otherFit]), key)
          .toEqual(a.map((p) => [p.sessionId, p.decisionId, p.strongId, p.otherId, p.otherFit]));
        // The same random source picks the same questions and the same option ids in both languages.
        const qa = drawQuestions(load('en', key), seeded(5)).map((q) => [q.key, q.options.map((o) => o.id)]);
        const qb = drawQuestions(load('zh-Hant', key), seeded(5)).map((q) => [q.key, q.options.map((o) => o.id)]);
        expect(qb, key).toEqual(qa);
      }
    }
  });
});

describe('it cannot change whether a level is passed', () => {
  test('the compare check never imports the progress store or the pass rules', () => {
    for (const f of ['compareCheck.ts', 'CompareCheck.tsx']) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      expect(src, f).not.toMatch(/from '\.\.\/(progress|StoreContext)/);
      expect(src, f).not.toMatch(/useStore|saveAttempt|saveDecision/);
    }
  });
});

describe('option order', () => {
  test('the closer response is not always in the same place: about half the time it is first (real random source)', () => {
    const b = bundle(Array.from({ length: 8 }, () => ({ fits: ['strong', 'workable', 'weak'] as ('strong' | 'workable' | 'weak')[] })));
    let first = 0;
    let total = 0;
    for (let i = 0; i < 400; i++) {
      for (const q of drawQuestions(b)) { total++; if (q.options[0].fit === 'strong') first++; }
    }
    expect(first / total).toBeGreaterThan(0.4);
    expect(first / total).toBeLessThan(0.6);
  });
});
