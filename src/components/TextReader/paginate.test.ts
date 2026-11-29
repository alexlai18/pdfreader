import { describe, expect, it } from 'vitest';
import { pageForBlock } from './paginate';

describe('pageForBlock', () => {
  // Pages 2–3 are the continuation of block 4 (a long paragraph).
  const pagination = { pageCount: 5, firstBlock: [0, 2, 4, 4, 7] };

  it('finds the page a block starts on', () => {
    expect(pageForBlock(pagination, 2)).toBe(1);
    expect(pageForBlock(pagination, 7)).toBe(4);
  });

  it('uses the last page that starts at or before the block', () => {
    expect(pageForBlock(pagination, 5)).toBe(3);
    expect(pageForBlock(pagination, 3)).toBe(1);
  });

  it('clamps past the end', () => {
    expect(pageForBlock(pagination, 99)).toBe(4);
  });
});
