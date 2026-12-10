import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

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

export default defineConfig({
  plugins: [
    woff2Only(),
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
        globIgnores: ['**/cjk-*.css', 'icons/icon.svg'],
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
