/**
 * 一致性檢驗的純統計函式（沒有 Node 依賴，瀏覽器也能用）。
 * 手動校準頁（src/aiManual）和離線分析腳本（analyze-consistency.ts）用同一個 Cohen's kappa。
 */
export type Label = '是' | '否';
const EPS = 1e-9;

/** Cohen's kappa，兩位評分者、兩類。pe = 1（兩邊都只用同一類）時沒有定義，回 null，不編數字。 */
export function cohenKappa(a: Label[], b: Label[]): number | null {
  if (a.length !== b.length || a.length === 0) throw new Error('cohenKappa: 兩邊長度要相同且不為 0');
  const n = a.length;
  let agree = 0, ay = 0, by = 0;
  for (let i = 0; i < n; i++) { if (a[i] === b[i]) agree++; if (a[i] === '是') ay++; if (b[i] === '是') by++; }
  const po = agree / n;
  const pe = (ay / n) * (by / n) + (1 - ay / n) * (1 - by / n);
  if (Math.abs(1 - pe) < EPS) return null;
  return (po - pe) / (1 - pe);
}
