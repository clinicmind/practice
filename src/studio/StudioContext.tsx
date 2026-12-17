import { createContext, useContext, type ReactNode } from 'react';

/**
 * The case formulation and treatment planning studio. On unless the build sets VITE_PRACTICE_STUDIO=false
 * (owner opened it to students 2026-12-17). With no provider, or enabled=false: no route, no link, nothing read or stored.
 */
interface StudioValue { enabled: boolean; storage: Storage }
const StudioContext = createContext<StudioValue>({ enabled: false, storage: globalThis.localStorage });

export function StudioProvider({ enabled = false, storage = globalThis.localStorage, children }: { enabled?: boolean; storage?: Storage; children: ReactNode }) {
  return <StudioContext.Provider value={{ enabled, storage }}>{children}</StudioContext.Provider>;
}

export const useStudio = (): StudioValue => useContext(StudioContext);

/** The build-time switch. Off unless the build sets the exact string "true". */
export const studioFlag = (env: Record<string, unknown>): boolean => env.VITE_PRACTICE_STUDIO !== 'false';
