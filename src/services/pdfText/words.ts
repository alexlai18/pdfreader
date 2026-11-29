import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';

/** A word's box on a PDF page, in points with the origin at the top left. */
export interface WordBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Measures text width; the absolute scale doesn't matter, only proportions. */
export type Measure = (text: string) => number;

// Typical ascent/descent as fractions of the font size, for a box that covers the glyphs.
const ASCENT = 0.88;
const DESCENT = 0.24;

/**
 * Splits one text run into word boxes. PDF.js gives each run's total width
 * but not per-character positions, so each word's share of the width comes
 * from measuring it in a similar font. That's close enough to place
 * highlights, and much cheaper than a full text layer.
 */
export function splitRunIntoWords(
  str: string,
  x: number,
  baseline: number,
  width: number,
  fontSize: number,
  measure: Measure,
): WordBox[] {
  const total = measure(str);
  if (!(total > 0)) return [];
  const scale = width / total;
  const boxes: WordBox[] = [];
  for (const match of str.matchAll(/\S+/g)) {
    const start = match.index ?? 0;
    boxes.push({
      text: match[0],
      x: x + measure(str.slice(0, start)) * scale,
      y: baseline - fontSize * ASCENT,
      width: measure(match[0]) * scale,
      height: fontSize * (ASCENT + DESCENT),
    });
  }
  return boxes;
}

let measureContext: CanvasRenderingContext2D | null = null;

/** Text widths in a generic serif; only their proportions are used. */
function canvasMeasure(): Measure {
  measureContext ??= document.createElement('canvas').getContext('2d');
  const context = measureContext;
  if (!context) return (text) => text.length;
  context.font = '20px Georgia, "Times New Roman", serif';
  return (text) => context.measureText(text).width;
}

type TextItem = { str: string; transform: number[]; width: number };

/** Word boxes from a page's text layer, in the order the PDF draws them. */
export async function pdfPageWords(doc: PDFDocumentProxy, pageNumber: number): Promise<WordBox[]> {
  const page = await doc.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const words: WordBox[] = [];
    for (const item of content.items as TextItem[]) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [a, b, c, d, x, y] = pdfjs.Util.transform(viewport.transform, item.transform);
      if (Math.abs(b) > Math.abs(a) || Math.abs(c) > Math.abs(d)) continue;
      const fontSize = Math.hypot(c, d) || Math.hypot(a, b);
      words.push(...splitRunIntoWords(item.str, x, y, item.width, fontSize, canvasMeasure()));
    }
    return words;
  } finally {
    page.cleanup();
  }
}

/** Words from OCR, converted from image pixels to page points. */
export function wordsFromOcr(
  ocrWords: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[],
  pixelsPerPoint: number,
): WordBox[] {
  return ocrWords
    .filter((w) => w.text.trim())
    .map((w) => ({
      text: w.text,
      x: w.bbox.x0 / pixelsPerPoint,
      y: w.bbox.y0 / pixelsPerPoint,
      width: (w.bbox.x1 - w.bbox.x0) / pixelsPerPoint,
      height: (w.bbox.y1 - w.bbox.y0) / pixelsPerPoint,
    }));
}
