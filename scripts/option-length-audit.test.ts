// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  measureLength,
  analyzePoint,
  summarize,
  loadDecisionPoints,
  isSevere,
  needsFix,
  FIX_RATIO,
  type DecisionPoint,
} from './option-length-audit';

const CONTENT = join(__dirname, '..', 'content');

describe('measureLength', () => {
  test('English counts words, not punctuation', () => {
    expect(measureLength("It's a fair thing to ask for.", 'en')).toBe(7);
    expect(measureLength('Yes — and —  no.', 'en')).toBe(3);
  });
  test('Chinese counts characters, not punctuation or spaces', () => {
    expect(measureLength('他安靜了，這是最難受的部分。', 'zh-Hant')).toBe(12);
    expect(measureLength('我 想 聽 聽 看。', 'zh-Hant')).toBe(5);
  });
  test('Chinese text with a Latin word or number counts each as one unit', () => {
    expect(measureLength('這是 EFT 的第 3 次', 'zh-Hant')).toBe(2 + 1 + 2 + 1 + 1);
  });
  test('empty text is zero', () => {
    expect(measureLength('', 'en')).toBe(0);
  });
});

const point = (lens: [number, number, number], fits = ['strong', 'workable', 'weak']): DecisionPoint => ({
  stage: 's',
  module: 'm',
  id: 'p',
  options: lens.map((len, i) => ({ id: 'abc'[i], fit: fits[i] as 'strong', len })),
});

describe('analyzePoint', () => {
  test('strong strictly longest and ratio against the mean of the others', () => {
    const r = analyzePoint(point([30, 10, 20]));
    expect(r.strongIsLongest).toBe(true);
    expect(r.ratio).toBeCloseTo(2);
    expect(r.baseline).toBeCloseTo(1 / 3);
  });
  test('a tie for longest is not counted as longest', () => {
    const r = analyzePoint(point([20, 20, 10]));
    expect(r.strongIsLongest).toBe(false);
    expect(r.tiedForLongest).toBe(true);
  });
  test('strong not longest', () => {
    expect(analyzePoint(point([10, 30, 20])).strongIsLongest).toBe(false);
  });
  test('uses the first strong option when there is one strong', () => {
    const r = analyzePoint(point([10, 30, 20], ['weak', 'strong', 'workable']));
    expect(r.strongIsLongest).toBe(true);
  });
});

describe('isSevere', () => {
  test('longest and at least 40% longer than the others on average', () => {
    expect(isSevere(analyzePoint(point([14, 10, 10])))).toBe(true);
    expect(isSevere(analyzePoint(point([13, 10, 10])))).toBe(false);
    expect(isSevere(analyzePoint(point([10, 5, 5, ] as any)))).toBe(true);
    expect(isSevere(analyzePoint(point([30, 40, 10])))).toBe(false);
  });
});

describe('needsFix', () => {
  test('flags a point when either language is at or above the fix ratio', () => {
    const bad = analyzePoint(point([30, 10, 10]));
    const ok = analyzePoint(point([12, 10, 10]));
    expect(FIX_RATIO).toBe(3);
    expect(needsFix([ok, bad])).toBe(true);
    expect(needsFix([ok, undefined])).toBe(false);
  });
});

describe('summarize', () => {
  test('share longest, mean ratio and baseline', () => {
    const rows = [point([30, 10, 20]), point([10, 30, 20]), point([10, 10, 10])].map(analyzePoint);
    const s = summarize(rows);
    expect(s.points).toBe(3);
    expect(s.longestShare).toBeCloseTo(1 / 3);
    expect(s.baseline).toBeCloseTo(1 / 3);
    expect(s.meanRatio).toBeCloseTo((2 + 0.5 * 1 + 1) / 3 - 0 + 0, 0);
  });
  test('empty input does not divide by zero', () => {
    expect(summarize([]).points).toBe(0);
  });
});

describe('loadDecisionPoints', () => {
  test('reads choice points only, from a small tree', () => {
    const root = mkdtempSync(join(tmpdir(), 'audit-'));
    const dir = join(root, 'en', 'stages', 'st', 'mod');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 'walkthrough.yaml'),
      `sessions:
  - id: s1
    title: t
    turns:
      - { id: t1, speaker: client, text: hello }
      - id: d1
        type: choice
        prompt: p
        options:
          - { id: a, text: "one two three", fit: strong, note: n }
          - { id: b, text: "one", fit: weak, note: n }
          - { id: c, text: "one two", fit: workable, note: n }
        actual: "one two three"
        rationale: r
      - { id: d2, type: free, prompt: p, actual: a, rationale: r }
`,
    );
    const pts = loadDecisionPoints(root, 'en');
    expect(pts).toHaveLength(1);
    expect(pts[0].stage).toBe('st');
    expect(pts[0].module).toBe('mod');
    expect(pts[0].options.map((o) => o.len)).toEqual([3, 1, 2]);
  });
});

describe('real content', () => {
  for (const locale of ['en', 'zh-Hant'] as const) {
    test(`${locale}: 25 modules (incl. ethics, ethics-risk, ethics-judgement, virtues and ethics-records), every choice point has one strong option`, () => {
      const pts = loadDecisionPoints(CONTENT, locale);
      expect(new Set(pts.map((p) => p.module)).size).toBe(25);
      expect(pts.length).toBeGreaterThan(50);
      for (const p of pts) expect(p.options.filter((o) => o.fit === 'strong').length).toBeGreaterThanOrEqual(1);
    });
  }
  test('both languages have the same decision point ids', () => {
    const a = loadDecisionPoints(CONTENT, 'en').map((p) => p.id);
    const b = loadDecisionPoints(CONTENT, 'zh-Hant').map((p) => p.id);
    expect(b).toEqual(a);
  });
});
