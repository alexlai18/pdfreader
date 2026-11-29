export interface ReadingProgress {
  bookId: string;
  /** 1-based PDF page number. */
  currentPage: number;
  /** 0–100. */
  progressPercentage: number;
  lastOpenedAt: string;
  updatedAt: string;
}

export interface Book {
  id: string;
  userId: string;
  title: string;
  author: string | null;
  pageCount: number;
  fileSize: number;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
  progress: ReadingProgress | null;
}

export interface NewBookInput {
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
