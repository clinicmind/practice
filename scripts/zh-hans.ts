import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as OpenCC from 'opencc-js';
import { parse } from 'yaml';

/**
 * Simplified Chinese (zh-Hans) is generated from the reviewed Traditional text, never written by hand.
 * Layer 1: OpenCC tw → cn (character forms only; phrase conversion "twp" is not used because it breaks clinical
 * words such as 核心 / 互動 / 整合 / 建立關係). Layer 2: the terms table, which wins over layer 1 (longest match).
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const TERMS_FILE = join(ROOT, 'content', 'zh-Hans-terms.yaml');
export const I18N_SOURCE = join(ROOT, 'src', 'i18n', 'zh-Hant.ts');
export const I18N_OUTPUT = join(ROOT, 'src', 'i18n', 'zh-Hans.ts');

export type TermStatus = '待擁有人確認' | '已確認';
export interface Term { from: string; to: string; reason: string; status: TermStatus }
export type Convert = (text: string) => string;

const charOnly = OpenCC.Converter({ from: 'tw', to: 'cn' });

export function loadTerms(file: string = TERMS_FILE): Term[] {
  if (!existsSync(file)) return [];
  const raw = parse(readFileSync(file, 'utf8')) as { terms?: unknown } | null;
  const rows = raw?.terms ?? [];
  if (!Array.isArray(rows)) throw new Error(`${file}: "terms" must be a list`);
  const seen = new Set<string>();
  return rows.map((r, i): Term => {
    const at = `${file}: terms[${i}]`;
    const row = (r ?? {}) as Record<string, unknown>;
    for (const k of ['from', 'to', 'reason'] as const) {
      if (typeof row[k] !== 'string' || !(row[k] as string).trim()) throw new Error(`${at}: missing ${k}`);
    }
    const { from, to, reason } = row as Record<'from' | 'to' | 'reason', string>;
    if (row.status !== '待擁有人確認' && row.status !== '已確認') throw new Error(`${at}: status must be 待擁有人確認 or 已確認`);
    if (seen.has(from)) throw new Error(`${at}: duplicate from "${from}"`);
    seen.add(from);
    if (charOnly(to) !== to) throw new Error(`${at}: "to" (${to}) must already be Simplified (it would change to ${charOnly(to)})`);
    return { from, to, reason, status: row.status };
  });
}

export function createHansConverter(terms: readonly Term[]): Convert {
  if (!terms.length) return charOnly;
  const dict = terms.map((t) => [t.from, t.to] as const);
  // Stage 1: the terms (longest match). Stage 2: OpenCC tw → cn on whatever is left.
  return OpenCC.ConverterFactory([dict], OpenCC.Locale.from.tw, OpenCC.Locale.to.cn);
}

/** Converts every string value; keys, numbers and booleans stay as they are. */
export function convertDeep<T>(value: T, conv: Convert): T {
  if (typeof value === 'string') return conv(value) as T;
  if (Array.isArray(value)) return value.map((v) => convertDeep(v, conv)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convertDeep(v, conv)])) as T;
  }
  return value;
}

const HEADER = '// 由程式產生，不要手改（AUTO-GENERATED）。來源：src/i18n/zh-Hant.ts ＋ content/zh-Hans-terms.yaml。\n'
  + '// 產生指令：npm run content（scripts/zh-hans.ts）。這個檔案不提交（.gitignore）。\n';

/**
 * Converts the whole source text of zh-Hant.ts. Only Chinese characters change, so code, keys and `${…}` stay.
 * Function-valued strings (template literals) are handled the same way, which is why this works on source text.
 */
export function generateHansStrings(zhHantSource: string, conv: Convert): string {
  if (!/export const zhHant\b/.test(zhHantSource)) throw new Error('zh-Hant.ts: no "export const zhHant" found');
  return HEADER + conv(zhHantSource).replace(/export const zhHant\b/, 'export const zhHans');
}

export function writeHansStrings(termsFile: string = TERMS_FILE, source = I18N_SOURCE, output = I18N_OUTPUT): void {
  const text = generateHansStrings(readFileSync(source, 'utf8'), createHansConverter(loadTerms(termsFile)));
  if (!existsSync(output) || readFileSync(output, 'utf8') !== text) writeFileSync(output, text);
}

/** The studio's texts and cases (src/studio/content/zh-Hant.ts) get the same treatment: generated, never committed. */
export const STUDIO_SOURCE = join(ROOT, 'src', 'studio', 'content', 'zh-Hant.ts');
export const STUDIO_OUTPUT = join(ROOT, 'src', 'studio', 'content', 'zh-Hans.ts');
export function generateHansCases(zhHantSource: string, conv: Convert): string {
  if (!/export const casesZhHant\b/.test(zhHantSource)) throw new Error('studio content: no "export const casesZhHant" found');
  return HEADER.replace('src/i18n/zh-Hant.ts', 'src/studio/content/zh-Hant.ts') + conv(zhHantSource).replace(/export const (\w+)ZhHant\b/g, 'export const $1ZhHans');
}
export function writeHansCases(termsFile: string = TERMS_FILE, source = STUDIO_SOURCE, output = STUDIO_OUTPUT): void {
  const text = generateHansCases(readFileSync(source, 'utf8'), createHansConverter(loadTerms(termsFile)));
  if (!existsSync(output) || readFileSync(output, 'utf8') !== text) writeFileSync(output, text);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) { writeHansStrings(); writeHansCases(); }
