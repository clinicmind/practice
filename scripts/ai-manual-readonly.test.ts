// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';

// The manual calibration screen must only ever see the invented answers in content/calibration.
// "Cannot" is shown here by reading the code: the screen's files have no way to reach a student's attempt,
// the progress store, the database or the network. Adding a path is a decision, so this list is short on purpose.
const root = join(__dirname, '..');
const dir = join(root, 'src', 'aiManual');
const code = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
/** Strip comments, so this file's rules apply to code and not to the notes that explain it. */
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const ALLOWED_IMPORTS = [
  /^\.\/[A-Za-z]+$/, // its own files
  /^\.\.\/i18n$/,
  /^\.\.\/\.\.\/packages\/ai-feedback\/src\/(prompt|evidence)$/,
  /^\.\.\/\.\.\/scripts\/consistency-stats$/,
  /^react$/, /^yaml$/, /^zod$/,
];

describe('src/aiManual only reads content/calibration', () => {
  test('there are source files to check', () => {
    expect(code.sort()).toEqual(['AiManualPanel.tsx', 'compare.ts', 'exportPrompt.ts', 'importResult.ts', 'samples.ts', 'storage.ts']);
  });

  test('every import is on the short list (no progress store, no Supabase, no attempts, no content client)', () => {
    for (const f of code) {
      const specs = [...strip(read(f)).matchAll(/(?:from|import)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map((m) => m[1]!);
      for (const s of specs) expect(ALLOWED_IMPORTS.some((r) => r.test(s)), `${f} imports ${s}`).toBe(true);
    }
  });

  test('no network, no database, no student data and no file access in the code', () => {
    const banned = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|supabase|createLocalStore|StoreContext|useStore|listAttempts|\battempts?\b|sessionStorage|indexedDB|node:fs|readFileSync/i;
    for (const f of code) expect(strip(read(f)), f).not.toMatch(banned);
  });

  test('localStorage is touched only by storage.ts, and only under its own key', () => {
    for (const f of code) {
      const uses = /localStorage/.test(strip(read(f)));
      expect(uses, f).toBe(f === 'storage.ts');
    }
    expect(read('storage.ts')).toContain("'practice.aiManual.v1'");
  });

  test('the one place that loads files is a single glob, and it points at content/calibration', () => {
    const globs = code.flatMap((f) => [...strip(read(f)).matchAll(/import\.meta\.glob\(\s*(['"`])([^'"`]+)\1/g)].map((m) => `${f}: ${m[2]}`));
    expect(globs).toEqual(['samples.ts: ../../content/calibration/*.yaml']);
    expect(relative(root, join(dir, '../../content/calibration'))).toBe('content/calibration');
    expect(/dynamic|import\(/.test(strip(code.map(read).join('\n')).replace(/import\.meta\.glob/g, ''))).toBe(false);
  });

  test('the export takes sample ids only, and looks them up in the calibration list', () => {
    const src = strip(read('exportPrompt.ts'));
    expect(src).toMatch(/export function buildExport\(ids: readonly string\[\]/);
    expect(src).toContain('CALIBRATION');
    expect(src).toContain('unknown sample id');
  });

  test('the calibration folder is not part of any build input', () => {
    const buildScript = readFileSync(join(root, 'scripts', 'build-content.ts'), 'utf8');
    expect(buildScript).not.toMatch(/calibration/);
    const files = readdirSync(join(root, 'public'), { recursive: true }).map(String);
    expect(files.filter((f) => /calibration/i.test(f))).toEqual([]);
  });
});
