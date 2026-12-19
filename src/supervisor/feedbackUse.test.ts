import { describe, expect, test } from 'vitest';
import type { FeedbackRow } from '../feedback/model';
import { feedbackUse, USE_WINDOW_DAYS } from './feedbackUse';
import type { CohortAttempt } from './triage';

// All text is made up.
const NOW = new Date('2026-12-19T12:00:00.000Z');
const day = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const att = (id: string, userId: string, itemId: string, at: string, response: string, met = [true, false, false]): CohortAttempt =>
  ({ id, userId, itemId, response, criteriaMet: met, createdAt: at } as CohortAttempt);
const fb = (id: string, attemptId: string, releasedAt: string | null, status: 'released' | 'draft' = 'released'): FeedbackRow =>
  ({ id, attemptId, score: 2, comment: 'Fictional note', status, createdAt: releasedAt ?? day(1), updatedAt: releasedAt ?? day(1), releasedAt });

const LONG_A = 'It sounds like a lot has been landing on you at once this week.';
const LONG_B = 'You are carrying a great deal right now, and it has been hard to set any of it down.';

describe('feedbackUse', () => {
  test('counts released feedback in the window, and how much of it was followed by a revision by the same student', () => {
    const attempts = [
      att('a1', 'ann', 'intake-e01', day(10), LONG_A),
      att('a2', 'ann', 'intake-e01', day(8), LONG_B), // Ann revised after feedback f1
      att('b1', 'ben', 'intake-e02', day(10), LONG_A), // Ben has feedback, no revision
      att('c1', 'cat', 'intake-e03', day(10), LONG_A),
      att('c2', 'ann', 'intake-e03', day(5), LONG_B), // Ann answered Cat's item: not Cat's revision
    ];
    const feedback = [fb('f1', 'a1', day(9)), fb('f2', 'b1', day(9)), fb('f3', 'c1', day(9))];
    const r = feedbackUse(attempts, feedback, NOW);
    expect(r).toEqual({
      released: 3,
      revised: 1,
      byStudent: [
        { userId: 'ann', released: 1, revised: 1 },
        { userId: 'ben', released: 1, revised: 0 },
        { userId: 'cat', released: 1, revised: 0 },
      ],
    });
  });

  test('leaves out drafts, feedback released before the window, and calm modules', () => {
    const attempts = [
      att('a1', 'ann', 'intake-e01', day(60), LONG_A),
      att('a2', 'ann', 'intake-e01', day(50), LONG_B),
      att('b1', 'ben', 'intake-e02', day(10), LONG_A),
      att('e1', 'eve', 'ethics-e01', day(10), LONG_A),
      att('e2', 'eve', 'ethics-e01', day(5), LONG_B),
    ];
    const feedback = [fb('f1', 'a1', day(USE_WINDOW_DAYS + 30)), fb('f2', 'b1', null, 'draft'), fb('f3', 'e1', day(9))];
    expect(feedbackUse(attempts, feedback, NOW)).toEqual({ released: 0, revised: 0, byStudent: [] });
  });

  test('a revision late in the window still counts for feedback released inside it', () => {
    const attempts = [att('a1', 'ann', 'intake-e01', day(20), LONG_A), att('a2', 'ann', 'intake-e01', day(1), LONG_B)];
    expect(feedbackUse(attempts, [fb('f1', 'a1', day(19))], NOW).revised).toBe(1);
  });
});
