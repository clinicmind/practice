import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const REPORTS_PORT = 4174;
const REAL_PORT = 4175; // real content, normal build: no EFT stage
const EFT_PORT = 4176; // real content with EFT module 1 registered as reviewed (test-only)
const AI_PORT = 4177; // fixture content, AI feedback switched on, stand-in backend
const EXTRAS_PORT = 4178; // fixture content, optional student extras switched on explicitly (VITE_PRACTICE_EXTRAS=true)
const GUEST_PORT = 4180; // fixture content, cloud mode (a Supabase address that is never reached): self-study and offline use
const HANS_PORT = 4181; // real content with a test-only zh-Hans review row: the Simplified Chinese option shows
const FEEDBACK_PORT = 4182; // fixture content, supervisor scoring and student feedback switched on, stand-in backend
const PERSON_PORT = 4183; // real content, ethics registered (test-only), prologue, deliberate practice, studio and growth switched on
const EXTRAS_OFF_PORT = 4179; // fixture content, optional student extras, prologue, deliberate practice and studio switched off (all =false)

// The app is built against the fixture content, never against the real course content.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
    // The offline spec turns the service worker on for itself; every other spec runs as before, without one.
    serviceWorkers: 'block',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      // The normal build: what the live site looks like. Reports are off; the student extras are on (their default).
      // The second build (reports on, stand-in backend) reuses the content this one generated.
      command: `rm -rf dist-reports dist-ai dist-real dist-eft dist-extras dist-extras-off dist-guest dist-hans dist-feedback dist-person && CONTENT_DIR=tests/fixtures/content/ok-reviewed npm run build && VITE_REPORTS_ENABLED=true VITE_REPORTS_FAKE_API=true npx vite build --outDir dist-reports --emptyOutDir && VITE_AI_ENABLED=true VITE_AI_FAKE_API=true npx vite build --outDir dist-ai --emptyOutDir && VITE_FEEDBACK_ENABLED=true VITE_FEEDBACK_FAKE_API=true npx vite build --outDir dist-feedback --emptyOutDir && VITE_PRACTICE_EXTRAS=true npx vite build --outDir dist-extras --emptyOutDir && VITE_PRACTICE_EXTRAS=false VITE_PRACTICE_PROLOGUE=false VITE_PRACTICE_DELIBERATE=false VITE_PRACTICE_STUDIO=false VITE_PRACTICE_GROWTH=false npx vite build --outDir dist-extras-off --emptyOutDir && VITE_SUPABASE_URL=https://guest-test.invalid VITE_SUPABASE_ANON_KEY=test-anon-key npx vite build --outDir dist-guest --emptyOutDir && e2e/build-variants.sh && touch dist-reports/.ready && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // The reports-on build, served once the first command has finished building it.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-reports --host 127.0.0.1 --port ${REPORTS_PORT} --strictPort`,
      url: `http://127.0.0.1:${REPORTS_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // Real content, normal build: the live site as it is today. The EFT stage must not exist.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-real --host 127.0.0.1 --port ${REAL_PORT} --strictPort`,
      url: `http://127.0.0.1:${REAL_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // Real content with EFT module 1 registered as reviewed: the stage shows.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-eft --host 127.0.0.1 --port ${EFT_PORT} --strictPort`,
      url: `http://127.0.0.1:${EFT_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // The AI-feedback-on build (stand-in backend), served once the first command has finished building it.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-ai --host 127.0.0.1 --port ${AI_PORT} --strictPort`,
      url: `http://127.0.0.1:${AI_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // The student-extras-on build (fixture content), served once the first command has finished building it.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-extras --host 127.0.0.1 --port ${EXTRAS_PORT} --strictPort`,
      url: `http://127.0.0.1:${EXTRAS_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // Supervisor scoring and student feedback on (stand-in backend), served once the first command has finished building it.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-feedback --host 127.0.0.1 --port ${FEEDBACK_PORT} --strictPort`,
      url: `http://127.0.0.1:${FEEDBACK_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // Real content with a zh-Hans review row (test only): generated Simplified Chinese is switched on.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-hans --host 127.0.0.1 --port ${HANS_PORT} --strictPort`,
      url: `http://127.0.0.1:${HANS_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // The student-extras-off build (VITE_PRACTICE_EXTRAS=false): the switch that turns them off again.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-extras-off --host 127.0.0.1 --port ${EXTRAS_OFF_PORT} --strictPort`,
      url: `http://127.0.0.1:${EXTRAS_OFF_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      // Cloud mode with nobody signed in (the Supabase address does not exist): the self-study and offline specs.
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-guest --host 127.0.0.1 --port ${GUEST_PORT} --strictPort`,
      url: `http://127.0.0.1:${GUEST_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      command: `until [ -f dist-reports/.ready ]; do sleep 1; done; npx vite preview --outDir dist-person --host 127.0.0.1 --port ${PERSON_PORT} --strictPort`,
      url: `http://127.0.0.1:${PERSON_PORT}/`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
