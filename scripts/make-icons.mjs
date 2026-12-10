// One-off generator for the app icons (public/icons/*). Run: node scripts/make-icons.mjs
// Design: nothing new. The brand colour (--pine #1f5a52) as a solid field, and the first letter of the brand name
// "ClinicMind Practice" in the brand serif (Newsreader), in white. The letter stays inside the central 60%,
// so the same file works as a "maskable" icon.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const font = readFileSync(require.resolve('@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2')).toString('base64');
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:200 800}</style>
<rect width="512" height="512" fill="#1f5a52"/>
<text x="256" y="256" text-anchor="middle" dominant-baseline="central" font-family="N" font-weight="560" font-size="300" fill="#ffffff">C</text>
</svg>`;

const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0">${svg(size)}</body>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/icons/icon-${size}.png`, omitBackground: false });
  await page.close();
}
await browser.close();
writeFileSync('public/icons/icon.svg', svg(512).replace(/<style>.*<\/style>\n/s, '').replace('font-family="N"', 'font-family="Newsreader, Georgia, serif"'));
