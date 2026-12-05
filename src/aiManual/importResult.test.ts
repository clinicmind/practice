import { describe, expect, test } from 'vitest';
import { parseReply, type Problem } from './importResult';
import { CALIBRATION } from './samples';

const A = CALIBRATION.find((s) => s.id === 'cal-intake-pass-en')!;
const B = CALIBRATION.find((s) => s.id === 'cal-alliance-pass-zh')!;
const batch = [A, B];
const quote = (s: string) => s.slice(0, 8);
const entry = (s: typeof A, mets = [true, true, false]) => ({
  id: s.id,
  criteria: mets.map((met) => ({ met, evidence: met ? quote(s.answer) : '' })),
});
const wrap = (...e: unknown[]) => JSON.stringify({ results: e });
const kinds = (r: ReturnType<typeof parseReply>) => (r.ok ? [] : r.problems.map((p: Problem) => p.kind));

describe('parseReply: what is accepted', () => {
  test('a correct reply gives each sample its 3 judgments', () => {
    const r = parseReply(wrap(entry(A), entry(B, [false, false, false])), batch);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.results[A.id]!.map((c) => c.met)).toEqual([true, true, false]);
      expect(r.results[B.id]!.map((c) => c.met)).toEqual([false, false, false]);
      expect(r.results[A.id]![0]!.evidence).toBe(quote(A.answer));
    }
  });
  test('removes a markdown fence, with or without the language name and with text around it', () => {
    const body = wrap(entry(A), entry(B));
    for (const t of ['```json\n' + body + '\n```', '```\n' + body + '\n```', 'Here you go:\n```JSON\n' + body + '\n```\nHope this helps.', '\n\n  ' + body + '  \n']) {
      expect(parseReply(t, batch).ok, t.slice(0, 20)).toBe(true);
    }
  });
  test('accepts a bare list instead of {"results": [...]}', () => {
    expect(parseReply(JSON.stringify([entry(A), entry(B)]), batch).ok).toBe(true);
  });
  test('ignores extra fields such as suggestion and concern', () => {
    const e = { ...entry(A), suggestion: 'x', concern: 'none' };
    expect(parseReply(wrap(e, entry(B)), batch).ok).toBe(true);
  });
  test('evidence is checked after folding runs of white space, like the live check', () => {
    const s = { ...A, answer: 'What is\n  making it hard?' };
    const e = { id: s.id, criteria: [{ met: true, evidence: 'What is making it' }, { met: false, evidence: '' }, { met: false, evidence: '' }] };
    expect(parseReply(wrap(e), [s]).ok).toBe(true);
  });
  test('met true with no quote is accepted but flagged', () => {
    const e = { id: A.id, criteria: [{ met: true, evidence: '' }, { met: false, evidence: '' }, { met: false, evidence: '' }] };
    const r = parseReply(wrap(e), [A]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.unsupported).toEqual([{ id: A.id, criterion: 0 }]);
  });
});

describe('parseReply: each mistake rejects the whole batch, and says where', () => {
  test('empty paste', () => expect(kinds(parseReply('   ', batch))).toEqual(['empty']));
  test('not JSON', () => expect(kinds(parseReply('Sorry, I cannot help with that.', batch))).toEqual(['not_json']));
  test('cut-off JSON', () => expect(kinds(parseReply(wrap(entry(A), entry(B)).slice(0, -12), batch))).toEqual(['not_json']));
  test('JSON but the wrong shape', () => {
    expect(kinds(parseReply('{"foo": 1}', batch))).toEqual(['shape']);
    expect(kinds(parseReply('"hello"', batch))).toEqual(['shape']);
  });
  test('an id that is not in this batch', () => {
    const r = parseReply(wrap(entry(A), entry(B), { ...entry(A), id: 'cal-zzz' }), batch);
    expect(kinds(r)).toEqual(['unknown_id']);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ id: 'cal-zzz' });
  });
  test('an id used twice', () => {
    const r = parseReply(wrap(entry(A), entry(A), entry(B)), batch);
    expect(kinds(r)).toEqual(['duplicate_id']);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ id: A.id });
  });
  test('a sample that is missing', () => {
    const r = parseReply(wrap(entry(A)), batch);
    expect(kinds(r)).toEqual(['missing_id']);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ id: B.id });
  });
  test('fewer or more than 3 judgments', () => {
    for (const n of [2, 4]) {
      const e = { id: A.id, criteria: Array.from({ length: n }, () => ({ met: false, evidence: '' })) };
      const r = parseReply(wrap(e, entry(B)), batch);
      expect(kinds(r)).toEqual(['criteria_count']);
      if (!r.ok) expect(r.problems[0]).toMatchObject({ id: A.id, count: n });
    }
  });
  test('met is not true or false', () => {
    const e = { id: A.id, criteria: [{ met: 'yes', evidence: '' }, { met: false, evidence: '' }, { met: false, evidence: '' }] };
    const r = parseReply(wrap(e, entry(B)), batch);
    expect(kinds(r)).toEqual(['bad_judgment']);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ id: A.id, criterion: 0 });
  });
  test('a judgment with no evidence field', () => {
    const e = { id: A.id, criteria: [{ met: true }, { met: false, evidence: '' }, { met: false, evidence: '' }] };
    expect(kinds(parseReply(wrap(e, entry(B)), batch))).toEqual(['bad_judgment']);
  });
  test('evidence that is not a word-for-word piece of the answer', () => {
    const e = { id: B.id, criteria: [{ met: true, evidence: '這句話不在答案裡' }, { met: false, evidence: '' }, { met: false, evidence: '' }] };
    const r = parseReply(wrap(entry(A), e), batch);
    expect(kinds(r)).toEqual(['evidence_not_in_answer']);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ id: B.id, criterion: 0, evidence: '這句話不在答案裡' });
  });
  test('evidence must match case and characters exactly', () => {
    const e = { id: A.id, criteria: [{ met: true, evidence: A.answer.slice(0, 8).toUpperCase() }, { met: false, evidence: '' }, { met: false, evidence: '' }] };
    expect(kinds(parseReply(wrap(e, entry(B)), batch))).toEqual(['evidence_not_in_answer']);
  });
  test('all the mistakes are listed, not only the first', () => {
    const two = { id: B.id, criteria: [{ met: true, evidence: 'zzz' }, { met: false, evidence: '' }] };
    const r = parseReply(wrap({ ...entry(A), id: 'nope' }, two), batch);
    expect(kinds(r).sort()).toEqual(['criteria_count', 'missing_id', 'unknown_id']);
  });
});
