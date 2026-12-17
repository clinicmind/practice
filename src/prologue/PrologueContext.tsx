import { createContext, useContext, type ReactNode } from 'react';

/**
 * The prologue "The weight of a life" (docs/design/2026-12-15-person-centred.md): five quiet screens before
 * the foundations stage. On unless the build sets VITE_PRACTICE_PROLOGUE=false (owner opened it to students 2026-12-17).
 * With no provider, or enabled=false, nothing renders and nothing is stored.
 */
interface PrologueValue { enabled: boolean; storage: Storage }
const PrologueContext = createContext<PrologueValue>({ enabled: false, storage: globalThis.localStorage });

export function PrologueProvider({ enabled = false, storage = globalThis.localStorage, children }: { enabled?: boolean; storage?: Storage; children: ReactNode }) {
  return <PrologueContext.Provider value={{ enabled, storage }}>{children}</PrologueContext.Provider>;
}

export const usePrologue = (): PrologueValue => useContext(PrologueContext);

/** The build-time switch. Off unless the build sets the exact string "true". */
export const prologueFlag = (env: Record<string, unknown>): boolean => env.VITE_PRACTICE_PROLOGUE !== 'false';
