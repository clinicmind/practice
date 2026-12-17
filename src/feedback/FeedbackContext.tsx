import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { StudentFeedbackApi } from './api';
import { isMissingTable } from '../progress/storeError';
import type { DecisionFeedbackRow, FeedbackRow } from './model';

const EnabledContext = createContext(false);

/** Off unless the build or the source turns it on (flag.ts). With no provider nothing about feedback renders or is requested. */
export function FeedbackProvider({ enabled = false, children }: { enabled?: boolean; children: ReactNode }) {
  return <EnabledContext.Provider value={enabled}>{children}</EnabledContext.Provider>;
}
export const useFeedbackEnabled = (): boolean => useContext(EnabledContext);

/** Set only for a signed-in student of a cohort, and only when feedback is on. Guests and local mode never get one. */
export const StudentFeedbackContext = createContext<StudentFeedbackApi | null>(null);
export const useStudentFeedbackApi = (): StudentFeedbackApi | null => useContext(StudentFeedbackContext);

export type Released<T = FeedbackRow> = { status: 'loading' } | { status: 'ready'; rows: T[] } | { status: 'missing' } | { status: 'error' };

function useRead<T>(api: StudentFeedbackApi | null, read: (api: StudentFeedbackApi) => Promise<T[]>, reload: number): Released<T> {
  const [state, setState] = useState<Released<T>>({ status: 'loading' });
  useEffect(() => {
    if (!api) return;
    let live = true;
    read(api).then(
      (rows) => live && setState({ status: 'ready', rows }),
      (e) => live && setState({ status: isMissingTable(e) ? 'missing' : 'error' }),
    );
    return () => { live = false; };
    // `read` is always a module-level function below.
  }, [api, reload]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
const readAttempts = (api: StudentFeedbackApi) => api.listReleased();
const readDecisions = (api: StudentFeedbackApi) => api.listReleasedDecisions();

/** The student's released feedback on practice responses, read once. `null` api (feedback off, guest, local mode): nothing is requested. */
export const useReleasedFeedback = (api: StudentFeedbackApi | null, reload = 0): Released => useRead(api, readAttempts, reload);
/** The same for walkthrough answers. */
export const useReleasedDecisionFeedback = (api: StudentFeedbackApi | null, reload = 0): Released<DecisionFeedbackRow> => useRead(api, readDecisions, reload);
