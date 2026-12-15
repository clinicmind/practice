import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { StudentFeedbackApi } from './api';
import { isMissingTable } from '../progress/storeError';
import type { FeedbackRow } from './model';

const EnabledContext = createContext(false);

/** Off unless the build or the source turns it on (flag.ts). With no provider nothing about feedback renders or is requested. */
export function FeedbackProvider({ enabled = false, children }: { enabled?: boolean; children: ReactNode }) {
  return <EnabledContext.Provider value={enabled}>{children}</EnabledContext.Provider>;
}
export const useFeedbackEnabled = (): boolean => useContext(EnabledContext);

/** Set only for a signed-in student of a cohort, and only when feedback is on. Guests and local mode never get one. */
export const StudentFeedbackContext = createContext<StudentFeedbackApi | null>(null);
export const useStudentFeedbackApi = (): StudentFeedbackApi | null => useContext(StudentFeedbackContext);

export type Released = { status: 'loading' } | { status: 'ready'; rows: FeedbackRow[] } | { status: 'missing' } | { status: 'error' };

/** The student's released feedback, read once. `null` api (feedback off, guest, local mode): nothing is requested. */
export function useReleasedFeedback(api: StudentFeedbackApi | null, reload = 0): Released {
  const [state, setState] = useState<Released>({ status: 'loading' });
  useEffect(() => {
    if (!api) return;
    let live = true;
    api.listReleased().then(
      (rows) => live && setState({ status: 'ready', rows }),
      (e) => live && setState({ status: isMissingTable(e) ? 'missing' : 'error' }),
    );
    return () => { live = false; };
  }, [api, reload]);
  return state;
}
