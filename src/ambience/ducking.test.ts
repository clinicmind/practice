import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isTypingTarget, trackTyping } from './ducking';

let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  host.innerHTML = '<textarea id="t"></textarea><input id="txt" type="text"><input id="range" type="range"><button id="b">b</button><div id="ce" contenteditable="true"></div>';
  document.body.append(host);
});
afterEach(() => { vi.useRealTimers(); host.remove(); });

const $ = (id: string) => document.getElementById(id) as HTMLElement;

describe('which elements count as typing', () => {
  it('textareas, text inputs and editable regions do; ranges, buttons and radios do not', () => {
    expect(isTypingTarget($('t'))).toBe(true);
    expect(isTypingTarget($('txt'))).toBe(true);
    expect(isTypingTarget($('ce'))).toBe(true);
    expect(isTypingTarget($('range'))).toBe(false); // moving the volume slider must not turn the volume down
    expect(isTypingTarget($('b'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('trackTyping', () => {
  it('reports typing as soon as a textarea gets focus', () => {
    const seen: boolean[] = [];
    const stop = trackTyping(document, (t) => seen.push(t));
    $('t').focus();
    expect(seen).toEqual([true]);
    stop();
  });

  it('waits 2 seconds after the learner leaves before saying typing has ended', () => {
    const seen: boolean[] = [];
    const stop = trackTyping(document, (t) => seen.push(t));
    $('t').focus();
    $('b').focus();
    vi.advanceTimersByTime(1900);
    expect(seen).toEqual([true]);
    vi.advanceTimersByTime(200);
    expect(seen).toEqual([true, false]);
    stop();
  });

  it('does not flap when focus moves between two typing fields', () => {
    const seen: boolean[] = [];
    const stop = trackTyping(document, (t) => seen.push(t));
    $('t').focus();
    $('txt').focus();
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual([true]);
    stop();
  });

  it('starts as typing when a textarea already has focus, and ignores the volume slider', () => {
    $('t').focus();
    const seen: boolean[] = [];
    const stop = trackTyping(document, (t) => seen.push(t));
    expect(seen).toEqual([true]);
    stop();
    const seen2: boolean[] = [];
    $('b').focus();
    const stop2 = trackTyping(document, (t) => seen2.push(t));
    $('range').focus();
    expect(seen2).toEqual([]);
    stop2();
  });

  it('stops reporting after it is stopped', () => {
    const seen: boolean[] = [];
    const stop = trackTyping(document, (t) => seen.push(t));
    stop();
    $('t').focus();
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual([]);
  });
});
