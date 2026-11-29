import { describe, expect, it } from 'vitest';
import { markRects } from './pageMarks';

const word = (x: number, y: number, width = 20) => ({ text: 'w', x, y, width, height: 10 });

describe('markRects', () => {
  it('merges words on a line and starts a new rect per line', () => {
    const words = [word(0, 0), word(25, 0), word(50, 1), word(0, 14)];
    expect(markRects(words, 0, 3)).toEqual([
      { x: 0, y: 0, width: 70, height: 11 },
      { x: 0, y: 14, width: 20, height: 10 },
    ]);
  });

  it('clamps ranges to the page', () => {
    expect(markRects([word(0, 0)], -5, 10)).toHaveLength(1);
  });
});
