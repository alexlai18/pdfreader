import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Worker } from 'tesseract.js';
import { renderPageToBlob } from '../pageRenderer';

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

/** Reads a page's text with on-device OCR. Takes a few seconds per page on a phone. */
export async function ocrPage(doc: PDFDocumentProxy, pageNumber: number): Promise<string> {
  const image = await renderPageToBlob(doc, pageNumber, OCR_RENDER_WIDTH);
  const { data } = await (await getWorker()).recognize(image);
  return data.text;
}

/** Frees the OCR engine's memory (tens of MB) when it's no longer needed. */
export async function stopOcr(): Promise<void> {
  const current = worker;
  worker = null;
  if (current) await (await current).terminate().catch(() => {});
}
