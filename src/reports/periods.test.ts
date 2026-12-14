import { describe, expect, test } from 'vitest';
import { dueDay, isPastDue, macauDay, periodOf, periodsUpTo } from './periods';

describe('periods (same rule as the database and the Edge Function)', () => {
  test('14-day periods; before the start, the first', () => {
    expect(periodOf('2027-01-04', '2027-01-17')).toBe('2027-01-04');
    expect(periodOf('2027-01-04', '2027-01-18')).toBe('2027-01-18');
    expect(periodOf('2027-01-04', '2026-12-01')).toBe('2027-01-04');
    expect(dueDay('2027-01-18')).toBe('2027-01-31');
  });
  test('the Macau day decides what is past due', () => {
    expect(macauDay(new Date('2027-01-17T15:59:00Z'))).toBe('2027-01-17');
    expect(isPastDue('2027-01-04', new Date('2027-01-17T15:59:00Z'))).toBe(false);
    expect(isPastDue('2027-01-04', new Date('2027-01-17T16:00:00Z'))).toBe(true);
  });
  test('periods up to the current one, newest first, capped', () => {
    expect(periodsUpTo('2027-01-04', '2027-02-01')).toEqual(['2027-02-01', '2027-01-18', '2027-01-04']);
    expect(periodsUpTo('2027-01-04', '2027-01-04')).toEqual(['2027-01-04']);
    expect(periodsUpTo('2026-01-05', '2027-01-04', 3)).toHaveLength(3);
  });
});
