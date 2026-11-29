import type { Highlight, HighlightAnchor } from '../../types/highlight';

export interface SelectionRange<P> {
  start: P;
  end: P;
}

/**
 * How a reader maps screen points to its text. PDF pages and reflowed text
 * store positions differently; the gesture and menu code only talks to this.
 */
export interface SelectionEngine<P> {
  /**
   * The word at a screen point as a range. `nearest` snaps to the closest
   * word (while dragging); otherwise the point must be on a word.
   */
  wordAt(x: number, y: number, nearest: boolean): SelectionRange<P> | null;
  compare(a: P, b: P): number;
  /** Whether a selection started at `anchor` may extend to `focus` (PDF: same page). */
  canExtend(anchor: P, focus: P): boolean;
  /** On-screen rectangles of a range, for handles and the menu. */
  clientRects(range: SelectionRange<P>): DOMRect[];
  text(range: SelectionRange<P>): string;
  anchor(range: SelectionRange<P>): HighlightAnchor;
  rangeOf(highlight: Highlight): SelectionRange<P> | null;
  highlightAt(x: number, y: number, highlights: Highlight[]): Highlight | null;
}
