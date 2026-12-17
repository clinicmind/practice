import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { getSupabase, type Backend } from './auth/supabase';
import { registerServiceWorker } from './pwa/register';
import { createLocalStore } from './progress/localStore';
import { aiFlag, type AiFeedbackClient } from './ai/AiContext';
import { extrasFlag } from './extras/ExtrasContext';
import { reportsFlag, type ReportsApi } from './reports/ReportsContext';
import { feedbackFlag } from './feedback/flag';
import { prologueFlag } from './prologue/PrologueContext';
import { deliberateFlag } from './deliberate/DeliberateContext';
import { studioFlag } from './studio/StudioContext';
import { growthFlag } from './growth/GrowthContext';
import '@fontsource-variable/newsreader/wght.css';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import './styles.css';

const store = createLocalStore();

// Reports are off unless the build sets VITE_REPORTS_ENABLED=true. The production build does not.
const reportsEnabled = reportsFlag(import.meta.env);
// AI feedback is off unless the build sets VITE_AI_ENABLED=true. The production build does not.
const aiEnabled = aiFlag(import.meta.env);
// The optional student extras are off unless the build sets VITE_PRACTICE_EXTRAS=true. The production build does not.
const extrasEnabled = extrasFlag(import.meta.env);
// Supervisor scores and comments are off unless src/feedback/flag.ts or the build (VITE_FEEDBACK_ENABLED=true) turns them on.
const feedbackEnabled = feedbackFlag(import.meta.env);
// The prologue before the foundations stage is on unless the build sets VITE_PRACTICE_PROLOGUE=false (owner, 2026-12-17).
const prologueEnabled = prologueFlag(import.meta.env);
// Deliberate practice (aim, effort check, guide, log) is on unless the build sets VITE_PRACTICE_DELIBERATE=false (owner, 2026-12-17).
const deliberateEnabled = deliberateFlag(import.meta.env);
// The case formulation and treatment planning studio is on unless the build sets VITE_PRACTICE_STUDIO=false (owner, 2026-12-17).
const studioEnabled = studioFlag(import.meta.env);
// Growth (practice map, rhythm, points, check-ins, badges) is on unless the build sets VITE_PRACTICE_GROWTH=false (owner, 2026-12-17).
const growthEnabled = growthFlag(import.meta.env);

async function start() {
  // End-to-end builds only: a stand-in backend, so the screens can be driven without Edge Functions.
  // The condition is replaced at build time, so the fake never reaches a normal build.
  let reportsApi: Partial<ReportsApi> | undefined;
  if (import.meta.env.VITE_REPORTS_FAKE_API === 'true') {
    reportsApi = (await import('./reports/fakeApi')).createFakeApi();
  } else if (import.meta.env.VITE_REPORTS_ENABLED === 'true') {
    // The real backend (the `reports` Edge Function). Like the line above, this condition is replaced at
    // build time, so none of it is in a normal build. See docs/SETUP-reports.md before turning it on.
    const sb = getSupabase();
    if (sb) {
      const { createCloudReportsApi } = await import('./reports/cloudApi');
      reportsApi = createCloudReportsApi({
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        getToken: async () => (await sb.auth.getSession()).data.session?.access_token ?? null,
        getUserId: async () => (await sb.auth.getSession()).data.session?.user.id ?? null,
      });
    }
  }
  let backend: Backend | null = getSupabase();
  if (import.meta.env.VITE_FEEDBACK_FAKE_API === 'true') {
    // End-to-end builds only, like the stand-ins below: removed from a normal build at build time.
    const user = sessionStorage.getItem('e2e-fake-user');
    if (user === 'fb-sup' || user === 'fb-student') backend = (await import('./feedback/fakeBackend')).createFeedbackFakeBackend(user);
  }
  let aiClient: AiFeedbackClient | undefined;
  if (import.meta.env.VITE_AI_FAKE_API === 'true') {
    // End-to-end builds only, like the reports stand-in above: removed from a normal build at build time.
    const { createFakeAiClient } = await import('./ai/fakeApi');
    // The page may ask for a seeded supervisor session, so the supervisor screens can be driven without Supabase.
    const fakeUser = sessionStorage.getItem('e2e-fake-user');
    if (fakeUser === 'sup') {
      backend = (await import('./ai/fakeBackend')).createSeededSupervisorBackend();
      aiClient = createFakeAiClient(async () => null);
    } else if (fakeUser === 'sup-triage') {
      backend = (await import('./supervisor/fakeTriageBackend')).createTriageSupervisorBackend();
      aiClient = createFakeAiClient(async () => null);
    } else if (fakeUser === 'sup-evidence') {
      backend = (await import('./supervisor/fakeTriageBackend')).createEvidenceSupervisorBackend();
      aiClient = createFakeAiClient(async () => null);
    }
    aiClient ??= createFakeAiClient(async (id) => (await store.listAttempts()).find((a) => a.id === id)?.response ?? null);
  } else if (import.meta.env.VITE_AI_ENABLED === 'true') {
    // The real client (the `ai-feedback` Edge Function). Only with a Supabase backend: local mode has no attempts on the server.
    const sb = getSupabase();
    if (sb) {
      const { createCloudAiClient } = await import('./ai/cloudApi');
      aiClient = createCloudAiClient({
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        getToken: async () => (await sb.auth.getSession()).data.session?.access_token ?? null,
      });
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <App store={store} wasReset={store.wasReset} backend={backend} reportsEnabled={reportsEnabled} reportsApi={reportsApi} aiEnabled={aiEnabled} aiClient={aiClient} extrasEnabled={extrasEnabled} feedbackEnabled={feedbackEnabled} prologueEnabled={prologueEnabled} deliberateEnabled={deliberateEnabled} studioEnabled={studioEnabled} growthEnabled={growthEnabled} />
      </BrowserRouter>
    </StrictMode>,
  );
}
void start();
registerServiceWorker();
