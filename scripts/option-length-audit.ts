/**
 * Offline audit of option length in walkthrough choice points. No network, no keys.
 *
 *   npx tsx scripts/option-length-audit.ts            # print markdown report to stdout
 *   npx tsx scripts/option-length-audit.ts --write    # write docs/reviews/2026-12-13-option-length-audit.md
 *
 * Question: can a learner guess the "strong" option because it is the longest?
 * Length unit: English = words; Chinese = characters (punctuation and spaces not counted;
 * a Latin word or a number inside Chinese counts as one unit).
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
import { parse } from 'yaml';

export type Locale = 'en' | 'zh-Hant';
export type Fit = 'strong' | 'workable' | 'weak';

export interface OptionLen {
  id: string;
  fit: Fit;
  len: number;
}
export interface DecisionPoint {
  stage: string;
  module: string;
  id: string;
  options: OptionLen[];
}
export interface PointResult {
  point: DecisionPoint;
  strongLen: number;
  othersMean: number;
  ratio: number;
  strongIsLongest: boolean;
  tiedForLongest: boolean;
  baseline: number;
}

/** Thresholds. See the report for why these numbers. */
export const SEVERE_RATIO = 1.4;
/**
 * The repair threshold. At 1.4 about 88% of all decision points qualify (see the report), which is a
 * rewrite of the course, not a targeted fix. At 3.0 the strong option is at least three times as long
 * as the average of the others, which makes length a near-certain giveaway.
 */
export const FIX_RATIO = 3.0;

const HAN = /\p{Script=Han}/u;

export function measureLength(text: string, locale: Locale): number {
  if (locale === 'en') {
    return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  }
  let n = 0;
  let inWord = false;
  for (const ch of text) {
    if (HAN.test(ch)) {
      n++;
      inWord = false;
    } else if (/[\p{L}\p{N}]/u.test(ch)) {
      if (!inWord) n++;
      inWord = true;
    } else {
      inWord = false;
    }
  }
  return n;
}

export function analyzePoint(point: DecisionPoint): PointResult {
  const strong = point.options.find((o) => o.fit === 'strong')!;
  const others = point.options.filter((o) => o !== strong);
  const othersMean = others.reduce((s, o) => s + o.len, 0) / others.length;
  const maxOther = Math.max(...others.map((o) => o.len));
  return {
    point,
    strongLen: strong.len,
    othersMean,
    ratio: othersMean === 0 ? Infinity : strong.len / othersMean,
    strongIsLongest: strong.len > maxOther,
    tiedForLongest: strong.len === maxOther,
    baseline: 1 / point.options.length,
  };
}

export function isSevere(r: PointResult, threshold = SEVERE_RATIO): boolean {
  return r.strongIsLongest && r.ratio >= threshold - 1e-9;
}

/** A point needs repair if, in either language, strong is the longest and at least FIX_RATIO times the others. */
export function needsFix(rows: (PointResult | undefined)[]): boolean {
  return rows.some((r) => !!r && isSevere(r, FIX_RATIO));
}

export interface Summary {
  points: number;
  longestShare: number;
  tiedShare: number;
  baseline: number;
  meanRatio: number;
  medianRatio: number;
  severe: number;
  /** strong is longest and ratio >= FIX_RATIO */
  fix: number;
  /** counts of ratio buckets: <0.8, 0.8-1.0, 1.0-1.2, 1.2-1.4, >=1.4 */
  buckets: number[];
}

export function summarize(rows: PointResult[]): Summary {
  const n = rows.length;
  if (n === 0) {
    return { points: 0, longestShare: 0, tiedShare: 0, baseline: 0, meanRatio: 0, medianRatio: 0, severe: 0, fix: 0, buckets: [0, 0, 0, 0, 0] };
  }
  const ratios = rows.map((r) => r.ratio).sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const buckets = [0, 0, 0, 0, 0];
  for (const r of rows) {
    const x = r.ratio;
    buckets[x < 0.8 ? 0 : x < 1.0 ? 1 : x < 1.2 ? 2 : x < 1.4 ? 3 : 4]++;
  }
  return {
    points: n,
    longestShare: rows.filter((r) => r.strongIsLongest).length / n,
    tiedShare: rows.filter((r) => r.tiedForLongest).length / n,
    baseline: rows.reduce((s, r) => s + r.baseline, 0) / n,
    meanRatio: ratios.reduce((s, x) => s + x, 0) / n,
    medianRatio: n % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2,
    severe: rows.filter((r) => isSevere(r)).length,
    fix: rows.filter((r) => isSevere(r, FIX_RATIO)).length,
    buckets,
  };
}

export function loadDecisionPoints(contentRoot: string, locale: Locale): DecisionPoint[] {
  const out: DecisionPoint[] = [];
  const stagesDir = join(contentRoot, locale, 'stages');
  if (!existsSync(stagesDir)) return out;
  for (const stage of readdirSync(stagesDir).sort()) {
    const sdir = join(stagesDir, stage);
    for (const mod of readdirSync(sdir).sort()) {
      const file = join(sdir, mod, 'walkthrough.yaml');
      if (!existsSync(file)) continue;
      const doc = parse(readFileSync(file, 'utf8')) as { sessions: { turns: any[] }[] };
      for (const s of doc.sessions) {
        for (const t of s.turns) {
          if (t.type !== 'choice') continue;
          out.push({
            stage,
            module: mod,
            id: t.id,
            options: t.options.map((o: any) => ({ id: o.id, fit: o.fit, len: measureLength(String(o.text), locale) })),
          });
        }
      }
    }
  }
  return out;
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const f2 = (x: number) => x.toFixed(2);

export function buildReport(contentRoot: string, title = '選項長度審計', label = ''): { md: string; data: Record<Locale, PointResult[]> } {
  const data = {} as Record<Locale, PointResult[]>;
  for (const l of ['en', 'zh-Hant'] as Locale[]) data[l] = loadDecisionPoints(contentRoot, l).map(analyzePoint);
  const lines: string[] = [];
  lines.push(`## ${title}${label ? `（${label}）` : ''}`, '');
  lines.push('### 整體', '');
  lines.push('| 語言 | 決策點 | 貼切選項最長 | 並列最長 | 隨機基線 | 比值平均 | 比值中位數 | 嚴重（最長且 ≥1.4） | 待修（最長且 ≥3.0） | 比值分佈 <0.8／0.8–1／1–1.2／1.2–1.4／≥1.4 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const l of ['en', 'zh-Hant'] as Locale[]) {
    const s = summarize(data[l]);
    lines.push(`| ${l === 'en' ? '英文（字數）' : '繁中（字數）'} | ${s.points} | ${pct(s.longestShare)} | ${pct(s.tiedShare)} | ${pct(s.baseline)} | ${f2(s.meanRatio)} | ${f2(s.medianRatio)} | ${s.severe} | ${s.fix} | ${s.buckets.join('／')} |`);
  }
  lines.push('', '### 每個模組', '');
  lines.push('| 階段 | 模組 | 決策點 | 英文：最長 | 英文：比值平均 | 英文：嚴重／待修 | 繁中：最長 | 繁中：比值平均 | 繁中：嚴重／待修 |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  const mods = [...new Set(data.en.map((r) => `${r.point.stage}/${r.point.module}`))];
  for (const m of mods) {
    const e = data.en.filter((r) => `${r.point.stage}/${r.point.module}` === m);
    const z = data['zh-Hant'].filter((r) => `${r.point.stage}/${r.point.module}` === m);
    const se = summarize(e);
    const sz = summarize(z);
    const [st, mo] = m.split('/');
    lines.push(`| ${st} | ${mo} | ${se.points} | ${pct(se.longestShare)} | ${f2(se.meanRatio)} | ${se.severe}／${se.fix} | ${pct(sz.longestShare)} | ${f2(sz.meanRatio)} | ${sz.severe}／${sz.fix} |`);
  }
  return { md: lines.join('\n'), data };
}

export function topBiased(data: Record<Locale, PointResult[]>, n = 15): string {
  const byId = new Map<string, { en?: PointResult; zh?: PointResult }>();
  for (const r of data.en) byId.set(r.point.id, { en: r });
  for (const r of data['zh-Hant']) byId.set(r.point.id, { ...(byId.get(r.point.id) ?? {}), zh: r });
  const rows = [...byId.entries()]
    .map(([id, v]) => ({ id, ...v, worst: Math.max(v.en?.strongIsLongest ? v.en.ratio : 0, v.zh?.strongIsLongest ? v.zh.ratio : 0) }))
    .sort((a, b) => b.worst - a.worst)
    .slice(0, n);
  const L = ['| 決策點 | 英文 strong／其他平均（比值） | 繁中 strong／其他平均（比值） |', '|---|---|---|'];
  for (const r of rows) {
    const fmt = (x?: PointResult) => (x ? `${x.strongLen}／${x.othersMean.toFixed(1)}（${f2(x.ratio)}）${x.strongIsLongest ? '' : ' 非最長'}` : '—');
    L.push(`| \`${r.id}\` | ${fmt(r.en)} | ${fmt(r.zh)} |`);
  }
  return L.join('\n');
}

function main() {
  const root = resolve(HERE, '..', 'content');
  const { md, data } = buildReport(root);
  const out = `${md}\n\n### 偏誤最大的 15 個決策點\n\n${topBiased(data)}\n`;
  if (process.argv.includes('--write')) {
    const file = resolve(HERE, '..', 'docs/reviews/2026-12-13-option-length-audit.md');
    writeFileSync(file, out);
    console.log('wrote', file);
  } else console.log(out);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
