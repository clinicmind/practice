/**
 * Search and sharing files, written into the build output after `vite build`:
 *   - robots.txt and sitemap.xml (public pages only: home, stage pages, reviewed module pages)
 *   - one HTML file per stage and per reviewed module (s/<stage>.html, s/<stage>/m/<slug>.html): the app's own index.html with that page's title, description and
 *     address in the head. The page still starts the app. A crawler or a link preview reads the head without running it.
 * Nothing here adds a script, a tracker or a cookie.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { en } from '../src/i18n/en';
import { describeText } from '../src/seo/describe';

/** The live site. Override with SITE_URL when the site moves to its own domain. */
export const DEFAULT_SITE_URL = 'https://practice.clinicmind-inquire.workers.dev';

/**
 * Pages that belong to one signed-in person or are plumbing. They carry `noindex` (in the page by the app, and in the
 * response header by public/_headers). Keep this list, public/_headers and src/seo/publicPaths.ts in step.
 */
export const PRIVATE_PATHS = ['/login', '/join', '/auth', '/supervisor', '/reports', '/progress', '/review', '/supervision-prep'];

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export { describeText };

function setTag(html: string, pattern: RegExp, tag: string): string {
  return pattern.test(html) ? html.replace(pattern, () => tag) : html.replace('</head>', () => `    ${tag}\n  </head>`);
}
const metaByName = (name: string) => new RegExp(`<meta name="${name}" content="[^"]*"\\s*/?>`);
const metaByProp = (prop: string) => new RegExp(`<meta property="${prop}" content="[^"]*"\\s*/?>`);

/** The app's index.html with this page's title, description and address. */
export function withHead(html: string, p: { title: string; description: string; url: string }): string {
  const t = escapeAttr(p.title);
  const d = escapeAttr(p.description);
  const u = escapeAttr(p.url);
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeText(p.title).replace(/"/g, '&quot;')}</title>`);
  out = setTag(out, metaByName('description'), `<meta name="description" content="${d}" />`);
  out = setTag(out, metaByProp('og:title'), `<meta property="og:title" content="${t}" />`);
  out = setTag(out, metaByProp('og:description'), `<meta property="og:description" content="${d}" />`);
  out = setTag(out, metaByProp('og:url'), `<meta property="og:url" content="${u}" />`);
  out = setTag(out, metaByName('twitter:title'), `<meta name="twitter:title" content="${t}" />`);
  out = setTag(out, metaByName('twitter:description'), `<meta name="twitter:description" content="${d}" />`);
  out = setTag(out, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${u}" />`);
  return out;
}

type StageListItem = { stage: string; title: string };
type StageIndex = { stage: string; title: string; modules: { slug: string; title: string; reviewed: boolean }[] };

function readJson<T>(file: string): T | undefined {
  try { return JSON.parse(readFileSync(file, 'utf8')) as T; } catch { return undefined; }
}

export interface SeoOptions {
  /** The build output folder (it holds index.html and content/). */
  distDir: string;
  /** The site's address with no trailing slash. */
  siteUrl: string;
  /** The brand suffix on page titles. */
  brand?: string;
}

/** Writes robots.txt, sitemap.xml and the per-page HTML. Returns the public addresses (paths) it listed. */
export function buildSeo(opts: SeoOptions): string[] {
  const { distDir } = opts;
  const site = opts.siteUrl.replace(/\/+$/, '');
  const brand = opts.brand ?? en.appName;
  const shellFile = join(distDir, 'index.html');
  const shell = existsSync(shellFile) ? readFileSync(shellFile, 'utf8') : undefined;

  const paths: string[] = ['/'];
  const pages: { path: string; title: string; description: string }[] = [];
  const stages = readJson<StageListItem[]>(join(distDir, 'content', 'en', 'stages.json')) ?? [];
  for (const { stage } of stages) {
    const index = readJson<StageIndex>(join(distDir, 'content', 'en', stage, 'index.json'));
    if (!index) continue;
    const mods = index.modules.filter((m) => m.reviewed && existsSync(join(distDir, 'content', 'en', stage, m.slug, 'module.json')));
    const stagePath = `/s/${stage}`;
    pages.push({ path: stagePath, title: `${index.title} · ${brand}`, description: describeText(en.landing.stageMetaDescription(index.title, mods.length)) });
    for (const m of mods) {
      const bundle = readJson<{ meta?: { title?: string; intro?: string } }>(join(distDir, 'content', 'en', stage, m.slug, 'module.json'));
      const intro = bundle?.meta?.intro;
      pages.push({
        path: `${stagePath}/m/${m.slug}`,
        title: `${bundle?.meta?.title ?? m.title} · ${brand}`,
        description: describeText(intro ?? en.landing.metaDescription),
      });
    }
  }
  for (const p of pages) paths.push(p.path);

  if (shell) {
    // A file named for the address (s/foundations/m/intake.html), not a folder with an index.html: the static host
    // serves /s/foundations/m/intake from it directly, with no redirect to a trailing slash.
    for (const p of pages) {
      const file = join(distDir, ...p.path.split('/').filter(Boolean)) + '.html';
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, withHead(shell, { title: p.title, description: p.description, url: `${site}${p.path}` }));
    }
  }

  writeFileSync(join(distDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
  const urls = paths.map((p) => `  <url><loc>${escapeText(site + (p === '/' ? '/' : p))}</loc></url>`).join('\n');
  writeFileSync(
    join(distDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
  return paths;
}
