import { describe, expect, test } from 'vitest';
import { maskAll } from '../src';

// Idea from pii-guard (MIT): masking a selection masks every place it appears.
describe('maskAll', () => {
  test('replaces every occurrence and counts them', () => {
    expect(maskAll('陳大文說，陳大文覺得累。', '陳大文', '個案A')).toEqual({ text: '個案A說，個案A覺得累。', count: 2 });
  });
  test('matches across full-width and half-width forms', () => {
    expect(maskAll('Room 3B and Ｒｏｏｍ ３Ｂ', 'Room 3B', '[地址]')).toEqual({ text: '[地址] and [地址]', count: 2 });
  });
  test('treats the needle as plain text, not a pattern', () => {
    expect(maskAll('a.c abc a.c', 'a.c', 'X')).toEqual({ text: 'X abc X', count: 2 });
  });
  test('ignores an empty or whitespace needle', () => {
    expect(maskAll('abc', '  ', 'X')).toEqual({ text: 'abc', count: 0 });
  });
  test('trims the needle', () => {
    expect(maskAll('see Mary today', ' Mary ', 'her friend')).toEqual({ text: 'see her friend today', count: 1 });
  });
  test('a replacement that contains the needle does not loop', () => {
    expect(maskAll('Amy Amy', 'Amy', 'Amy B')).toEqual({ text: 'Amy B Amy B', count: 2 });
  });
});
