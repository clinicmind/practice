import { describe, expect, test } from 'vitest';
import { countResponseChars, isChineseResponse, responseLengthAtLeast, responseLongEnough } from './rules';

// All text is fictional.
const han = (n: number) => '練'.repeat(n);

describe('countResponseChars: letters and characters, without spaces and punctuation', () => {
  test('ignores spaces, line breaks, ASCII and full-width punctuation', () => {
    expect(countResponseChars('我 聽到，你很累。\n  「對嗎？」')).toBe(8);
    expect(countResponseChars('a b, c.')).toBe(3);
    expect(countResponseChars('。。。，，，！！！')).toBe(0);
    expect(countResponseChars('')).toBe(0);
  });
});

describe('isChineseResponse: mostly Chinese characters', () => {
  test.each([
    ['我聽到你說你很累', true],
    ['我聽到你說 you are tired', false], // 7 Chinese characters vs 11 Latin letters
    ['我覺得 OK 但是你想怎麼做呢', true],
    ['I hear that you are tired', false],
    ['。。。。', false],
    ['', false],
  ])('%s', (text, expected) => expect(isChineseResponse(text)).toBe(expected));
});

describe('responseLongEnough: 20 characters in English, 12 characters in Chinese', () => {
  test('English: the old rule, unchanged (trimmed length, inner spaces count)', () => {
    expect(responseLongEnough('x'.repeat(19))).toBe(false);
    expect(responseLongEnough('x'.repeat(20))).toBe(true);
    expect(responseLongEnough('  ' + 'x'.repeat(20) + '  ')).toBe(true);
    expect(responseLongEnough('   ')).toBe(false);
  });
  test('Chinese: 12 characters, not counting spaces and punctuation', () => {
    expect(responseLongEnough(han(11))).toBe(false);
    expect(responseLongEnough(han(12))).toBe(true);
    expect(responseLongEnough('我聽到你說你很累，所以想先停一下。')).toBe(true); // 14 characters
    expect(responseLongEnough('你很累，所以想停。')).toBe(false); // 6 characters
    expect(responseLongEnough(han(11) + '，，，，，，，，，，')).toBe(true); // 21 trimmed: the old rule still holds
    expect(responseLongEnough(han(8) + '。 。 。 。')).toBe(false); // 8 characters, under 20 trimmed
  });
  test('mixed: decided by the majority script', () => {
    expect(responseLongEnough('我聽到 you are tired')).toBe(false); // English majority, 20 trimmed? 3 + 1 + 14 = 18
    expect(responseLongEnough('這件事 matters a lot to you, right')).toBe(true); // English majority, 34 trimmed
    expect(responseLongEnough('你說的 stress 我聽到了而且想知道更多')).toBe(true); // Chinese majority, 15 characters
  });
  test('only punctuation: no Chinese credit', () => {
    expect(responseLongEnough('。'.repeat(12))).toBe(false);
    expect(responseLongEnough('。'.repeat(19))).toBe(false);
    // 20 or more marks passed the old rule and still do: progress already earned never goes back.
    expect(responseLongEnough('.'.repeat(20))).toBe(true);
  });
  test('never stricter than the old rule: whatever passed at 20 trimmed characters still passes', () => {
    const pool = ['我', '你', '，', '。', ' ', 'a', 'b', '!', '\n', '？', 'z'];
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 3000; i++) {
      const len = Math.floor(rnd() * 40);
      const text = Array.from({ length: len }, () => pool[Math.floor(rnd() * pool.length)]).join('');
      if (text.trim().length >= 20) expect(responseLongEnough(text), JSON.stringify(text)).toBe(true);
    }
  });
});

describe('responseLengthAtLeast: the same measure with other limits', () => {
  test('uses the Chinese limit only for a Chinese response', () => {
    expect(responseLengthAtLeast(han(24), 40, 24)).toBe(true);
    expect(responseLengthAtLeast(han(23), 40, 24)).toBe(false);
    expect(responseLengthAtLeast('x'.repeat(39), 40, 24)).toBe(false);
    expect(responseLengthAtLeast('x'.repeat(40), 40, 24)).toBe(true);
  });
});
