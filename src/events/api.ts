import type { Backend } from '../auth/supabase';

/** The kinds the database accepts (migration 0010). Goals, plans, check-ins and private notes are never events. */
export type EventKind = 'answer_timed' | 'growth_view' | 'moment_shown' | 'badge_earned' | 'reminder_downloaded';
export interface PracticeEvent { kind: EventKind; itemId?: string; label?: string; value?: number }
export interface EventsRecorder { record(e: PracticeEvent): void | Promise<void> }

const CODE_ITEM = /^[a-z0-9-]{1,80}$/;
const CODE_LABEL = /^[a-z0-9-]{1,40}$/;
const code = (v: string | undefined, re: RegExp) => (v !== undefined && re.test(v) ? v : null);

/**
 * Measuring whether growth features help (owner approved 2026-12-18). Only a short code and a bounded number
 * are sent, never what the student wrote. Fire and forget: a failed write never shows an error to the student.
 */
export function createEventsApi(client: Pick<Backend, 'from'>): EventsRecorder {
  return {
    async record(e) {
      const row = {
        kind: e.kind,
        item_id: code(e.itemId, CODE_ITEM),
        label: code(e.label, CODE_LABEL),
        value: typeof e.value === 'number' && Number.isFinite(e.value) ? Math.min(3600, Math.max(0, Math.round(e.value))) : null,
      };
      try { await client.from('practice_events').insert(row); } catch { /* measuring must never get in the way */ }
    },
  };
}
