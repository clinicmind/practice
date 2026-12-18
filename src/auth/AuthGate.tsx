import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AiProvider } from '../ai/AiContext';
import { useT } from '../i18n';
import { ReportsProvider } from '../reports/ReportsContext';
import { importLocal } from '../progress/importLocal';
import { STORAGE_KEY } from '../progress/localStore';
import { createSupabaseStore } from '../progress/supabaseStore';
import { createOpenStageReader, OpenStagesContext } from '../progress/stageAccess';
import { createGrantReader, GrantsContext } from '../progress/unlocks';
import { createSupervisorApi } from '../supervisor/api';
import { createStudentFeedbackApi } from '../feedback/api';
import { StudentFeedbackContext, useFeedbackEnabled } from '../feedback/FeedbackContext';
import { SupervisorApiContext } from '../supervisor/SupervisorContext';
import { createEventsApi } from '../events/api';
import { EventsContext } from '../events/EventsContext';
import type { ProgressStore } from '../progress/types';
import { NotFound } from '../routes/NotFound';
import { StoreProvider } from '../StoreContext';
import { useAuth, type Profile } from './AuthContext';
import { Landing } from '../landing/Landing';
import { isPublicPath } from '../seo/publicPaths';
import { readGuestFlag, writeGuestFlag } from './guest';
import { rememberReturnTo } from './returnTo';
import type { Backend } from './supabase';

function Loading() {
  const s = useT();
  const { profileError, reloadProfile } = useAuth();
  if (profileError) {
    return (
      <div>
        <p role="alert" className="error">{s.auth.profileLoadError}</p>
        <button type="button" className="btn" onClick={reloadProfile}>{s.common.retry}</button>
      </div>
    );
  }
  return <p>{s.common.loading}</p>;
}

/**
 * Signed in: progress lives in the cloud store. Anything saved in this browser
 * before sign-in is moved over first (once; safe to repeat), then cleared.
 */
function CloudShell({ backend, profile, local, storage }: {
  backend: Backend; profile: Profile; local: ProgressStore; storage: Storage;
}) {
  const s = useT();
  const remote = useMemo(() => createSupabaseStore(backend, profile.id), [backend, profile.id]);
  const readGrants = useMemo(() => createGrantReader(backend, profile.id), [backend, profile.id]);
  const readOpenStages = useMemo(
    () => createOpenStageReader(backend, { role: profile.role, cohortId: profile.cohortId }),
    [backend, profile.role, profile.cohortId],
  );
  const supervisorApi = useMemo(
    () => (profile.role === 'supervisor' ? createSupervisorApi(backend, profile.id) : null),
    [backend, profile.id, profile.role],
  );
  // Only a signed-in student, and only when feedback is switched on: otherwise nothing about it exists for this person.
  const feedbackOn = useFeedbackEnabled();
  const studentFeedback = useMemo(
    () => (feedbackOn && profile.role === 'student' ? createStudentFeedbackApi(backend) : null),
    [feedbackOn, backend, profile.role],
  );
  // Signed-in students only: when and how long, never what was written (see migration 0010).
  const events = useMemo(
    () => (profile.role === 'student' ? createEventsApi(backend) : null),
    [backend, profile.role],
  );
  const hasLocal = useMemo(() => {
    try { return storage.getItem(STORAGE_KEY) !== null; } catch { return false; }
  }, [storage]);
  // A self-study guest decides whether this device's answers join the account (the supervisor will see them).
  // Anyone else with saved answers (the pre-login versions of the app) is moved over automatically, as before.
  // A guest who already said "start fresh" keeps the answers on this device, and is not asked again.
  const declined = useMemo(() => readGuestFlag(storage) === 'declined', [storage]);
  const [ask, setAsk] = useState(() => hasLocal && readGuestFlag(storage) === 'on');
  const [phase, setPhase] = useState<'running' | 'done' | 'error'>(hasLocal && !ask && !declined ? 'running' : 'done');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Nothing to ask about: this person is signed in now, so the guest mark is finished with.
    if (!hasLocal && readGuestFlag(storage) === 'on') writeGuestFlag(storage, null);
  }, [hasLocal, storage]);

  useEffect(() => {
    if (!hasLocal || ask || declined || phase === 'done') return;
    let live = true;
    setPhase('running');
    importLocal(local, remote, storage)
      .then(() => { writeGuestFlag(storage, null); if (live) setPhase('done'); })
      .catch(() => live && setPhase('error'));
    return () => { live = false; };
  }, [hasLocal, ask, declined, local, remote, storage, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ask) {
    return (
      <section aria-labelledby="guest-import">
        <h1 id="guest-import">{s.guest.importHeading}</h1>
        <p>{s.guest.importIntro}</p>
        <p>{s.guest.importPrivacy}</p>
        <p>
          <button type="button" className="btn primary" onClick={() => { setPhase('running'); setAsk(false); }}>{s.guest.importYes}</button>{' '}
          <button type="button" className="btn" onClick={() => { writeGuestFlag(storage, 'declined'); setAsk(false); }}>{s.guest.importNo}</button>
        </p>
        <p className="muted">{s.guest.importNoHelp}</p>
      </section>
    );
  }
  if (phase === 'running') return <p role="status">{s.auth.importing}</p>;
  if (phase === 'error') {
    return (
      <div>
        <p role="alert" className="error">{s.auth.importError}</p>
        <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>{s.common.retry}</button>
      </div>
    );
  }
  return (
    <StoreProvider store={remote}>
      <GrantsContext.Provider value={readGrants}>
        <OpenStagesContext.Provider value={readOpenStages}>
          <SupervisorApiContext.Provider value={supervisorApi}>
            <StudentFeedbackContext.Provider value={studentFeedback}>
              <EventsContext.Provider value={events}>
                <Outlet />
              </EventsContext.Provider>
            </StudentFeedbackContext.Provider>
          </SupervisorApiContext.Provider>
        </OpenStagesContext.Provider>
      </GrantsContext.Provider>
    </StoreProvider>
  );
}

/**
 * Wraps every route that needs a signed-in user, or local mode (no Supabase),
 * where `store` is the browser store exactly as in phase 1.
 */
export function RequireAuth({ store, backend, storage }: { store: ProgressStore; backend: Backend | null; storage: Storage }) {
  const { status, profile } = useAuth();
  const loc = useLocation();
  const here = loc.pathname + loc.search;
  useEffect(() => { if (status === 'signedOut') rememberReturnTo(here); }, [status, here]);

  switch (status) {
    case 'loading': return <Loading />;
    // The home page and public stage and module addresses say what this is, with the way in. Any other address needs
    // a sign-in (or self-study) first, as before.
    case 'signedOut': return isPublicPath(loc.pathname) ? <Landing /> : <Navigate to="/login" replace state={{ from: here }} />;
    case 'needsCohort': return <Navigate to="/join" replace />;
    case 'local': return <StoreProvider store={store}><Outlet /></StoreProvider>;
    // Self-study: the browser store, every stage open, and nothing that needs the backend.
    case 'guest':
      return (
        <ReportsProvider enabled={false}>
          <AiProvider enabled={false}>
            <StoreProvider store={store}><Outlet /></StoreProvider>
          </AiProvider>
        </ReportsProvider>
      );
    default:
      if (!backend || !profile) return <Loading />;
      return <CloudShell key={profile.id} backend={backend} profile={profile} local={store} storage={storage} />;
  }
}

/** Supervisor-only pages. Anyone else gets the ordinary not-found page. */
export function RequireSupervisor({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return status === 'supervisor' ? <>{children}</> : <NotFound />;
}
