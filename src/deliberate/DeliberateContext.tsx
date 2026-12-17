import { createContext, useContext, type ReactNode } from 'react';

/**
 * Deliberate practice (docs/design/2026-12-15-person-centred.md): a small aim before a level, an effort check after it,
 * a practice log and a short guide. On unless the build sets VITE_PRACTICE_DELIBERATE=false (owner opened it to students 2026-12-17).
 * With no provider, or enabled=false, nothing renders and nothing is stored.
 */
interface DeliberateValue { enabled: boolean; storage: Storage }
const DeliberateContext = createContext<DeliberateValue>({ enabled: false, storage: globalThis.localStorage });

export function DeliberateProvider({ enabled = false, storage = globalThis.localStorage, children }: { enabled?: boolean; storage?: Storage; children: ReactNode }) {
  return <DeliberateContext.Provider value={{ enabled, storage }}>{children}</DeliberateContext.Provider>;
}

export const useDeliberate = (): DeliberateValue => useContext(DeliberateContext);

/** The build-time switch. Off unless the build sets the exact string "true". */
export const deliberateFlag = (env: Record<string, unknown>): boolean => env.VITE_PRACTICE_DELIBERATE !== 'false';
