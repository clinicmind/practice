// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildSample } from './zh-hans-sample';
import { TERMS_FILE, loadTerms } from './zh-hans';

describe('zh-Hans review sample', () => {
  const md = buildSample();
  it('has the four parts the owner asked for', () => {
    expect(md).toContain('## 1. 模組簡介');
    expect(md).toContain('## 2. 療程走讀：第一節');
    expect(md).toContain('## 3. 練習題（前 5 題）');
    expect(md).toContain('## 5. 用語對照表');
    expect((md.match(/^### intake-e0\d/gm) ?? []).length).toBe(5);
  });
  it('lists every row of the terms table', () => {
    for (const t of loadTerms(TERMS_FILE)) expect(md).toContain(`| ${t.from} | ${t.to} |`);
  });
  it('shows Traditional and Simplified side by side', () => {
    expect(md).toContain('繁：');
    expect(md).toContain('简：');
    expect(md).toContain('初次会谈与治疗架构');
  });
});
