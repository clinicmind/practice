/**
 * 手動校準用的虛構答案。唯一的來源是 `content/calibration/*.yaml`（不是學生作答，不經建置發布）。
 * 整個 `src/aiManual/` 只靠這個檔案取得答案：沒有任何路徑可以讀到真實作答（scripts/ai-manual-readonly.test.ts 檢查）。
 */
import YAML from 'yaml';
import { z } from 'zod';

export type Locale = 'en' | 'zh-Hant';
export type Kind = 'pass' | 'fail' | 'borderline';
export type Triple<T> = [T, T, T];

export type CalibrationSample = {
  id: string;
  module: string;
  /** 題目 id（和 drills.yaml 相同）。 */
  drill: string;
  locale: Locale;
  kind: Kind;
  context: string;
  client: string;
  criteria: Triple<string>;
  /** 虛構答案。 */
  answer: string;
  /** 顧問寫的草稿判斷，之後由擁有人修改。 */
  expected: Triple<boolean>;
  note: string;
};

const nonEmpty = z.string().refine((s) => s.trim().length > 0, 'empty');
const SampleSchema = z
  .object({
    id: nonEmpty,
    drill: nonEmpty,
    locale: z.enum(['en', 'zh-Hant']),
    kind: z.enum(['pass', 'fail', 'borderline']),
    context: nonEmpty,
    client: nonEmpty,
    criteria: z.tuple([nonEmpty, nonEmpty, nonEmpty]),
    answer: nonEmpty,
    expected: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
    note: z.string().default(''),
  })
  .strict();
const FileSchema = z.object({ module: nonEmpty, samples: z.array(SampleSchema).min(1) }).strict();

/** 讀一個樣本檔。任何問題都丟出錯誤，訊息有檔名。 */
export function parseCalibrationFile(text: string, source: string): CalibrationSample[] {
  let raw: unknown;
  try {
    raw = YAML.parse(text);
  } catch (e) {
    throw new Error(`${source}: not valid YAML (${(e as Error).message.split('\n')[0]})`);
  }
  const parsed = FileSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0]!;
    throw new Error(`${source}: ${i.path.join('.') || 'file'}: ${i.message}`);
  }
  const seen = new Set<string>();
  return parsed.data.samples.map((s) => {
    if (seen.has(s.id)) throw new Error(`${source}: duplicate id ${s.id}`);
    seen.add(s.id);
    return { ...s, module: parsed.data.module } as CalibrationSample;
  });
}

// 只有這一個 glob，只指向 content/calibration。測試會檢查。
const FILES = import.meta.glob('../../content/calibration/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function loadAll(): CalibrationSample[] {
  const out: CalibrationSample[] = [];
  const seen = new Set<string>();
  for (const [path, text] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) {
    for (const s of parseCalibrationFile(text, path.split('/').pop()!)) {
      if (seen.has(s.id)) throw new Error(`duplicate sample id across files: ${s.id}`);
      seen.add(s.id);
      out.push(s);
    }
  }
  return out;
}

export const CALIBRATION: readonly CalibrationSample[] = loadAll();
