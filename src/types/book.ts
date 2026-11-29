export type BookFormat = 'pdf' | 'docx';

export interface ReadingProgress {
  bookId: string;
  /**
   * 1-based position. PDFs: the page number. Word documents: the index of the
   * first paragraph/heading on screen, because their page count changes
   * with screen and font size while paragraphs don't.
   */
  currentPage: number;
  /** 0–100. */
  progressPercentage: number;
  lastOpenedAt: string;
  updatedAt: string;
}

export interface Book {
  id: string;
  userId: string;
  format: BookFormat;
  title: string;
  author: string | null;
  /** PDFs: pages. Word documents: top-level blocks (see ReadingProgress.currentPage). */
  pageCount: number;
  fileSize: number;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
  progress: ReadingProgress | null;
}

export interface NewBookInput {
  format: BookFormat;
  file: File;
  title: string;
  author: string | null;
  pageCount: number;
  cover: Blob | null;
}

export type BookSort = 'recent' | 'title' | 'added';

/**
 * Raw bytes for local storage; a URL for remote storage so PDF.js can use
 * HTTP range requests instead of downloading the whole file up front.
 */
export type PdfSource = { kind: 'data'; data: ArrayBuffer } | { kind: 'url'; url: string };
