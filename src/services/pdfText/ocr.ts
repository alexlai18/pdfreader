import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Worker } from 'tesseract.js';
import { renderPageToBlob } from '../pageRenderer';
import { wordsFromOcr, type WordBox } from './words';

// ~200 DPI for an A4 page: enough detail for Tesseract without slowing it down.
const OCR_RENDER_WIDTH = 1700;
const ASSETS = `${import.meta.env.BASE_URL}tesseract`;

let worker: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  worker ??= import('tesseract.js').then(({ createWorker, OEM }) =>
    // Self-hosted engine and language data so OCR works offline once cached.
    createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${ASSETS}/worker.min.js`,
      corePath: `${ASSETS}/core`,
      langPath: `${ASSETS}/lang`,
    }),
  );
  worker.catch(() => {
    worker = null;
  });
  return worker;
}

export interface OcrResult {
  text: string;
  /** Word boxes in page points, so OCR'd pages can be highlighted in page view. */
  words: WordBox[];
}

/** Reads a page's text with on-device OCR. Takes a few seconds per page on a phone. */
export async function ocrPage(doc: PDFDocumentProxy, pageNumber: number): Promise<OcrResult> {
  const page = await doc.getPage(pageNumber);
  const pageWidth = page.getViewport({ scale: 1 }).width;
  const image = await renderPageToBlob(doc, pageNumber, OCR_RENDER_WIDTH);
  const { data } = await (await getWorker()).recognize(image, {}, { text: true, blocks: true });
  const ocrWords = (data.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)),
  );
  return { text: data.text, words: wordsFromOcr(ocrWords, OCR_RENDER_WIDTH / pageWidth) };
}

/** Frees the OCR engine's memory (tens of MB) when it's no longer needed. */
export async function stopOcr(): Promise<void> {
  const current = worker;
  worker = null;
  if (current) await (await current).terminate().catch(() => {});
}
