export type BookMode = 'single' | 'spread';
/** `fit`: paper shaped like the PDF page, with a desk around it. `fill`: paper fills the screen. */
export type PageFit = 'fit' | 'fill';

export interface BookLayout {
  mode: BookMode;
  /** Size of ONE page in CSS pixels. */
  pageWidth: number;
  pageHeight: number;
}

interface Padding {
  x: number;
  y: number;
}

const SPREAD_MIN_WIDTH = 768;

export function readerPadding(viewportWidth: number): Padding {
  return viewportWidth < SPREAD_MIN_WIDTH ? { x: 12, y: 20 } : { x: 48, y: 56 };
}

/**
 * Sizes the book for the available area. Two-page spreads are used only when
 * the viewport is wide enough that two pages side by side are not much
 * smaller than one would be.
 *
 * In `fit` mode the paper keeps the PDF's aspect ratio. In `fill` mode the
 * paper takes all the space and the PDF is letterboxed inside it, so content
 * is as large as it can be without cropping or distortion.
 */
export function computeBookLayout(
  width: number,
  height: number,
  aspectRatio: number,
  fit: PageFit = 'fit',
): BookLayout {
  const padding = fit === 'fill' ? { x: 0, y: 0 } : readerPadding(width);
  const availW = Math.max(0, width - padding.x * 2);
  const availH = Math.max(0, height - padding.y * 2);

  const spread = width >= SPREAD_MIN_WIDTH && availH > 0 && availW / availH >= aspectRatio * 1.5;
  const maxPageWidth = spread ? availW / 2 : availW;

  if (fit === 'fill') {
    return {
      mode: spread ? 'spread' : 'single',
      pageWidth: Math.max(1, Math.floor(maxPageWidth)),
      pageHeight: Math.max(1, Math.floor(availH)),
    };
  }

  const pageWidth = Math.max(1, Math.floor(Math.min(maxPageWidth, availH * aspectRatio)));
  const pageHeight = Math.max(1, Math.floor(pageWidth / aspectRatio));
  return { mode: spread ? 'spread' : 'single', pageWidth, pageHeight };
}

/** Width the PDF content actually occupies inside a page (it's letterboxed in `fill`). */
export function contentWidth(layout: BookLayout, aspectRatio: number): number {
  return Math.min(layout.pageWidth, layout.pageHeight * aspectRatio);
}

/**
 * 0-based page indexes currently showing. Mirrors page-flip's `showCover`
 * spreads: [0], [1, 2], [3, 4], … with a lone last page when the count is even.
 */
export function visiblePageIndexes(index: number, pageCount: number, mode: BookMode): number[] {
  if (pageCount <= 0) return [];
  const clamped = Math.min(Math.max(index, 0), pageCount - 1);
  if (mode === 'single' || clamped === 0) return [clamped];
  const start = clamped % 2 === 1 ? clamped : clamped - 1;
  return start + 1 < pageCount ? [start, start + 1] : [start];
}

/** Pages worth rendering around the current view: a little behind, more ahead. */
export function renderWindow(index: number, pageCount: number, mode: BookMode): [number, number] {
  const visible = visiblePageIndexes(index, pageCount, mode);
  const behind = mode === 'spread' ? 2 : 1;
  const ahead = mode === 'spread' ? 4 : 2;
  return [Math.max(0, visible[0] - behind), Math.min(pageCount - 1, visible[visible.length - 1] + ahead)];
}

/**
 * In spread mode a lone cover sits on the right half and a lone back page on
 * the left, which leaves the book visually off-centre; this offset re-centres it.
 */
export function spreadOffset(index: number, pageCount: number, mode: BookMode, pageWidth: number): number {
  if (mode !== 'spread' || pageCount < 2) return 0;
  if (index === 0) return -pageWidth / 2;
  if (pageCount % 2 === 0 && index === pageCount - 1) return pageWidth / 2;
  return 0;
}

export function pageLabel(index: number, pageCount: number, mode: BookMode): string {
  const visible = visiblePageIndexes(index, pageCount, mode).map((i) => i + 1);
  const range = visible.length === 2 ? `${visible[0]}–${visible[1]}` : `${visible[0] ?? 0}`;
  return `${range} of ${pageCount}`;
}
