import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';

type DocumentInitParameters = Exclude<Parameters<typeof pdfjs.getDocument>[0], string | URL | ArrayBuffer | Uint8Array>;
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfSource } from '../types/book';
import { LruCache } from '../utils/lruCache';
import { PageRenderer, renderPageToBlob } from './pageRenderer';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfDocument = PDFDocumentProxy;

const ASSET_BASE = `${import.meta.env.BASE_URL}pdfjs/`;

function documentParams(source: PdfSource): DocumentInitParameters {
  const common: DocumentInitParameters = {
    cMapUrl: `${ASSET_BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${ASSET_BASE}standard_fonts/`,
    isEvalSupported: false,
  };
  return source.kind === 'data'
    ? { ...common, data: source.data }
    : // Range requests: only the pages being viewed are fetched, not the whole file.
      { ...common, url: source.url, disableAutoFetch: true, rangeChunkSize: 256 * 1024 };
}

export function loadPdf(source: PdfSource): Promise<PdfDocument> {
  return pdfjs.getDocument(documentParams(source)).promise;
}

export interface OpenedBook {
  doc: PdfDocument;
  renderer: PageRenderer;
  /** width / height of a representative page. */
  aspectRatio: number;
}

// Keeping the last couple of books open makes going back to the library and
// reopening instant, without holding every parsed PDF in memory.
const openBooks = new LruCache<string, Promise<OpenedBook>>(2, (_key, opened) => {
  void opened.then(({ doc, renderer }) => {
    renderer.clear();
    void doc.destroy();
  });
});

export function openBook(key: string, loadSource: () => Promise<PdfSource>): Promise<OpenedBook> {
  const existing = openBooks.get(key);
  if (existing) return existing;

  const opening = (async () => {
    const doc = await loadPdf(await loadSource());
    // Covers are often a different shape; an inner page better represents the book.
    const sample = await doc.getPage(Math.min(2, doc.numPages));
    const viewport = sample.getViewport({ scale: 1 });
    return { doc, renderer: new PageRenderer(doc), aspectRatio: viewport.width / viewport.height };
  })();

  openBooks.set(key, opening);
  opening.catch(() => openBooks.delete(key));
  return opening;
}

export function closeBook(key: string): void {
  openBooks.delete(key);
}

export interface PdfFileInfo {
  title: string | null;
  author: string | null;
  pageCount: number;
  cover: Blob;
}

const COVER_WIDTH = 480;

export async function readPdfFile(file: File): Promise<PdfFileInfo> {
  const doc = await loadPdf({ kind: 'data', data: await file.arrayBuffer() });
  try {
    const [{ info }, cover] = await Promise.all([
      doc.getMetadata().catch(() => ({ info: {} })),
      renderPageToBlob(doc, 1, COVER_WIDTH),
    ]);
    const meta = info as { Title?: unknown; Author?: unknown };
    return {
      title: cleanMeta(meta.Title),
      author: cleanMeta(meta.Author),
      pageCount: doc.numPages,
      cover,
    };
  } finally {
    void doc.destroy();
  }
}

function cleanMeta(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  // Word processors often leave junk like "Microsoft Word - draft.docx".
  if (!trimmed || /^(untitled|microsoft word\b)/i.test(trimmed)) return null;
  return trimmed;
}
