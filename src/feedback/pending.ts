import { useEffect, useState } from 'react';
import { isMissingTable } from '../progress/storeError';
import type { SupervisorApi } from '../supervisor/api';

export type PendingCount = { pending: number; drafts: number };
export type Pending = { status: 'off' | 'loading' | 'missing' | 'error' } | { status: 'ready'; byStudent: Map<string, PendingCount> };

/**
 * Per student: responses with no score or comment yet, and drafts not yet released. Loads after the page itself and fails on its own.
 * `enabled` false: nothing is requested.
 */
export function usePending(api: SupervisorApi, enabled: boolean, tick = 0): Pending {
  const [state, setState] = useState<Pending>({ status: enabled ? 'loading' : 'off' });
  useEffect(() => {
    if (!enabled) { setState({ status: 'off' }); return; }
    let live = true;
    Promise.all([api.listAttemptRefs(), api.listFeedback()]).then(
      ([refs, rows]) => {
        const row = new Map(rows.map((r) => [r.attemptId, r]));
        const by = new Map<string, PendingCount>();
        for (const a of refs) {
          const c = by.get(a.userId) ?? { pending: 0, drafts: 0 };
          const r = row.get(a.id);
          if (!r) c.pending++;
          else if (r.status === 'draft') c.drafts++;
          by.set(a.userId, c);
        }
        if (live) setState({ status: 'ready', byStudent: by });
      },
      (e) => live && setState({ status: isMissingTable(e) ? 'missing' : 'error' }),
    );
    return () => { live = false; };
  }, [api, enabled, tick]);
  return state;
}
