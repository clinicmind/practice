/**
 * What the service worker caches, as plain functions so they can be tested without a browser.
 * Everything is same-origin only: requests to Supabase (another origin) are never touched.
 */

/** The course files built by `npm run content`: stages.json, <stage>/index.json, module.json, models.json. */
export function isContentRequest(url: URL, origin: string): boolean {
  return url.origin === origin && url.pathname.startsWith('/content/') && url.pathname.endsWith('.json');
}

/**
 * Hashed build output that is not part of the app shell: fonts, and the Chinese font stylesheets
 * (`cjk-*.css`, ~460 kB, only needed by people who use Traditional Chinese). Cached the first time they are used.
 */
export function isLazyAsset(url: URL, origin: string): boolean {
  return url.origin === origin && /^\/assets\/.+\.(woff2|css)$/.test(url.pathname);
}

/**
 * The illustrations (public/img/*.webp). Not precached, so installing the app does not download every size of every
 * picture; each one is kept the first time this device shows it, and refreshed in the background after that.
 */
export function isIllustration(url: URL, origin: string): boolean {
  return url.origin === origin && /^\/img\/[a-z0-9-]+\.webp$/.test(url.pathname);
}

/** Only a real picture is kept (not the single-page-app fallback page a missing file can answer with). */
export function isCacheableImage(res: Pick<Response, 'ok' | 'status' | 'headers'>): boolean {
  return res.ok && res.status === 200 && /^image\//i.test(res.headers.get('content-type') ?? '');
}

/**
 * Only a real JSON answer is kept. On Cloudflare a missing file under /content/ answers 200 with index.html
 * (single-page-app fallback); caching that would make a missing module look "available offline".
 */
export function isCacheableJson(res: Pick<Response, 'ok' | 'status' | 'headers'>): boolean {
  return res.ok && res.status === 200 && /json/i.test(res.headers.get('content-type') ?? '');
}
