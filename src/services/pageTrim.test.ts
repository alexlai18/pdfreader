import { describe, expect, it } from 'vitest';
import {
  bookTrimFromAnalyses,
  contentBoxFromPixels,
  cropForPage,
  samplePages,
  TRIM_PADDING,
  type PageAnalysis,
} from './pageTrim';

/** White RGBA image with dark rectangles painted in. */
function image(width: number, height: number, darkRects: [number, number, number, number][]) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x0, y0, w, h] of darkRects) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const p = (y * width + x) * 4;
        data[p] = data[p + 1] = data[p + 2] = 20;
      }
    }
  }
  return data;
}

describe('contentBoxFromPixels', () => {
  it('finds the text block', () => {
    // Two "lines of text" with stripes so the block isn't solid.
    const rects: [number, number, number, number][] = [];
    for (let y = 30; y < 150; y += 10) rects.push([20, y, 160, 4]);
    expect(contentBoxFromPixels(image(200, 200, rects), 200, 200)).toEqual({ x: 20, y: 30, width: 160, height: 114 });
  });

  it('ignores a solid scan border down one edge', () => {
    const rects: [number, number, number, number][] = [[0, 0, 6, 200]];
    for (let y = 50; y < 100; y += 10) rects.push([60, y, 80, 4]);
    expect(contentBoxFromPixels(image(200, 200, rects), 200, 200)).toEqual({ x: 60, y: 50, width: 80, height: 44 });
  });

  it('keeps a dark photo that is away from the edges', () => {
    expect(contentBoxFromPixels(image(200, 200, [[20, 20, 160, 80]]), 200, 200)).toEqual({
      x: 20,
      y: 20,
      width: 160,
      height: 80,
    });
  });

  it('returns null for a blank page', () => {
    expect(contentBoxFromPixels(image(50, 50, []), 50, 50)).toBeNull();
  });
});

const page = { width: 600, height: 800 };
const analysis = (x: number, y: number, width: number, height: number): PageAnalysis => ({
  page,
  content: { x, y, width, height },
});

describe('bookTrimFromAnalyses', () => {
  it('sizes the crop to typical content plus padding', () => {
    const trim = bookTrimFromAnalyses(Array.from({ length: 10 }, () => analysis(100, 100, 400, 600)));
    expect(trim?.width).toBeCloseTo(400 * (1 + 2 * TRIM_PADDING));
    expect(trim?.height).toBeCloseTo(600 * (1 + 2 * TRIM_PADDING));
  });

  it('skips trimming when margins are already tiny', () => {
    expect(bookTrimFromAnalyses([analysis(5, 5, 590, 790)])).toBeNull();
  });

  it('skips trimming when no page has content', () => {
    expect(bookTrimFromAnalyses([{ page, content: null }])).toBeNull();
  });
});

describe('cropForPage', () => {
  const trim = { width: 420, height: 630, aspectRatio: 420 / 630 };

  it('centres the book crop on the page content', () => {
    const crop = cropForPage(trim, page, { x: 120, y: 90, width: 380, height: 580 });
    expect(crop.width).toBe(420);
    expect(crop.x + crop.width / 2).toBeCloseTo(120 + 190);
  });

  it('grows rather than cutting oversized content, keeping the aspect ratio', () => {
    const crop = cropForPage(trim, page, { x: 10, y: 10, width: 560, height: 500 });
    expect(crop.width).toBeGreaterThanOrEqual(560);
    expect(crop.width / crop.height).toBeCloseTo(trim.aspectRatio);
  });

  it('keeps the crop on the page', () => {
    const crop = cropForPage(trim, page, { x: 0, y: 0, width: 50, height: 50 });
    expect(crop.x).toBe(0);
    expect(crop.y).toBe(0);
  });
});

describe('samplePages', () => {
  it('spreads samples across the book without the covers', () => {
    const pages = samplePages(100, 5);
    expect(pages).toEqual([2, 26, 51, 75, 99]);
  });

  it('has nothing to sample in tiny books', () => {
    expect(samplePages(2)).toEqual([]);
  });
});
