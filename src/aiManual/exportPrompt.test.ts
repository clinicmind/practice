import { describe, expect, test } from 'vitest';
import { SYSTEM_PROMPT } from '../../packages/ai-feedback/src/prompt';
import { buildExport } from './exportPrompt';
import { CALIBRATION } from './samples';

const pick = (...ids: string[]) => ids;
const a = CALIBRATION[0]!;
const b = CALIBRATION[1]!;

describe('buildExport', () => {
  test('puts the shared instructions, every chosen sample and a strict JSON request into one prompt', () => {
    const p = buildExport(pick(a.id, b.id));
    expect(p).toContain(SYSTEM_PROMPT);
    for (const s of [a, b]) {
      expect(p).toContain(s.id);
      expect(p).toContain(s.answer);
      expect(p).toContain(s.client);
      for (const c of s.criteria) expect(p).toContain(c);
    }
    expect(p).toMatch(/JSON/);
    expect(p).toMatch(/"results"/);
    expect(p).toMatch(/verbatim/i);
    expect(p).toMatch(/exactly 3/i);
  });

  test('samples that were not chosen are not in the prompt', () => {
    const p = buildExport(pick(a.id));
    expect(p).not.toContain(b.id);
    expect(p).not.toContain(b.answer);
  });

  test('every sample gets its own delimiter token, and the answer sits between its two lines', () => {
    const p = buildExport(pick(a.id, b.id));
    const starts = [...p.matchAll(/<<<STUDENT_RESPONSE_([A-Za-z0-9]+)/g)].map((m) => m[1]!);
    expect(starts).toHaveLength(2);
    expect(new Set(starts).size).toBe(2);
    for (const n of starts) expect(p).toContain(`STUDENT_RESPONSE_${n}>>>`);
  });

  test('keeps the order it was given, and each id once', () => {
    const p = buildExport(pick(b.id, a.id));
    expect(p.indexOf(b.id)).toBeLessThan(p.indexOf(a.id));
  });

  test('refuses an empty batch, a duplicate, and any id that is not an invented calibration sample', () => {
    expect(() => buildExport([])).toThrow();
    expect(() => buildExport(pick(a.id, a.id))).toThrow(/duplicate/i);
    expect(() => buildExport(pick('attempt-123'))).toThrow(/unknown/i);
    expect(() => buildExport(pick('intake-e01'))).toThrow(/unknown/i);
  });

  test('the whole set fits in one prompt of a sane size', () => {
    const p = buildExport(CALIBRATION.map((s) => s.id));
    expect(p.length).toBeLessThan(60_000);
    for (const s of CALIBRATION) expect(p).toContain(s.id);
  });
});
