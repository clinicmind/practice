import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AiProvider, type AiFeedbackClient } from './ai/AiContext';
import { AmbienceProvider } from './ambience/AmbienceContext';
import type { AmbienceController } from './ambience/controller';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { RequireAuth, RequireSupervisor } from './auth/AuthGate';
import type { Backend } from './auth/supabase';
import { Layout } from './components/Layout';
import { ExtrasProvider, useExtrasEnabled } from './extras/ExtrasContext';
import { LazyPrepPage, LazyProgressPage, LazyReviewPage } from './extras/lazy';
import { FocusModeProvider } from './immersive/FocusMode';
import { ViewTransitions } from './immersive/ViewTransitions';
import { LocaleProvider } from './i18n';
import type { ProgressStore } from './progress/types';
import { AuthCallback } from './routes/AuthCallback';
import { DrillsPage } from './routes/DrillsPage';
import { HomePage } from './routes/HomePage';
import { JoinPage } from './routes/JoinPage';
import { LoginPage } from './routes/LoginPage';
import { LevelGate, ModuleGate } from './routes/ModuleGate';
import { ModulePage } from './routes/ModulePage';
import { NotFound } from './routes/NotFound';
import { ReportsProvider, useReportsEnabled, type ReportsApi } from './reports/ReportsContext';
import { FeedbackProvider, useFeedbackEnabled } from './feedback/FeedbackContext';
import { PrologueProvider, usePrologue } from './prologue/PrologueContext';
import { ProloguePage } from './prologue/ProloguePage';
import { DeliberateProvider, useDeliberate } from './deliberate/DeliberateContext';
import { GuidePage } from './deliberate/GuidePage';
import { WarmupPage } from './deliberate/WarmupPage';
import { WorksheetsPage } from './deliberate/WorksheetsPage';
import { InnerGamePage } from './deliberate/InnerGamePage';
import { SupervisionPage } from './deliberate/SupervisionPage';
import { LogPage } from './deliberate/LogPage';
import { StudioProvider, useStudio } from './studio/StudioContext';
import { GrowthProvider, useGrowth } from './growth/GrowthContext';
import { ReflectPage } from './routes/ReflectPage';
import { StagePage } from './routes/StagePage';
import { WalkthroughPage } from './routes/WalkthroughPage';
import { RouteRobots } from './seo/PageMeta';
import { DEFAULT_STAGE } from './stages';

// The supervisor and report screens are not part of a student's first visit: they load when opened.
const FeedbackPage = lazy(() => import('./feedback/FeedbackPage').then((m) => ({ default: m.FeedbackPage })));
const NewReportPage = lazy(() => import('./routes/reports/NewReportPage').then((m) => ({ default: m.NewReportPage })));
const ReportPage = lazy(() => import('./routes/reports/ReportPage').then((m) => ({ default: m.ReportPage })));
const ReportsPage = lazy(() => import('./routes/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const CohortPage = lazy(() => import('./routes/supervisor/CohortPage').then((m) => ({ default: m.CohortPage })));
const ReportReviewPage = lazy(() => import('./routes/supervisor/ReportReviewPage').then((m) => ({ default: m.ReportReviewPage })));
const ReportsListPage = lazy(() => import('./routes/supervisor/ReportsListPage').then((m) => ({ default: m.ReportsListPage })));
// The case formulation studio loads when opened (its case texts load with it, in one language). In a build with
// VITE_PRACTICE_STUDIO=false this is a build-time `false`, so none of the studio's code or case texts is shipped.
const STUDIO_IN_BUILD: boolean = import.meta.env.VITE_PRACTICE_STUDIO !== 'false' || import.meta.env.MODE === 'test';
const StudioIndexPage = STUDIO_IN_BUILD ? lazy(() => import('./studio/StudioIndexPage').then((m) => ({ default: m.StudioIndexPage }))) : null;
const StudioCasePage = STUDIO_IN_BUILD ? lazy(() => import('./studio/StudioCasePage').then((m) => ({ default: m.StudioCasePage }))) : null;
// Growth (practice map, rhythm, points, check-ins, badges): the two pages load when opened. With VITE_PRACTICE_GROWTH
// not "true" this is a build-time `false`, so neither page is shipped.
const GROWTH_IN_BUILD: boolean = import.meta.env.VITE_PRACTICE_GROWTH !== 'false' || import.meta.env.MODE === 'test';
const GrowthPage = GROWTH_IN_BUILD ? lazy(() => import('./growth/GrowthPage').then((m) => ({ default: m.GrowthPage }))) : null;
const CheckInPage = GROWTH_IN_BUILD ? lazy(() => import('./growth/CheckInPage').then((m) => ({ default: m.CheckInPage }))) : null;
const StudentPage = lazy(() => import('./routes/supervisor/StudentPage').then((m) => ({ default: m.StudentPage })));

/** Old bookmarks: /m/:slug/... lived before stages existed, and all of it was foundations. */
function LegacyModuleRedirect() {
  const { slug = '', '*': rest = '' } = useParams();
  const { search, hash, state } = useLocation();
  const tail = rest ? `/${rest}` : '';
  return <Navigate to={`/s/${DEFAULT_STAGE}/m/${slug}${tail}${search}${hash}`} replace state={state} />;
}

/**
 * `store` is the local (browser) store. `backend` is the Supabase client, or
 * null/undefined for local mode, where the app behaves exactly as in phase 1.
 * `storage` is the Storage `store` writes to; it is cleared after a successful import.
 */
export function App({ store, wasReset, backend = null, storage = globalThis.localStorage, reportsEnabled = false, reportsApi, aiEnabled = false, aiClient, extrasEnabled = false, feedbackEnabled = false, prologueEnabled = false, deliberateEnabled = false, studioEnabled = false, growthEnabled = false, ambience }: {
  store: ProgressStore; wasReset?: boolean; backend?: Backend | null; storage?: Storage;
  /** Reports are hidden unless this is true: no link, and the report routes do not exist. */
  reportsEnabled?: boolean; reportsApi?: Partial<ReportsApi>;
  /** AI feedback is hidden unless this is true and a client is given: nothing renders and nothing is requested. */
  aiEnabled?: boolean; aiClient?: AiFeedbackClient;
  /** Optional student extras (revise once more, supervision prep sheet, mixed review). Hidden unless true: no UI, no routes, no code loaded. */
  extrasEnabled?: boolean;
  /** Supervisor scores and comments, and the student's Feedback page. Hidden unless true: no UI, no route, no request to the new tables. */
  feedbackEnabled?: boolean;
  /** The prologue "The weight of a life" before the foundations stage. Hidden unless true: no card, no route, nothing stored. */
  prologueEnabled?: boolean;
  /** Deliberate practice: an aim before a level, an effort check after it, the guide and the log. Hidden unless true. */
  deliberateEnabled?: boolean;
  /** The case formulation and treatment planning studio (/practice/studio). Hidden unless true: no link, no route, nothing stored. */
  studioEnabled?: boolean;
  /** Growth: practice map, weekly rhythm, growth points, check-ins, badges, completion moments. Hidden unless true: no link, no route, nothing read or stored. */
  growthEnabled?: boolean;
  /** The sound controller. Tests pass one with a stand-in engine; the app makes its own. */
  ambience?: AmbienceController;
}) {
  return (
    <ReportsProvider enabled={reportsEnabled} api={reportsApi}>
      <AiProvider enabled={aiEnabled} client={aiClient}>
        <ExtrasProvider enabled={extrasEnabled}>
          <FeedbackProvider enabled={feedbackEnabled}>
            <PrologueProvider enabled={prologueEnabled} storage={storage}>
              <DeliberateProvider enabled={deliberateEnabled} storage={storage}>
                <StudioProvider enabled={studioEnabled} storage={storage}>
                  <GrowthProvider enabled={growthEnabled} storage={storage}>
                    <AppRoutes store={store} wasReset={wasReset} backend={backend} storage={storage} ambience={ambience} />
                  </GrowthProvider>
                </StudioProvider>
              </DeliberateProvider>
            </PrologueProvider>
          </FeedbackProvider>
        </ExtrasProvider>
      </AiProvider>
    </ReportsProvider>
  );
}

function AppRoutes({ store, wasReset, backend, storage, ambience }: {
  store: ProgressStore; wasReset?: boolean; backend: Backend | null; storage: Storage; ambience?: AmbienceController;
}) {
  return (
    <LocaleProvider>
    <AuthProvider backend={backend} storage={storage}>
      <RouteRobots />
      <ViewTransitions />
      <AmbienceProvider controller={ambience}>
        <FocusModeProvider>
          <Layout wasReset={wasReset}>
            <Suspense fallback={<p role="status" className="muted">…</p>}>
              <RouteTable store={store} backend={backend} storage={storage} />
            </Suspense>
          </Layout>
        </FocusModeProvider>
      </AmbienceProvider>
    </AuthProvider>
    </LocaleProvider>
  );
}

function RouteTable({ store, backend, storage }: { store: ProgressStore; backend: Backend | null; storage: Storage }) {
  // A self-study guest has no account: the report routes do not exist for them (supervisor routes already refuse them).
  const reports = useReportsEnabled() && useAuth().status !== 'guest';
  const extras = useExtrasEnabled();
  // Students only: a supervisor, a self-study guest and local mode have no Feedback page (the route does not exist).
  const feedback = useFeedbackEnabled() && useAuth().status === 'student';
  const prologue = usePrologue().enabled;
  const deliberate = useDeliberate().enabled;
  const studio = useStudio().enabled;
  const growth = useGrowth().enabled;
  return (
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route element={<RequireAuth store={store} backend={backend} storage={storage} />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/s/:stage" element={<StagePage />} />
            {prologue && <Route path="/prologue" element={<ProloguePage />} />}
            {deliberate && <Route path="/practice" element={<GuidePage />} />}
            {deliberate && <Route path="/practice/log" element={<LogPage />} />}
            {deliberate && <Route path="/practice/warmup" element={<WarmupPage />} />}
            {deliberate && <Route path="/practice/worksheets" element={<WorksheetsPage />} />}
            {studio && StudioIndexPage && <Route path="/practice/studio" element={<StudioIndexPage />} />}
            {studio && StudioCasePage && <Route path="/practice/studio/:caseId" element={<StudioCasePage />} />}
            {growth && GrowthPage && <Route path="/practice/growth" element={<GrowthPage />} />}
            {growth && CheckInPage && <Route path="/practice/review" element={<CheckInPage />} />}
            {deliberate && <Route path="/practice/inner-game" element={<InnerGamePage />} />}
            {deliberate && <Route path="/practice/supervision" element={<SupervisionPage />} />}
            <Route path="/s/:stage/m/:slug" element={<ModuleGate><ModulePage /></ModuleGate>} />
            <Route path="/s/:stage/m/:slug/walkthrough/:sessionId" element={<ModuleGate><WalkthroughPage /></ModuleGate>} />
            <Route path="/s/:stage/m/:slug/drills/:level" element={<ModuleGate><LevelGate><DrillsPage /></LevelGate></ModuleGate>} />
            <Route path="/s/:stage/m/:slug/reflect" element={<ModuleGate><ReflectPage /></ModuleGate>} />
            <Route path="/m/:slug/*" element={<LegacyModuleRedirect />} />
            {extras && LazyPrepPage && <Route path="/supervision-prep" element={<Suspense fallback={null}><LazyPrepPage /></Suspense>} />}
            {extras && LazyReviewPage && <Route path="/review" element={<Suspense fallback={null}><LazyReviewPage /></Suspense>} />}
            {extras && LazyProgressPage && <Route path="/progress" element={<Suspense fallback={null}><LazyProgressPage /></Suspense>} />}
            {feedback && <Route path="/feedback" element={<Suspense fallback={null}><FeedbackPage /></Suspense>} />}
            {reports && <Route path="/reports" element={<ReportsPage />} />}
            {reports && <Route path="/reports/new" element={<NewReportPage />} />}
            {reports && <Route path="/reports/:id" element={<ReportPage />} />}
            <Route path="/supervisor" element={<RequireSupervisor><CohortPage /></RequireSupervisor>} />
            {reports && <Route path="/supervisor/reports" element={<RequireSupervisor><ReportsListPage /></RequireSupervisor>} />}
            {reports && <Route path="/supervisor/reports/:id" element={<RequireSupervisor><ReportReviewPage /></RequireSupervisor>} />}
            <Route path="/supervisor/students/:id" element={<RequireSupervisor><StudentPage /></RequireSupervisor>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
  );
}
