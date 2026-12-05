// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { describe, expect, test } from 'vitest';
import { CALIBRATION, parseCalibrationFile } from './samples';

const ROOT = join(__dirname, '..', '..');
const DIR = join(ROOT, 'content', 'calibration');
const files = readdirSync(DIR).filter((f) => f.endsWith('.yaml')).sort();

describe('the 24 invented calibration answers', () => {
  test('4 modules x 3 kinds x 2 languages = 24, ids unique', () => {
    expect(CALIBRATION).toHaveLength(24);
    expect(new Set(CALIBRATION.map((s) => s.id)).size).toBe(24);
    for (const m of ['intake', 'alliance', 'assessment', 'formulation']) {
      for (const kind of ['pass', 'fail', 'borderline']) {
        const hit = CALIBRATION.filter((s) => s.module === m && s.kind === kind);
        expect(hit.map((s) => s.locale).sort(), `${m} ${kind}`).toEqual(['en', 'zh-Hant']);
      }
    }
  });

  test('every sample has exactly 3 criteria, 3 expected judgments and a non-empty answer', () => {
    for (const s of CALIBRATION) {
      expect(s.criteria, s.id).toHaveLength(3);
      expect(s.expected, s.id).toHaveLength(3);
      expect(s.answer.trim().length, s.id).toBeGreaterThan(0);
    }
  });

  test('the clear cases lean the way their kind says; the borderline ones are mixed', () => {
    for (const s of CALIBRATION) {
      const yes = s.expected.filter(Boolean).length;
      if (s.kind === 'pass') expect(yes, s.id).toBe(3);
      if (s.kind === 'fail') expect(yes, s.id).toBeLessThanOrEqual(1);
      if (s.kind === 'borderline') expect(yes, s.id).toBe(2);
    }
  });

  test('every file says up front that the answers are invented, not student work', () => {
    expect(files).toHaveLength(4);
    for (const f of files) expect(readFileSync(join(DIR, f), 'utf8').split('\n')[0], f).toContain('虛構答案，不是學生作答');
  });

  test('the drill text in each sample is the text in the real drills file (so a drift is caught)', () => {
    for (const s of CALIBRATION) {
      const drills = YAML.parse(readFileSync(join(ROOT, 'content', s.locale, 'stages', 'foundations', s.module, 'drills.yaml'), 'utf8')) as {
        id: string; context: string; client: string; criteria: string[];
      }[];
      const d = drills.find((x) => x.id === s.drill);
      expect(d, `${s.id}: drill ${s.drill}`).toBeTruthy();
      expect({ context: s.context, client: s.client, criteria: s.criteria }, s.id).toEqual({ context: d!.context, client: d!.client, criteria: d!.criteria });
    }
  });
});

describe('parseCalibrationFile', () => {
  const good = {
    module: 'm',
    samples: [{ id: 'a', drill: 'm-e01', locale: 'en', kind: 'pass', context: 'c', client: 'x', criteria: ['1', '2', '3'], answer: 'ans', expected: [true, false, true], note: 'n' }],
  };
  const text = (o: unknown) => YAML.stringify(o);

  test('accepts a well-formed file', () => {
    const [s] = parseCalibrationFile(text(good), 'm.yaml');
    expect(s).toMatchObject({ id: 'a', module: 'm', expected: [true, false, true] });
  });
  test.each([
    ['not YAML at all', ': : :\n- ['],
    ['no samples list', text({ module: 'm' })],
    ['two criteria', text({ ...good, samples: [{ ...good.samples[0], criteria: ['1', '2'] }] })],
    ['expected is not 3 booleans', text({ ...good, samples: [{ ...good.samples[0], expected: [true, 'yes', true] }] })],
    ['unknown locale', text({ ...good, samples: [{ ...good.samples[0], locale: 'fr' }] })],
    ['duplicate id in one file', text({ ...good, samples: [good.samples[0], good.samples[0]] })],
    ['empty answer', text({ ...good, samples: [{ ...good.samples[0], answer: '  ' }] })],
  ])('rejects %s, naming the file', (_n, bad) => {
    expect(() => parseCalibrationFile(bad, 'bad.yaml')).toThrow(/bad\.yaml/);
  });
});
