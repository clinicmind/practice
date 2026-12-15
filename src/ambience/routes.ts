import type { AuthStatus } from '../auth/AuthContext';

/**
 * Where sound belongs: the practice pages of a student or a self-study learner.
 * Not the supervisor pages, not sign-in or joining a class, not the public entry page (a visitor who is not signed in),
 * not reports, not the supervision prep sheet.
 */
export function soundBelongsOn(pathname: string, status: AuthStatus): boolean {
  if (status !== 'student' && status !== 'guest' && status !== 'local') return false;
  return pathname === '/' || pathname.startsWith('/s/') || pathname.startsWith('/m/') || pathname === '/progress' || pathname === '/review'
    || pathname === '/prologue' || pathname === '/practice' || pathname === '/practice/log';
}

/** The stage of a practice page: /s/eft/m/... gives 'eft'. The home page and old /m/ links mean foundations. */
export function stageFromPath(pathname: string): string | undefined {
  if (pathname === '/prologue') return 'prologue'; // not a course stage: it has its own music (scenes.ts sceneFor)
  const m = /^\/s\/([^/]+)/.exec(pathname);
  return m ? decodeURIComponent(m[1]!) : 'foundations';
}
