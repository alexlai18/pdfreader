import { describe, expect, it } from 'vitest';
import {
  computeBookLayout,
  contentWidth,
  pageLabel,
  renderWindow,
  spreadOffset,
  visiblePageIndexes,
} from './bookLayout';

const A4 = 210 / 297;

describe('computeBookLayout', () => {
  it('uses a single page on a phone in portrait', () => {
    const layout = computeBookLayout(390, 844, A4);
    expect(layout.mode).toBe('single');
    expect(layout.pageWidth).toBe(390 - 24);
  });

  it('uses a spread on a landscape desktop and fits the height', () => {
    const layout = computeBookLayout(1440, 900, A4);
    expect(layout.mode).toBe('spread');
    expect(layout.pageHeight).toBeLessThanOrEqual(900 - 112);
    expect(layout.pageWidth * 2).toBeLessThanOrEqual(1440 - 96);
  });

  it('uses a single page on a tablet in portrait', () => {
    expect(computeBookLayout(820, 1180, A4).mode).toBe('single');
  });

  it('preserves the aspect ratio', () => {
    const { pageWidth, pageHeight } = computeBookLayout(1200, 800, A4);
    expect(Math.abs(pageWidth / pageHeight - A4)).toBeLessThan(0.01);
  });
});

describe('fill mode', () => {
  it('makes a single page fill the whole phone screen', () => {
    expect(computeBookLayout(390, 844, A4, 'fill')).toEqual({ mode: 'single', pageWidth: 390, pageHeight: 844 });
  });

  it('splits the screen into two full-height pages for a spread', () => {
    expect(computeBookLayout(1440, 900, A4, 'fill')).toEqual({ mode: 'spread', pageWidth: 720, pageHeight: 900 });
  });

  it('reports the letterboxed content width', () => {
    const phone = computeBookLayout(390, 844, A4, 'fill');
    expect(contentWidth(phone, A4)).toBe(390);
    const desktop = computeBookLayout(1440, 900, A4, 'fill');
    expect(contentWidth(desktop, A4)).toBeCloseTo(900 * A4);
  });
});

describe('visiblePageIndexes', () => {
  it('shows the cover alone', () => {
    expect(visiblePageIndexes(0, 10, 'spread')).toEqual([0]);
  });

  it('pairs odd and even pages after the cover', () => {
    expect(visiblePageIndexes(1, 10, 'spread')).toEqual([1, 2]);
    expect(visiblePageIndexes(2, 10, 'spread')).toEqual([1, 2]);
  });

  it('shows a lone last page when the count is even', () => {
    expect(visiblePageIndexes(9, 10, 'spread')).toEqual([9]);
  });

  it('shows one page in single mode', () => {
    expect(visiblePageIndexes(4, 10, 'single')).toEqual([4]);
  });
});

describe('derived values', () => {
  it('labels spreads as ranges', () => {
    expect(pageLabel(3, 20, 'spread')).toBe('4–5 of 20');
    expect(pageLabel(0, 20, 'spread')).toBe('1 of 20');
  });

  it('clamps the render window to the book', () => {
    expect(renderWindow(0, 3, 'spread')).toEqual([0, 2]);
    expect(renderWindow(10, 40, 'single')).toEqual([9, 12]);
  });

  it('centres the lone cover and back page', () => {
    expect(spreadOffset(0, 10, 'spread', 400)).toBe(-200);
    expect(spreadOffset(9, 10, 'spread', 400)).toBe(200);
    expect(spreadOffset(3, 10, 'spread', 400)).toBe(0);
    expect(spreadOffset(0, 10, 'single', 400)).toBe(0);
  });
});
