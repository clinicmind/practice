import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { buildContent } from './build-content';
import { DEFAULT_SITE_URL, PRIVATE_PATHS, buildSeo, describeText, withHead } from './seo';

const FX = join(__dirname, '..', 'tests', 'fixtures', 'content', 'ok-reviewed');
const SITE = 'https://example.test';
const SHELL = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');

let dist = '';
beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'seo-'));
  await buildContent({ contentDir: FX, outDir: join(dist, 'content'), locale: 'en' });
  writeFileSync(join(dist, 'index.html'), SHELL.replaceAll('%SITE_URL%', SITE));
  buildSeo({ distDir: dist, siteUrl: SITE });
});

const read = (p: string) => readFileSync(join(dist, p), 'utf8');

describe('describeText', () => {
  test('collapses whitespace and keeps short text as is', () => {
    expect(describeText('One  line\n of text.')).toBe('One line of text.');
  });
  test('cuts long text at a word and adds an ellipsis, within 160 characters', () => {
    const long = 'word '.repeat(80);
    const out = describeText(long);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith('…')).toBe(true);
    expect(out).not.toMatch(/wor…$/);
  });
});

describe('withHead', () => {
  test('replaces title, description and the social tags, and escapes quotes', () => {
    const out = withHead(SHELL, { title: 'A "quoted" <title>', description: 'Desc & more', url: `${SITE}/x` });
    expect(out).toContain('<title>A &quot;quoted&quot; &lt;title&gt;</title>');
    expect(out).toMatch(/<meta name="description" content="Desc &amp; more"/);
    expect(out).toMatch(/<meta property="og:title" content="A &quot;quoted&quot; &lt;title&gt;"/);
    expect(out).toMatch(/<meta property="og:description" content="Desc &amp; more"/);
    expect(out).toMatch(/<meta name="twitter:description" content="Desc &amp; more"/);
    expect(out).toMatch(/<meta property="og:url" content="https:\/\/example.test\/x"/);
    expect(out).toContain(`<link rel="canonical" href="${SITE}/x"`);
    expect(out.match(/<title>/g)).toHaveLength(1);
  });
});

describe('robots.txt', () => {
  test('allows crawling, names the sitemap, and does not hide the pages that carry noindex', () => {
    const r = read('robots.txt');
    expect(r).toMatch(/^User-agent: \*$/m);
    expect(r).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    // A blocked page can never show its noindex tag, so nothing is blocked.
    expect(r).not.toMatch(/^Disallow:\s*\S/m);
  });
});

describe('sitemap.xml', () => {
  const urls = () => [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  test('lists exactly the home page, the stage pages and the reviewed module pages', () => {
    expect(urls().sort()).toEqual([
      `${SITE}/`,
      `${SITE}/s/foundations`,
      `${SITE}/s/foundations/m/alliance`,
      `${SITE}/s/foundations/m/intake`,
    ].sort());
  });
  test('never lists a private page', () => {
    for (const u of urls()) {
      for (const p of PRIVATE_PATHS) expect(u).not.toContain(p);
      expect(u).not.toMatch(/walkthrough|drills|reflect/);
    }
  });
  test('is valid-looking XML with the sitemap namespace', () => {
    const x = read('sitemap.xml');
    expect(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(x).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  });
});

describe('a page for each public address', () => {
  test('a module page has the module title and intro, and its own address', () => {
    const h = read('s/foundations/m/intake.html');
    expect(h).toContain('<title>Intake (fixture) · ClinicMind Practice</title>');
    expect(h).toMatch(/<meta name="description" content="Intro for Intake \(fixture\)\."/);
    expect(h).toContain(`<link rel="canonical" href="${SITE}/s/foundations/m/intake"`);
    expect(h).toContain('<div id="root"></div>'); // still the app: the page boots as before
    expect(h).toContain('src="/src/main.tsx"');
  });
  test('a stage page has the stage title and a description', () => {
    const h = read('s/foundations.html');
    expect(h).toContain('<title>Foundations (fixture) · ClinicMind Practice</title>');
    expect(h).toMatch(/<meta name="description" content="[^"]{20,}"/);
  });
  test('an unreviewed module gets no page and no sitemap entry', () => {
    expect(existsSync(join(dist, 's/foundations/m/nothing.html'))).toBe(false);
  });
});

test('the default site address is the live site', () => {
  expect(DEFAULT_SITE_URL).toBe('https://practice.clinicmind-inquire.workers.dev');
});

test('buildSeo does nothing harmful when there is no content (a build without content)', () => {
  const empty = mkdtempSync(join(tmpdir(), 'seo-empty-'));
  mkdirSync(empty, { recursive: true });
  writeFileSync(join(empty, 'index.html'), SHELL);
  expect(() => buildSeo({ distDir: empty, siteUrl: SITE })).not.toThrow();
  expect([...readFileSync(join(empty, 'sitemap.xml'), 'utf8').matchAll(/<loc>/g)]).toHaveLength(1); // the home page
});

describe('link preview image', () => {
  const root = join(__dirname, '..');
  const tag = (prop: string) => SHELL.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`))?.[1];

  test('index.html has the Open Graph and Twitter card tags', () => {
    for (const p of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
      expect(tag(p), p).toBeTruthy();
    }
    expect(tag('twitter:card')).toBe('summary_large_image');
    expect(tag('og:image:width')).toBe('1200');
    expect(tag('og:image:height')).toBe('630');
    expect(SHELL).toMatch(/<html lang="en">/);
  });

  test('the image address is absolute (a preview needs one) and points at a file in public/', () => {
    const img = tag('og:image')!;
    expect(img).toMatch(/^%SITE_URL%\/[\w.-]+\.png$/);
    expect(tag('twitter:image')).toBe(img);
    expect(existsSync(join(root, 'public', img.replace('%SITE_URL%/', '')))).toBe(true);
  });

  test('the image is a 1200 × 630 PNG under 600 kB', () => {
    const b = readFileSync(join(root, 'public', 'og-image.png'));
    expect(b.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(b.readUInt32BE(16)).toBe(1200);
    expect(b.readUInt32BE(20)).toBe(630);
    expect(b.length).toBeLessThan(600 * 1024);
  });
});
