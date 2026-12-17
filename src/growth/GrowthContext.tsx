import { createContext, useContext, type ReactNode } from 'react';

/**
 * Growth: the practice map, weekly rhythm, growth points, check-ins, badges, completion moments, then-and-now and the
 * weekly reminder (docs/design/2026-12-17-growth.md). On unless the build sets VITE_PRACTICE_GROWTH=false (owner opened it to students 2026-12-17).
 * With no provider, or enabled=false: no route, no link, nothing read or stored.
 */
interface GrowthValue { enabled: boolean; storage: Storage }
const GrowthContext = createContext<GrowthValue>({ enabled: false, storage: globalThis.localStorage });

export function GrowthProvider({ enabled = false, storage = globalThis.localStorage, children }: { enabled?: boolean; storage?: Storage; children: ReactNode }) {
  return <GrowthContext.Provider value={{ enabled, storage }}>{children}</GrowthContext.Provider>;
}

export const useGrowth = (): GrowthValue => useContext(GrowthContext);

/** The build-time switch. On unless the build sets the exact string "false". */
export const growthFlag = (env: Record<string, unknown>): boolean => env.VITE_PRACTICE_GROWTH !== 'false';
