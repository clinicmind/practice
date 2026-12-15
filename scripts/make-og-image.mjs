// One-off generator for the link preview image (public/og-image.png, 1200 × 630).
// Run: node scripts/make-og-image.mjs <og-art.png>   (the approved illustration: plain pine on the left 55%, a room on the right;
// the PNG is not kept in the repo). The words stay in the left, plain-pine part.
// Design: nothing new. The same brand as the app icon: the brand colour (--pine #1f5a52) as a solid field, the name in
// the brand serif (Newsreader) in white, the tagline in the same serif (Noto Serif TC for the Chinese). No picture,
// no logo, no claim. The words are the page's own description (index.html).
import { chromium } from 'playwright';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const artPath = process.argv[2];
if (!artPath) { console.error('Usage: node scripts/make-og-image.mjs <og-art.png>'); process.exit(1); }
const art = readFileSync(artPath).toString('base64');
const require = createRequire(import.meta.url);
const newsreader = readFileSync(require.resolve('@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2')).toString('base64');
const sans = readFileSync(require.resolve('@fontsource/instrument-sans/files/instrument-sans-latin-500-normal.woff2')).toString('base64');
// Noto Serif TC comes in many unicode-range chunks; keep its stylesheet and point the files at their real place.
const tcCss = require.resolve('@fontsource/noto-serif-tc/500.css');
const tcDir = pathToFileURL(join(dirname(tcCss), 'files') + '/').href;
const tc = readFileSync(tcCss, 'utf8').replace(/url\(\.\/files\//g, `url(${tcDir}`);

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:N;src:url(data:font/woff2;base64,${newsreader}) format('woff2');font-weight:200 800}
@font-face{font-family:S;src:url(data:font/woff2;base64,${sans}) format('woff2');font-weight:500}
${tc}
html,body{margin:0}
.art{position:absolute;left:0;top:0;width:1200px;height:630px}
body{width:1200px;height:630px;background:#1f5a52;color:#fff;position:relative;overflow:hidden}
.wrap{position:absolute;left:72px;width:540px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.name{font-family:N;font-weight:560;font-size:84px;line-height:1.05;letter-spacing:-0.015em;margin:0 0 32px}
.en{font-family:N;font-weight:430;font-size:34px;line-height:1.25;margin:0 0 12px;color:#fff}
.zh{font-family:'Noto Serif TC',serif;font-weight:500;font-size:32px;line-height:1.35;margin:0;color:#e6efec}
.foot{position:absolute;left:72px;width:540px;bottom:48px;font-family:S;font-weight:500;font-size:20px;line-height:1.5;letter-spacing:0.02em;color:#e6efec}
</style></head><body>
<img class="art" src="data:image/png;base64,${art}">
<div class="wrap">
  <p class="name">ClinicMind<br>Practice</p>
  <p class="en">Deliberate practice for trainee therapists</p>
  <p class="zh">給受訓治療師的刻意練習</p>
</div>
<div class="foot">Walkthrough · Practice · Reflect<br>療程走讀 · 練習 · 反思</div>
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'og-'));
const file = join(dir, 'og.html');
writeFileSync(file, html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(file).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og-image.png', omitBackground: false });
await browser.close();
console.log('wrote public/og-image.png');
