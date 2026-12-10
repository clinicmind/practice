import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { I18N_SOURCE, TERMS_FILE, createHansConverter, loadTerms, type Convert } from './zh-hans';

/** A review sample for the owner: module 1 (intake) in Traditional and Simplified side by side, plus the terms table. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODULE_DIR = join(ROOT, 'content', 'zh-Hant', 'stages', 'foundations', 'intake');
const read = (f: string) => parse(readFileSync(join(MODULE_DIR, f), 'utf8'));

function allText(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? [allText(join(dir, e.name))] : e.name.endsWith('.yaml') ? [readFileSync(join(dir, e.name), 'utf8')] : []))
    .join('\n');
}
const count = (text: string, word: string) => text.split(word).length - 1;

/** One pair of lines. The Simplified line is marked when it differs. */
function pair(label: string, hant: string, conv: Convert): string {
  const hans = conv(hant);
  return `- **${label}**\n  - 繁：${hant}\n  - 简：${hans}${hans === hant ? '（與繁體相同）' : ''}`;
}

export function buildSample(conv: Convert = createHansConverter(loadTerms(TERMS_FILE)), date = '2026-12-10'): string {
  const terms = loadTerms(TERMS_FILE);
  const meta = read('module.yaml');
  const wt = read('walkthrough.yaml');
  const drills = read('drills.yaml') as { id: string; level: string; skill: string; context: string; client: string; criteria: string[] }[];
  const models = read('models.yaml') as Record<string, { model_response: string; why: string; avoid: string }>;
  const courseText = allText(join(ROOT, 'content', 'zh-Hant')) + '\n' + readFileSync(I18N_SOURCE, 'utf8');
  const L: string[] = [];

  L.push(`# 簡體中文（zh-Hans）樣本：基礎模組 1「初次會談與治療架構」`);
  L.push('');
  L.push(`產生日期：${date}。這份文件由程式產生（\`scripts/zh-hans-sample.ts\`），給擁有人看簡體版長什麼樣。`);
  L.push('');
  L.push('- 簡體版由已審核的繁體內容用 OpenCC（tw → cn，只轉字形）加上 `content/zh-Hans-terms.yaml` 的用語對照表自動產生。不是重寫。');
  L.push('- **這次沒有在 `content/REVIEW.md` 登記任何 zh-Hans 模組**，所以正式網站不會出現簡體版。');
  L.push('- 請特別看第 5 節的用語表：每一條都標「待擁有人確認」。');
  L.push('');
  L.push('## 1. 模組簡介');
  L.push('');
  L.push(pair('標題', meta.title, conv));
  L.push(pair('簡介', meta.intro, conv));
  L.push('');
  L.push('反思題：');
  L.push('');
  for (const p of meta.reflection_prompts) L.push(pair(p.id, p.text, conv));
  L.push('');
  L.push(`## 2. 療程走讀：第一節（${wt.sessions[0].id}）`);
  L.push('');
  L.push(pair('節標題', wt.sessions[0].title, conv));
  L.push('');
  for (const t of wt.sessions[0].turns) {
    if (t.options) {
      L.push(pair(`${t.id}（選擇）題目`, t.prompt, conv));
      for (const o of t.options) {
        L.push(pair(`${t.id} 選項 ${o.id}（${o.fit}）`, o.text, conv));
        L.push(pair(`${t.id} 選項 ${o.id} 說明`, o.note, conv));
      }
      if (t.actual) L.push(pair(`${t.id} 實際說的話`, t.actual, conv));
      if (t.rationale) L.push(pair(`${t.id} 原因`, t.rationale, conv));
    } else if (t.type === 'free') {
      L.push(pair(`${t.id}（寫作）題目`, t.prompt, conv));
      if (t.actual) L.push(pair(`${t.id} 實際說的話`, t.actual, conv));
      if (t.rationale) L.push(pair(`${t.id} 原因`, t.rationale, conv));
    } else {
      L.push(pair(`${t.id} ${t.speaker === 'client' ? '個案' : '治療師'}`, t.text ?? '', conv));
    }
    L.push('');
  }
  L.push('## 3. 練習題（前 5 題）');
  L.push('');
  for (const d of drills.slice(0, 5)) {
    L.push(`### ${d.id}（${d.level}／${d.skill}）`);
    L.push('');
    L.push(pair('情境', d.context, conv));
    L.push(pair('個案說', d.client, conv));
    d.criteria.forEach((c, i) => L.push(pair(`標準 ${i + 1}`, c, conv)));
    const m = models[d.id];
    L.push(pair('示範回應', m.model_response, conv));
    L.push(pair('為什麼有效', m.why, conv));
    L.push(pair('常見失誤', m.avoid, conv));
    L.push('');
  }
  L.push('## 4. 轉換方式');
  L.push('');
  L.push('1. OpenCC `tw → cn`：台灣繁體字轉簡體字，只轉字形和異體字。');
  L.push('2. 用語對照表（下一節）優先，最長比對。');
  L.push('3. 沒有用 OpenCC 的詞彙轉換（`twp`）：它會把「核心」轉成「内核」、「互動」轉成「交互」、「整合」轉成「集成」、「建立關係」轉成「创建关系」。');
  L.push('4. 同樣輸入一定得到同樣輸出（有測試）。id、技能代碼、`fit` 等結構欄位不受影響（有測試，三種語言逐項比對）。');
  L.push('');
  L.push(`## 5. 用語對照表（共 ${terms.length} 條）`);
  L.push('');
  L.push('「次數」是這個詞在整個繁中課程內容和介面文字裡出現的次數（0 表示目前還沒用到，是預防性的）。');
  L.push('');
  L.push('| 繁體 | 簡體 | 次數 | 理由 | 狀態 |');
  L.push('|---|---|---|---|---|');
  for (const t of terms) L.push(`| ${t.from} | ${t.to} | ${count(courseText, t.from)} | ${t.reason} | ${t.status} |`);
  L.push('');
  L.push('### 請擁有人決定的事');
  L.push('');
  L.push('- 「個案」保留為「个案」，不改成「来访者」。如果面向大陸學生要改，改 `content/zh-Hans-terms.yaml` 一條，其他自動跟著變。');
  L.push('- 「同理／同理心」→「共情」：大陸心理諮詢界慣用「共情」。技能名「同理調頻」「同理探索」會變成「共情调频」「共情探索」。');
  L.push('- 「治療」在 DBT、EFT 階段名改成「疗法」（辩证行为疗法、情绪聚焦疗法）；一般文字裡的「治療」維持「治疗」。');
  L.push('- 介面用語（訊息、登入、儲存…）風險低，大致看一眼即可。');
  L.push('');
  return L.join('\n');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const out = join(ROOT, 'docs', 'reviews', '2026-12-10-zh-hans-sample.md');
  writeFileSync(out, buildSample());
  console.log(`wrote ${out}`);
}
