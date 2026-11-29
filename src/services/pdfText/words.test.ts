import { describe, expect, it } from 'vitest';
import { splitRunIntoWords, wordsFromOcr } from './words';

// One unit per character, so positions are easy to reason about.
const measure = (text: string) => text.length;

describe('splitRunIntoWords', () => {
  it('places each word proportionally inside the run', () => {
    const words = splitRunIntoWords('ab cd', 100, 50, 50, 10, measure);
    expect(words.map((w) => [w.text, w.x, w.width])).toEqual([
      ['ab', 100, 20],
      ['cd', 130, 20],
    ]);
  });

  it('puts the box above the baseline', () => {
    const [word] = splitRunIntoWords('word', 0, 100, 40, 10, measure);
    expect(word.y).toBeLessThan(100);
    expect(word.y + word.height).toBeGreaterThan(100);
  });

  it('returns nothing for empty runs', () => {
    expect(splitRunIntoWords('   ', 0, 0, 10, 10, measure)).toEqual([]);
  });
});

describe('wordsFromOcr', () => {
  it('converts pixel boxes to points', () => {
    expect(wordsFromOcr([{ text: 'Hi', bbox: { x0: 20, y0: 40, x1: 60, y1: 60 } }], 2)).toEqual([
      { text: 'Hi', x: 10, y: 20, width: 20, height: 10 },
    ]);
  });
});
