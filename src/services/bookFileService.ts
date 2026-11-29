import type { BookFormat } from '../types/book';

export interface BookFileInfo {
  format: BookFormat;
  title: string | null;
  author: string | null;
  /** See Book.pageCount: pages for PDFs, top-level blocks for Word documents. */
  pageCount: number;
  cover: Blob | null;
  /** Shown on the upload screen, e.g. "Pages: 240" or "Words: 12,400". */
  summary: { label: string; value: string };
}

/** Reads what the upload screen needs. Each format's library loads only when used. */
export async function readBookFile(file: File, format: BookFormat): Promise<BookFileInfo> {
  if (format === 'pdf') {
    const { readPdfFile } = await import('./pdfService');
    const info = await readPdfFile(file);
    return { format, ...info, summary: { label: 'Pages', value: String(info.pageCount) } };
  }

  const { convertDocx } = await import('./docxService');
  const doc = await convertDocx(await file.arrayBuffer());
  return {
    format,
    title: doc.heading,
    author: null,
    pageCount: doc.blockCount,
    // No first-page render for Word files; the library shows a typeset cover instead.
    cover: null,
    summary: { label: 'Words', value: doc.wordCount.toLocaleString() },
  };
}
