import { useEffect, useState } from 'react';
import { isMissingTable } from '../progress/storeError';
import type { SupervisorApi } from '../supervisor/api';
import type { FeedbackRow } from './model';

/** `pending` and `drafts` count practice responses and walkthrough answers together; `walk*` is the walkthrough part of each. */
export type PendingCount = { pending: number; drafts: number; walkPending: number; walkDrafts: number };
export type Pending = { status: 'off' | 'loading' | 'missing' | 'error' } | { status: 'ready'; byStudent: Map<string, PendingCount>; rows: FeedbackRow[] };

/**
 * Per student: responses and walkthrough answers with no score or comment yet, and drafts not yet released. Loads after the page itself and fails on its own.
 * `enabled` false: nothing is requested.
 */
export function usePending(api: SupervisorApi, enabled: boolean, tick = 0): Pending {
  const [state, setState] = useState<Pending>({ status: enabled ? 'loading' : 'off' });
  useEffect(() => {
    if (!enabled) { setState({ status: 'off' }); return; }
    let live = true;
    Promise.all([api.listAttemptRefs(), api.listFeedback(), api.listDecisionRefs(), api.listDecisionFeedback()]).then(
      ([refs, rows, decisionRefs, decisionRows]) => {
        const row = new Map(rows.map((r) => [r.attemptId, r]));
        const decisionRow = new Map(decisionRows.map((r) => [r.decisionRowId, r]));
        const by = new Map<string, PendingCount>();
        const of = (userId: string) => by.get(userId) ?? { pending: 0, drafts: 0, walkPending: 0, walkDrafts: 0 };
        for (const a of refs) {
          const c = of(a.userId);
          const r = row.get(a.id);
          if (!r) c.pending++;
          else if (r.status === 'draft') c.drafts++;
          by.set(a.userId, c);
        }
        for (const d of decisionRefs) {
          const c = of(d.userId);
          const r = decisionRow.get(d.id);
          if (!r) { c.pending++; c.walkPending++; }
          else if (r.status === 'draft') { c.drafts++; c.walkDrafts++; }
          by.set(d.userId, c);
        }
        if (live) setState({ status: 'ready', byStudent: by, rows });
      },
      (e) => live && setState({ status: isMissingTable(e) ? 'missing' : 'error' }),
    );
    return () => { live = false; };
  }, [api, enabled, tick]);
  return state;
}
