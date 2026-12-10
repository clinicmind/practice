import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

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
  plugins: [woff2Only(), react()],
  test: {
    globalSetup: ['./scripts/vitest-global-setup.ts'],
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', 'supabase/tests/**/*.test.ts', 'supabase/functions/**/*.test.ts'],
  },
});
