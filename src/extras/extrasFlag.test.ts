import { describe, expect, test } from 'vitest';
import { extrasFlag } from './ExtrasContext';

describe('extrasFlag: on unless the build says "false"', () => {
  test.each([
    [{}, true],
    [{ VITE_PRACTICE_EXTRAS: undefined }, true],
    [{ VITE_PRACTICE_EXTRAS: '' }, true],
    [{ VITE_PRACTICE_EXTRAS: 'true' }, true],
    [{ VITE_PRACTICE_EXTRAS: 'false' }, false],
  ])('%j', (env, expected) => expect(extrasFlag(env)).toBe(expected));
});
