export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export const HIGHLIGHT_COLORS: HighlightColor[] = ['yellow', 'green', 'blue', 'pink'];

/** A point in a PDF page's word list (words in the page's text order, inclusive). */
export interface PdfAnchor {
  kind: 'pdf';
  page: number;
  startWord: number;
  endWord: number;
}

/** A character offset inside a top-level block of reflowed text (Word file or Text view). */
export interface TextPosition {
  block: number;
  offset: number;
}

export interface TextAnchor {
  kind: 'text';
  start: TextPosition;
  end: TextPosition;
}

export type HighlightAnchor = PdfAnchor | TextAnchor;

export interface Highlight {
  id: string;
  color: HighlightColor;
  /** The highlighted words, kept so a future list of highlights doesn't need the book open. */
  text: string;
  anchor: HighlightAnchor;
  createdAt: string;
}
