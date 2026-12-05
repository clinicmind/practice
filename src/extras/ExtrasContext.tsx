import { createContext, useContext, type ReactNode } from 'react';

/**
 * Optional student extras: revise once more, the supervision prep sheet, mixed review.
 * They are on by default (owner decision 2026-12-05). A build switches them off with VITE_PRACTICE_EXTRAS=false.
 * With no provider, or enabled=false, nothing renders, nothing is loaded and nothing is stored.
 */
const ExtrasContext = createContext(false);

export function ExtrasProvider({ enabled = false, children }: { enabled?: boolean; children: ReactNode }) {
  return <ExtrasContext.Provider value={enabled}>{children}</ExtrasContext.Provider>;
}

export const useExtrasEnabled = (): boolean => useContext(ExtrasContext);

/** The build-time switch. On unless the build sets the exact string "false". */
export const extrasFlag = (env: Record<string, unknown>): boolean => env.VITE_PRACTICE_EXTRAS !== 'false';
