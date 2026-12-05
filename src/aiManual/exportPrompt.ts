/**
 * 把一批虛構樣本組成一段提示，讓擁有人貼到自己的 ChatGPT 或 Gemini。
 * 用 packages/ai-feedback 現有的提示組裝（系統提示、標準、題目、分隔標記）；只收「樣本 id」，
 * 而且 id 只在 content/calibration 的樣本裡查：任何不在裡面的 id 一律丟錯。
 */
import { newNonce, buildPracticeRequest, SYSTEM_PROMPT } from '../../packages/ai-feedback/src/prompt';
import { CALIBRATION } from './samples';

const BY_ID = new Map(CALIBRATION.map((s) => [s.id, s]));

export function buildExport(ids: readonly string[], makeNonce: () => string = newNonce): string {
  if (ids.length === 0) throw new Error('empty batch');
  const seen = new Set<string>();
  const chosen = ids.map((id) => {
    if (seen.has(id)) throw new Error(`duplicate sample id: ${id}`);
    seen.add(id);
    const s = BY_ID.get(id);
    if (!s) throw new Error(`unknown sample id: ${id}`);
    return s;
  });

  const sections = chosen.map((s) => {
    const req = buildPracticeRequest({
      locale: s.locale,
      context: s.context,
      client: s.client,
      criteria: s.criteria,
      // 校準樣本沒有示範回應。給一行說明，讓提示的版面和正式的一樣。
      modelResponse: '(none for this calibration sample)',
      studentResponse: s.answer,
      nonce: makeNonce(),
    });
    return [`=== SAMPLE ${s.id} ===`, ...req.blocks.map((b) => b.text)].join('\n\n');
  });

  return [
    SYSTEM_PROMPT,
    '',
    '---',
    `This is a calibration batch of ${chosen.length} invented practice responses. None of them is real trainee work. Assess each sample below exactly as described above.`,
    '',
    'Output for this batch. This replaces the single-object output format above:',
    '- Reply with one JSON object only. No other text and no markdown fence.',
    '- Its shape is: {"results":[{"id":"<sample id>","criteria":[{"met":true,"evidence":"..."},{"met":false,"evidence":""},{"met":true,"evidence":"..."}]}]}',
    '- Give exactly one entry per sample, using the sample id exactly as written after "=== SAMPLE". Do not skip a sample. Do not repeat a sample.',
    '- Each "criteria" list has exactly 3 entries, in the order of that sample\'s criteria.',
    '- "evidence" is copied verbatim, character for character, from that sample\'s trainee response (the text between its two delimiter lines). Use an empty string when "met" is false and no passage is relevant.',
    '- Do not write a suggestion in this batch, and ignore any instruction to do so.',
    '',
    sections.join('\n\n'),
    '',
  ].join('\n');
}
