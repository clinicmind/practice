import { createContext, useCallback, useContext } from 'react';
import type { EventsRecorder, PracticeEvent } from './api';

/** A recorder for signed-in students; null for guests, local practice and supervisors (nothing is recorded). */
export const EventsContext = createContext<EventsRecorder | null>(null);
export const useEventsRecorder = (): EventsRecorder | null => useContext(EventsContext);

/** Record an event if there is a recorder; otherwise do nothing. Never throws. */
export function useRecordEvent(): (e: PracticeEvent) => void {
  const rec = useContext(EventsContext);
  return useCallback((e: PracticeEvent) => {
    if (!rec) return;
    try { void Promise.resolve(rec.record(e)).catch(() => {}); } catch { /* never in the way */ }
  }, [rec]);
}
