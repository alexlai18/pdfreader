import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { createStore, del, get, set } from 'idb-keyval';
import { ocrPage } from './ocr';
import type { WordBox } from './words';
import {
  assemble,
  blocksFromLines,
  blocksFromOcrText,
  bodyFontSize,
  isMarginal,
  linesFromRuns,
  marginalLines,
  readingOrder,
  type AssembledText,
  type PageLines,
  type TextRun,
} from './reflow';

/** Bump when extraction changes so cached results are rebuilt. */
const VERSION = 2;
/** Fewer characters than this on a page and it's treated as a scanned image. */
const SCANNED_THRESHOLD = 20;

const textStore = createStore('folio-text', 'text');

interface CachedText {
  version: number;
  pages: PageLines[];
  /** OCR results by 1-based page number, filled in as pages are read. */
  ocr: Record<number, string>;
  /** OCR word boxes by page, for highlighting scanned pages in page view. */
  ocrWords: Record<number, WordBox[]>;
}

export interface PdfText extends AssembledText {
  heading: null;
  /** 1-based pages that are images with no text layer and haven't been OCR'd. */
  scannedPages: number[];
}

export interface ExtractProgress {
  done: number;
  total: number;
}

type TextItem = { str: string; transform: number[]; width: number };

async function pageLines(doc: PDFDocumentProxy, pageNumber: number): Promise<PageLines> {
  const page = await doc.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const runs: TextRun[] = [];
    for (const item of content.items as TextItem[]) {
      if (!('str' in item) || !item.str) continue;
      // Into top-left page coordinates, with the page's rotation applied.
      const [a, b, c, d, x, y] = pdfjs.Util.transform(viewport.transform, item.transform);
      // Sideways text (spine labels, rotated captions) would scramble reading order.
      if (Math.abs(b) > Math.abs(a) || Math.abs(c) > Math.abs(d)) continue;
      runs.push({ str: item.str, x, y, width: item.width, fontSize: Math.hypot(c, d) || Math.hypot(a, b) });
    }
    return { width: viewport.width, height: viewport.height, lines: linesFromRuns(runs) };
  } finally {
    page.cleanup();
  }
}

function isScanned(page: PageLines) {
  return page.lines.reduce((sum, line) => sum + line.text.length, 0) < SCANNED_THRESHOLD;
}

function build(cached: CachedText): PdfText {
  const repeated = marginalLines(cached.pages);
  const bodySize = bodyFontSize(cached.pages);
  const scannedPages: number[] = [];
  const pageBlocks = cached.pages.map((page, index) => {
    const pageNumber = index + 1;
    if (isScanned(page)) {
      const ocr = cached.ocr[pageNumber];
      if (ocr === undefined) {
        scannedPages.push(pageNumber);
        return [];
      }
      return blocksFromOcrText(ocr);
    }
    const body = page.lines.filter((line) => !isMarginal(line, page, repeated));
    return readingOrder({ ...page, lines: body }).flatMap((column) => blocksFromLines(column, bodySize));
  });
  return { ...assemble(pageBlocks), heading: null, scannedPages };
}

async function loadCached(key: string): Promise<CachedText | undefined> {
  const cached = await get<CachedText>(key, textStore);
  return cached?.version === VERSION ? cached : undefined;
}

/**
 * The book's text for the Text view. Pages are read once and cached on the
 * device; scanned pages are left for `ocrScannedPages`.
 */
export async function extractPdfText(
  key: string,
  doc: PDFDocumentProxy,
  onProgress?: (progress: ExtractProgress) => void,
): Promise<PdfText> {
  const cached = await loadCached(key);
  if (cached && cached.pages.length === doc.numPages) return build(cached);

  const pages: PageLines[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    pages.push(await pageLines(doc, n));
    if (n % 5 === 0 || n === doc.numPages) onProgress?.({ done: n, total: doc.numPages });
  }
  const fresh: CachedText = { version: VERSION, pages, ocr: cached?.ocr ?? {}, ocrWords: cached?.ocrWords ?? {} };
  await set(key, fresh, textStore);
  return build(fresh);
}

/**
 * Runs OCR on the given scanned pages, saving after each so closing the app
 * mid-way loses at most one page. Stops early when `shouldStop` says so.
 */
export async function ocrScannedPages(
  key: string,
  doc: PDFDocumentProxy,
  pageNumbers: number[],
  onProgress: (progress: ExtractProgress) => void,
  shouldStop: () => boolean,
): Promise<PdfText> {
  const cached = await loadCached(key);
  if (!cached) throw new Error('Extract the text before running OCR');
  for (let i = 0; i < pageNumbers.length; i++) {
    if (shouldStop()) break;
    const pageNumber = pageNumbers[i];
    const result = await ocrPage(doc, pageNumber);
    cached.ocr[pageNumber] = result.text;
    cached.ocrWords[pageNumber] = result.words;
    await set(key, cached, textStore);
    onProgress({ done: i + 1, total: pageNumbers.length });
  }
  return build(cached);
}

/** Word boxes from OCR for a scanned page, if it has been read. */
export async function cachedOcrWords(key: string, pageNumber: number): Promise<WordBox[] | undefined> {
  return (await loadCached(key))?.ocrWords[pageNumber];
}

/** Drops a book's cached text and OCR results (when the book is removed). */
export function forgetPdfText(key: string): Promise<void> {
  return del(key, textStore);
}

/** The PDF page (1-based) that a Text view block came from. */
export function pageForTextBlock(text: PdfText, block: number): number {
  let page = 1;
  text.firstBlockForPage.forEach((first, index) => {
    if (first <= block) page = index + 1;
  });
  return page;
}
