import { describe, expect, test } from 'vitest';
import type { Attempt } from '../progress/types';
import type { FeedbackRow } from '../feedback/model';
import { revisionsAfterFeedback } from './afterFeedback';
import { POINTS, growthPoints } from './points';
import { BADGES, earnedBadges } from './badges';

// Fictional practice only.
const at = (d: number, h = 10) => new Date(2026, 11, d, h, 0).toISOString();
const LONG = 'You sound worn out, and part of you still wants to keep trying.';
const LONG2 = 'Part of you is exhausted, and part of you is not ready to give up on this.';
let n = 0;
const att = (itemId: string, criteria: [boolean, boolean, boolean], createdAt: string, response = LONG, id = `a${n++}`): Attempt =>
  ({ id, itemId, response, criteriaMet: criteria, createdAt });
const T: [boolean, boolean, boolean] = [true, true, true];
const two: [boolean, boolean, boolean] = [true, true, false];
const one: [boolean, boolean, boolean] = [true, false, false];
const fb = (attemptId: string, releasedAt: string | null, status: 'released' | 'draft' = 'released'): FeedbackRow =>
  ({ id: `f${n++}`, attemptId, score: 2, comment: 'Try naming the feeling first.', status, createdAt: at(1), updatedAt: releasedAt ?? at(1), releasedAt });

describe('revising after supervisor feedback', () => {
  test('a later, changed answer to the same item, written after the feedback was released, counts once', () => {
    const base = att('intake-e01', two, at(1), LONG, 'base');
    const before = att('intake-e01', T, at(2), LONG2); // before release: not a response to the feedback
    const after = att('intake-e01', two, at(4), LONG2, 'rev');
    const again = att('intake-e01', T, at(5), LONG + ' Again.');
    const r = revisionsAfterFeedback([base, before, after, again], [fb('base', at(3))]);
    expect(r).toEqual([{ feedbackId: expect.any(String), attemptId: 'rev', itemId: 'intake-e01', at: at(4) }]);
  });

  test('not counted: unreleased feedback, the same words again, a shorter or weaker answer, another item', () => {
    const base = att('intake-e01', two, at(1), LONG, 'base');
    expect(revisionsAfterFeedback([base, att('intake-e01', T, at(4), LONG2)], [fb('base', null, 'draft')])).toEqual([]);
    expect(revisionsAfterFeedback([base, att('intake-e01', T, at(4), `  ${LONG} `)], [fb('base', at(3))])).toEqual([]);
    expect(revisionsAfterFeedback([base, att('intake-e01', T, at(4), 'ok sure')], [fb('base', at(3))])).toEqual([]);
    expect(revisionsAfterFeedback([base, att('intake-e01', one, at(4), LONG2)], [fb('base', at(3))])).toEqual([]);
    expect(revisionsAfterFeedback([base, att('intake-e02', T, at(4), LONG2)], [fb('base', at(3))])).toEqual([]);
    expect(revisionsAfterFeedback([base], [fb('missing', at(3))])).toEqual([]);
  });

  test('ethics and virtues items never count (no points or badges there)', () => {
    const base = att('ethics-risk-e01', one, at(1), LONG, 'base');
    expect(revisionsAfterFeedback([base, att('ethics-risk-e01', T, at(4), LONG2)], [fb('base', at(3))])).toEqual([]);
  });

  test('one new answer answers one piece of feedback, not two', () => {
    const a1 = att('intake-e01', one, at(1), LONG, 'a1');
    const a2 = att('intake-e01', one, at(2), LONG + ' Yes.', 'a2');
    const rev = att('intake-e01', two, at(5), LONG2, 'rev');
    expect(revisionsAfterFeedback([a1, a2, rev], [fb('a1', at(3)), fb('a2', at(3))])).toHaveLength(1);
  });

  test('earns its own points on the day of the revision, inside the daily cap', () => {
    const base = att('intake-e01', T, at(1), LONG, 'base');
    const rev = att('intake-e01', T, at(4), LONG2, 'rev');
    const revisions = revisionsAfterFeedback([base, rev], [fb('base', at(3))]);
    const p = growthPoints({ attempts: [base, rev], reflections: [], revisions });
    const d = p.days.find((x) => x.day === '2026-12-04')!;
    expect(d).toMatchObject({ afterFeedback: 1, points: POINTS.feedback });
    expect(POINTS.feedback).toBeGreaterThan(POINTS.improved);
    expect(growthPoints({ attempts: [base, rev], reflections: [] }).days.find((x) => x.day === '2026-12-04')).toBeUndefined();
  });

  test('badge "used supervisor feedback" comes from one revision; still about a dozen badges', () => {
    expect(BADGES).toContain('used-feedback');
    expect(BADGES.length).toBeLessThanOrEqual(15);
    const base = att('intake-e01', two, at(1), LONG, 'base');
    const rev = att('intake-e01', two, at(4), LONG2, 'rev');
    const revisions = revisionsAfterFeedback([base, rev], [fb('base', at(3))]);
    const ctx = { attempts: [base, rev], decisions: [], reflections: [], modules: [] };
    expect(earnedBadges(ctx)).not.toContain('used-feedback');
    expect(earnedBadges({ ...ctx, revisions })).toContain('used-feedback');
  });
});
