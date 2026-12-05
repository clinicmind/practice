/**
 * 讀回擁有人貼回的 JSON。任何錯誤都整批不存，並說明每一個錯誤在哪裡（種類 + 參數，文字在 i18n 的 aiManual.problems）。
 * 證據核對用和正式環境同一個規則（packages/ai-feedback 的 foldWhitespace）。
 */
import { foldWhitespace } from '../../packages/ai-feedback/src/evidence';
import type { CalibrationSample } from './samples';

export type Judgment = { met: boolean; evidence: string };
export type Problem =
  | { kind: 'empty' }
  | { kind: 'not_json' }
  | { kind: 'shape' }
  | { kind: 'bad_entry'; position: number }
  | { kind: 'unknown_id'; id: string }
  | { kind: 'duplicate_id'; id: string }
  | { kind: 'missing_id'; id: string }
  | { kind: 'criteria_count'; id: string; count: number }
  | { kind: 'bad_judgment'; id: string; criterion: number }
  | { kind: 'evidence_not_in_answer'; id: string; criterion: number; evidence: string };

export type ParseResult =
  | { ok: true; results: Record<string, Judgment[]>; unsupported: { id: string; criterion: number }[] }
  | { ok: false; problems: Problem[] };

/** 去掉 markdown 圍欄；沒有圍欄就取第一個 { 或 [ 到最後一個對應的括號（前後有說明文字時）。 */
function extractJson(text: string): string {
  const fenced = text.match(/```[a-zA-Z]*\s*\n?([\s\S]*?)```/);
  const body = (fenced ? fenced[1]! : text).trim();
  if (body.startsWith('{') || body.startsWith('[')) return body;
  const start = body.search(/[[{]/);
  if (start < 0) return body;
  const close = body[start] === '{' ? '}' : ']';
  const end = body.lastIndexOf(close);
  return end > start ? body.slice(start, end + 1) : body;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseReply(text: string, batch: readonly CalibrationSample[]): ParseResult {
  if (text.trim() === '') return { ok: false, problems: [{ kind: 'empty' }] };
  let data: unknown;
  try {
    data = JSON.parse(extractJson(text));
  } catch {
    return { ok: false, problems: [{ kind: 'not_json' }] };
  }
  const list = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.results) ? data.results : null;
  if (!list) return { ok: false, problems: [{ kind: 'shape' }] };

  const byId = new Map(batch.map((s) => [s.id, s]));
  const problems: Problem[] = [];
  const results: Record<string, Judgment[]> = {};
  const unsupported: { id: string; criterion: number }[] = [];
  const seen = new Set<string>();

  list.forEach((entry, position) => {
    if (!isObj(entry) || typeof entry.id !== 'string' || !Array.isArray(entry.criteria)) {
      problems.push({ kind: 'bad_entry', position: position + 1 });
      return;
    }
    const id = entry.id;
    const sample = byId.get(id);
    if (!sample) { problems.push({ kind: 'unknown_id', id }); return; }
    if (seen.has(id)) { problems.push({ kind: 'duplicate_id', id }); return; }
    seen.add(id);
    if (entry.criteria.length !== 3) { problems.push({ kind: 'criteria_count', id, count: entry.criteria.length }); return; }

    const hay = foldWhitespace(sample.answer);
    const judged: Judgment[] = [];
    let ok = true;
    entry.criteria.forEach((c: unknown, criterion: number) => {
      if (!isObj(c) || typeof c.met !== 'boolean' || typeof c.evidence !== 'string') {
        problems.push({ kind: 'bad_judgment', id, criterion });
        ok = false;
        return;
      }
      if (c.evidence !== '' && !hay.includes(foldWhitespace(c.evidence))) {
        problems.push({ kind: 'evidence_not_in_answer', id, criterion, evidence: c.evidence });
        ok = false;
        return;
      }
      if (c.met && c.evidence === '') unsupported.push({ id, criterion });
      judged.push({ met: c.met, evidence: c.evidence });
    });
    if (ok) results[id] = judged;
  });

  for (const s of batch) if (!seen.has(s.id)) problems.push({ kind: 'missing_id', id: s.id });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, results, unsupported };
}
