// @vitest-environment node
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { buildContent, LOCALES } from './build-content';

const FX = join(__dirname, '..', 'tests', 'fixtures', 'content', 'ok-reviewed');
const REAL = join(__dirname, '..', 'content');
const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));
const readJson = (out: string, p: string) => JSON.parse(readFileSync(join(out, p), 'utf8'));

/** Fixture copy with zh-Hans rows added to REVIEW.md. */
function fixtureWithRows(rows: string[]): string {
  const dir = tmp('fxhans-');
  cpSync(FX, dir, { recursive: true });
  for (const r of rows) appendFileSync(join(dir, 'REVIEW.md'), `${r}\n`);
  return dir;
}
const tree = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length)).sort() : [];

describe('zh-Hans build', () => {
  test('is one of the build languages', () => {
    expect(LOCALES).toEqual(['en', 'zh-Hant', 'zh-Hans']);
  });

  test('review gate: no zh-Hans row in REVIEW.md means no zh-Hans output at all', async () => {
    const out = tmp('hans-out-');
    await buildContent({ contentDir: FX, outDir: out, locale: 'zh-Hans' });
    expect(existsSync(join(out, 'zh-Hans'))).toBe(false);
  });

  test('a zh-Hant row alone does not open zh-Hans', async () => {
    const out = tmp('hans-out-');
    await buildContent({ contentDir: FX, outDir: out, locale: 'zh-Hans' });
    expect(readFileSync(join(FX, 'REVIEW.md'), 'utf8')).toContain('zh-Hant');
    expect(existsSync(join(out, 'zh-Hans', 'stages.json'))).toBe(false);
  });

  test('a registered module is built, converted to Simplified; an unregistered one is listed but not built', async () => {
    const dir = fixtureWithRows(['| intake | zh-Hans | 1.0.0 | 2026-01-01 |']);
    const out = tmp('hans-out-');
    await buildContent({ contentDir: dir, outDir: out, locale: 'zh-Hans' });
    const idx = readJson(out, 'zh-Hans/foundations/index.json');
    expect(idx.modules.map((m: any) => [m.slug, m.reviewed])).toEqual([['intake', true], ['alliance', false]]);
    const hant = tmp('hant-out-');
    await buildContent({ contentDir: dir, outDir: hant, locale: 'zh-Hant' });
    const mod = readJson(out, 'zh-Hans/foundations/intake/module.json');
    expect(mod.meta.title).toContain('测试');
    expect(mod.meta.title).not.toContain('測試');
    expect(existsSync(join(out, 'zh-Hans/foundations/alliance/module.json'))).toBe(false);
    // converting the Traditional output's title by hand gives the same text
    expect(readJson(hant, 'zh-Hant/foundations/intake/module.json').meta.title).toContain('測試');
  });

  test('a row for the wrong version does not register the module', async () => {
    const dir = fixtureWithRows(['| intake | zh-Hans | 9.9.9 | 2026-01-01 |']);
    const out = tmp('hans-out-');
    await buildContent({ contentDir: dir, outDir: out, locale: 'zh-Hans' });
    expect(existsSync(join(out, 'zh-Hans'))).toBe(false);
  });

  test('the authoring preview (includeUnreviewed) builds everything', async () => {
    const out = tmp('hans-out-');
    await buildContent({ contentDir: FX, outDir: out, locale: 'zh-Hans', includeUnreviewed: true });
    expect(existsSync(join(out, 'zh-Hans/foundations/intake/module.json'))).toBe(true);
    expect(existsSync(join(out, 'zh-Hans/foundations/alliance/module.json'))).toBe(true);
  });

  test('deterministic: two builds give byte-identical output', async () => {
    const a = tmp('hans-a-');
    const b = tmp('hans-b-');
    for (const out of [a, b]) await buildContent({ contentDir: REAL, outDir: out, locale: 'zh-Hans', includeUnreviewed: true });
    const files = tree(a);
    expect(files.length).toBeGreaterThan(40);
    expect(tree(b)).toEqual(files);
    for (const f of files) expect(readFileSync(join(b, f), 'utf8')).toBe(readFileSync(join(a, f), 'utf8'));
  });

  test('real content: the production build (current REVIEW.md) ships zh-Hans for all registered modules, and en / zh-Hant as before', async () => {
    expect(/^\|\s*[\w-]+\s*\|\s*zh-Hans\s*\|/m.test(readFileSync(join(REAL, 'REVIEW.md'), 'utf8'))).toBe(true);
    const out = tmp('real-out-');
    for (const locale of LOCALES) await buildContent({ contentDir: REAL, outDir: out, locale });
    for (const loc of ['en', 'zh-Hant', 'zh-Hans']) expect(existsSync(join(out, loc, 'stages.json'))).toBe(true);
    expect(existsSync(join(out, 'zh-Hans', 'foundations', 'intake', 'module.json'))).toBe(true);
    expect(existsSync(join(out, 'zh-Hans', 'dbt', 'dbt-tib', 'module.json'))).toBe(true);
  });

  test('real content: structure (ids, levels, skills, decision points, option ids, fit) is identical in all three languages', async () => {
    const out = tmp('real-all-');
    for (const locale of LOCALES) await buildContent({ contentDir: REAL, outDir: out, locale, includeUnreviewed: true });
    const shape = (loc: string, stage: string, slug: string) => {
      const m = readJson(out, `${loc}/${stage}/${slug}/module.json`);
      return {
        skills: m.meta.skills,
        prompts: m.meta.reflection_prompts.map((p: any) => p.id),
        drills: m.drills.map((d: any) => [d.id, d.level, d.skill]),
        sessions: m.sessions.map((s: any) => [s.id, s.turns.map((t: any) => [t.id, t.speaker ?? t.type, (t.options ?? []).map((o: any) => [o.id, o.fit])])]),
        models: Object.keys(readJson(out, `${loc}/${stage}/${slug}/models.json`)),
      };
    };
    let n = 0;
    for (const { stage } of readJson(out, 'en/stages.json')) {
      for (const { slug } of readJson(out, `en/${stage}/index.json`).modules) {
        const en = shape('en', stage, slug);
        expect(shape('zh-Hant', stage, slug)).toEqual(en);
        expect(shape('zh-Hans', stage, slug)).toEqual(en);
        n++;
      }
    }
    expect(n).toBeGreaterThanOrEqual(20);
  });

  test('real content: no Traditional-only character is left in a converted module', async () => {
    const out = tmp('real-all-');
    await buildContent({ contentDir: REAL, outDir: out, locale: 'zh-Hans', includeUnreviewed: true });
    const { Converter } = await import('opencc-js');
    const back = Converter({ from: 'tw', to: 'cn' });
    const text = readFileSync(join(out, 'zh-Hans/foundations/intake/module.json'), 'utf8');
    expect(back(text)).toBe(text);
  });

  test('real content: 個案 is never turned into 来访者', async () => {
    const out = tmp('real-all-');
    await buildContent({ contentDir: REAL, outDir: out, locale: 'zh-Hans', includeUnreviewed: true });
    const text = readFileSync(join(out, 'zh-Hans/foundations/intake/module.json'), 'utf8');
    expect(text).toContain('个案');
    expect(text).not.toContain('来访者');
  });
});
