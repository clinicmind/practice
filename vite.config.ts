import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';
import { DEFAULT_SITE_URL, buildSeo } from './scripts/seo';

/**
 * Every browser a student will use reads WOFF2. The self-hosted font packages also list an older WOFF copy of each
 * file as a fallback, which doubles the font CSS and puts ~14 MB of never-used files in the build. Drop the fallback.
 */
function woff2Only(): Plugin {
  return {
    name: 'woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/node_modules\/@fontsource[^?]*\.css$/.test(id.split('?')[0]!)) return null;
      return { code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, ''), map: null };
    },
  };
}

/**
 * Search and sharing. Fills the site address into index.html (link previews need an absolute address for the image),
 * then, after the build, writes robots.txt, sitemap.xml and a titled page for every stage and module (scripts/seo.ts).
 * The address is SITE_URL (a build variable) or the live site.
 */
function seo(): Plugin[] {
  const site = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
  let outDir = 'dist';
  return [
    { name: 'practice-site-url', transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', site) } },
    {
      name: 'practice-seo-files',
      apply: 'build', // not in dev, where closing the server would also run closeBundle
      configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
      closeBundle: { order: 'post', handler() { buildSeo({ distDir: outDir, siteUrl: site }); } },
    },
  ];
}

export default defineConfig({
  plugins: [
    woff2Only(),
    seo(),
    react(),
    // Offline use. The service worker is sw/sw.ts. Registered by src/pwa/register.ts (production builds only).
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'sw',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false, // no inline script: the CSP allows only our own files
      manifest: {
        name: 'ClinicMind Practice',
        short_name: 'Practice',
        description: 'Deliberate practice for trainee clinical psychologists.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f3f5f2',
        theme_color: '#1f5a52',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // The app shell only. Fonts and the ~460 kB Chinese font stylesheets are cached when first used (sw/sw.ts),
        // so English-only visitors do not download them just to install.
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        globIgnores: ['**/cjk-*.css', 'icons/icon.svg', 's/**'], // s/** = the per-page copies of index.html (scripts/seo.ts): the shell is cached once
      },
    }),
  ],
  test: {
    globalSetup: ['./scripts/vitest-global-setup.ts'],
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'sw/**/*.test.ts', 'scripts/**/*.test.ts', 'supabase/tests/**/*.test.ts', 'supabase/functions/**/*.test.ts'],
  },
});
