import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import type { Drill, Model } from '../content/schema';
import type { Attempt } from '../progress/types';
import { DrillCard } from '../components/DrillCard';
import { createEventsApi, type PracticeEvent } from './api';
import { EventsContext } from './EventsContext';

// Fictional practice only.
function fakeClient(fail = false) {
  const inserted: unknown[] = [];
  const client = {
    from: (table: string) => ({
      insert: async (row: unknown) => { inserted.push({ table, row }); return fail ? { error: { message: 'boom' } } : { error: null }; },
    }),
  };
  return { client, inserted };
}

describe('events api', () => {
  test('writes only the kind, item, label and number into practice_events', async () => {
    const { client, inserted } = fakeClient();
    const api = createEventsApi(client as never);
    await api.record({ kind: 'answer_timed', itemId: 'intake-e01', value: 95 });
    await api.record({ kind: 'growth_view' });
    expect(inserted).toEqual([
      { table: 'practice_events', row: { kind: 'answer_timed', item_id: 'intake-e01', label: null, value: 95 } },
      { table: 'practice_events', row: { kind: 'growth_view', item_id: null, label: null, value: null } },
    ]);
  });

  test('anything that is not a short code is dropped, numbers are kept within 0 to 3600, and errors never reach the student', async () => {
    const { client, inserted } = fakeClient(true);
    const api = createEventsApi(client as never);
    await api.record({ kind: 'badge_earned', label: 'I felt anxious' });
    await api.record({ kind: 'answer_timed', itemId: 'intake-e01', value: 99999 });
    await api.record({ kind: 'answer_timed', itemId: 'intake-e01', value: -4 });
    expect(inserted.map((x) => (x as { row: PracticeEvent & { label: unknown; value: unknown } }).row)).toEqual([
      { kind: 'badge_earned', item_id: null, label: null, value: null },
      { kind: 'answer_timed', item_id: 'intake-e01', label: null, value: 3600 },
      { kind: 'answer_timed', item_id: 'intake-e01', label: null, value: 0 },
    ]);
  });
});

const drill: Drill = {
  id: 'intake-e01', level: 'easy', skill: 'open-question', context: 'First session.',
  client: "I'm not sure where to start.", criteria: ['Asks an open question', 'Stays brief', 'Invites the client'],
};
const model: Model = { model_response: 'MODEL TEXT', why: 'WHY TEXT', avoid: 'AVOID TEXT' };

function Card() {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  return (
    <DrillCard drill={drill} attempts={attempts} getModel={async () => model}
      onSubmit={async (a) => { setAttempts((x) => [...x, { ...a, id: 'x', createdAt: new Date().toISOString() }]); }} />
  );
}

describe('timing an answer', () => {
  test('signed in: saving an answer records how many seconds it took to write, and nothing of what was written', async () => {
    const record = vi.fn();
    const user = userEvent.setup();
    render(<EventsContext.Provider value={{ record }}><Card /></EventsContext.Provider>);
    await user.type(screen.getByRole('textbox', { name: /your response/i }), 'A response that is long enough.');
    await user.click(screen.getByRole('button', { name: /submit response/i }));
    await user.click(screen.getByRole('checkbox', { name: /asks an open question/i }));
    await user.click(screen.getByRole('button', { name: /save self-check/i }));
    await screen.findByText('MODEL TEXT');
    expect(record).toHaveBeenCalledTimes(1);
    const e = record.mock.calls[0][0];
    expect(e).toEqual({ kind: 'answer_timed', itemId: 'intake-e01', value: expect.any(Number) });
    expect(e.value).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(e)).not.toMatch(/response/);
  });

  test('guests and local practice: nothing is recorded (no recorder)', async () => {
    const user = userEvent.setup();
    render(<Card />);
    await user.type(screen.getByRole('textbox', { name: /your response/i }), 'A response that is long enough.');
    await user.click(screen.getByRole('button', { name: /submit response/i }));
    expect(screen.getByRole('button', { name: /save self-check/i })).toBeInTheDocument();
  });
});
