/** 把貼回的判斷和顧問草稿的預期判斷對照：逐條一致率、整體一致率、Cohen's kappa（和 T11 分析腳本同一個函式）。 */
import { cohenKappa, type Label } from '../../scripts/consistency-stats';
import type { CalibrationSample } from './samples';

export const PLAN_JUDGMENTS = 120; // 40 份 × 3 條標準，見一致性檢驗設計文件（docs/plans，2026-11-23）

export type Difference = { id: string; criterion: number; expected: boolean; ai: boolean };
export type Comparison = {
  samples: number;
  judgments: number;
  agree: number;
  rate: number;
  perCriterion: { agree: number; total: number; rate: number }[];
  kappa: number | null;
  differences: Difference[];
  /** AI 判做到，預期判沒做到。 */
  aiTooGenerous: number;
  /** AI 判沒做到，預期判做到。 */
  aiTooStrict: number;
  /** 判斷數少於正式計畫（120）時，結果只是試行。 */
  pilot: boolean;
};

const label = (b: boolean): Label => (b ? '是' : '否');

export function compareWithExpected(batch: readonly CalibrationSample[], results: Record<string, { met: boolean }[]>): Comparison {
  const exp: Label[] = [];
  const got: Label[] = [];
  const differences: Difference[] = [];
  const perCriterion = [0, 1, 2].map(() => ({ agree: 0, total: 0, rate: 0 }));
  for (const s of batch) {
    const r = results[s.id];
    if (!r) throw new Error(`no result for ${s.id}`);
    for (let c = 0; c < 3; c++) {
      const e = s.expected[c]!;
      const a = r[c]!.met;
      exp.push(label(e));
      got.push(label(a));
      perCriterion[c]!.total++;
      if (e === a) perCriterion[c]!.agree++;
      else differences.push({ id: s.id, criterion: c, expected: e, ai: a });
    }
  }
  for (const p of perCriterion) p.rate = p.total === 0 ? 0 : p.agree / p.total;
  const agree = perCriterion.reduce((n, p) => n + p.agree, 0);
  return {
    samples: batch.length,
    judgments: exp.length,
    agree,
    rate: exp.length === 0 ? 0 : agree / exp.length,
    perCriterion,
    kappa: exp.length === 0 ? null : cohenKappa(got, exp),
    differences,
    aiTooGenerous: differences.filter((d) => d.ai && !d.expected).length,
    aiTooStrict: differences.filter((d) => !d.ai && d.expected).length,
    pilot: exp.length < PLAN_JUDGMENTS,
  };
}
