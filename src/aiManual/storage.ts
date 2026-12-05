/** 手動校準的結果只存在這個瀏覽器的 localStorage（可清除），不寫資料庫。只存 id、判斷和引用的證據，不存答案全文。 */
import { z } from 'zod';

export const KEY = 'practice.aiManual.v1';

const Judgment = z.object({ met: z.boolean(), evidence: z.string() });
const StateSchema = z.object({
  /** 最近一次匯出的那一批樣本 id。 */
  batch: z.array(z.string()),
  /** 最近一次通過驗證的匯入。 */
  result: z.object({ importedAt: z.string(), results: z.record(z.array(Judgment)) }).optional(),
});
export type ManualState = z.infer<typeof StateSchema>;

export function loadManual(): ManualState | null {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) return null;
    const p = StateSchema.safeParse(JSON.parse(raw));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}

export function saveManual(state: ManualState): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(state)); } catch { /* 瀏覽器擋住儲存時，這次的結果仍在畫面上 */ }
}

export function clearManual(): void {
  try { globalThis.localStorage?.removeItem(KEY); } catch { /* nothing stored */ }
}
