import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  TERMS_FILE,
  convertDeep,
  createHansConverter,
  generateHansStrings,
  loadTerms,
} from './zh-hans';

const terms = loadTerms(TERMS_FILE);
const conv = createHansConverter(terms);

describe('zh-Hans conversion', () => {
  it('is deterministic: the same input always gives the same output', () => {
    const text = '督導和治療師在會談中回饋個案的情緒。';
    const a = createHansConverter(loadTerms(TERMS_FILE))(text);
    const b = createHansConverter(loadTerms(TERMS_FILE))(text);
    expect(a).toBe(b);
    expect(conv(text)).toBe(conv(text));
    expect(conv(text)).toBe('督导和治疗师在会谈中反馈个案的情绪。');
  });

  it('leaves ASCII, ids and punctuation alone', () => {
    expect(conv('intake-e01 / fit: strong — 「測試」')).toBe('intake-e01 / fit: strong — 「测试」');
  });

  it('keeps 個案 as 个案 and never turns it into 来访者', () => {
    expect(conv('個案說：我很累')).toBe('个案说：我很累');
    expect(conv('個案概念化')).toBe('个案概念化');
    expect(conv('個案概念化')).not.toContain('来访者');
  });

  it('does not use OpenCC phrase conversion (it breaks clinical words)', () => {
    expect(conv('核心信念')).toBe('核心信念');
    expect(conv('整合')).toBe('整合');
    expect(conv('互動')).toBe('互动');
    expect(conv('建立關係')).toBe('建立关系');
  });

  it('applies every row of the terms table', () => {
    expect(terms.length).toBeGreaterThanOrEqual(20);
    for (const t of terms) expect(conv(t.from)).toBe(t.to);
  });

  it('terms win over the character conversion, longest match first', () => {
    expect(conv('同理心')).toBe('共情');
    expect(conv('同理探索')).toBe('共情探索');
    expect(conv('帳戶')).toBe('账户');
    expect(conv('登入連結已寄出')).toBe('登录链接已寄出');
  });

  it('convertDeep converts string values, not keys or non-strings', () => {
    const out = convertDeep({ 督導: '督導', n: 3, ok: true, list: ['會談', { id: 'x-1', t: '實習' }], nul: null }, conv);
    expect(out).toEqual({ 督導: '督导', n: 3, ok: true, list: ['会谈', { id: 'x-1', t: '实习' }], nul: null });
  });
});

describe('loadTerms', () => {
  const write = (yaml: string) => {
    const f = join(mkdtempSync(join(tmpdir(), 'terms-')), 't.yaml');
    writeFileSync(f, yaml);
    return f;
  };
  it('every shipped row has a reason and a status', () => {
    for (const t of terms) {
      expect(t.reason.length).toBeGreaterThan(3);
      expect(['待擁有人確認', '已確認']).toContain(t.status);
    }
  });
  it('rejects a duplicate from', () => {
    const f = write('terms:\n  - {from: 督導, to: 督导, reason: r, status: 待擁有人確認}\n  - {from: 督導, to: 督导, reason: r, status: 待擁有人確認}\n');
    expect(() => loadTerms(f)).toThrow(/duplicate/);
  });
  it('rejects a "to" that is still Traditional', () => {
    const f = write('terms:\n  - {from: 督導, to: 督導, reason: r, status: 待擁有人確認}\n');
    expect(() => loadTerms(f)).toThrow(/Simplified/);
  });
  it('rejects a row without a reason', () => {
    const f = write('terms:\n  - {from: 督導, to: 督导, status: 待擁有人確認}\n');
    expect(() => loadTerms(f)).toThrow(/reason/);
  });
  it('an absent file means no terms', () => {
    expect(loadTerms(join(tmpdir(), 'nope-terms.yaml'))).toEqual([]);
  });
});

describe('generateHansStrings', () => {
  const src = [
    "import type { Strings } from './en';",
    '/** 繁體中文介面文字。 */',
    'export const zhHant: Strings = {',
    "  appName: 'ClinicMind 練習',",
    "  guest: { signIn: '登入' },",
    '  drill: { questionOf: (n, total) => `第 ${n} 題，共 ${total} 題` },',
    '};',
  ].join('\n');
  it('renames the export, converts text and marks the file as generated', () => {
    const out = generateHansStrings(src, conv);
    expect(out).toContain('export const zhHans: Strings');
    expect(out).not.toContain('zhHant');
    expect(out).toContain("appName: 'ClinicMind 练习'");
    expect(out).toContain("guest: { signIn: '登录' }");
    expect(out).toContain('`第 ${n} 题，共 ${total} 题`');
    expect(out.split('\n')[0]).toMatch(/AUTO-GENERATED|自動產生|由程式產生/);
  });
  it('fails loudly if the source has no zhHant export', () => {
    expect(() => generateHansStrings('export const x = 1;', conv)).toThrow(/zhHant/);
  });
});
