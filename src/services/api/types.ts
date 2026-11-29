import type { Book, NewBookInput, PdfSource, ReadingProgress } from '../../types/book';

/**
 * Everything the UI needs from a backend. Phase 1–2 use the IndexedDB
 * implementation; Phase 3 swaps in Supabase + S3 behind the same interface.
 */
export interface LibraryApi {
  listBooks(userId: string): Promise<Book[]>;
  getBook(userId: string, bookId: string): Promise<Book>;
  createBook(userId: string, input: NewBookInput, onProgress?: (fraction: number) => void): Promise<Book>;
  deleteBook(userId: string, bookId: string): Promise<void>;
  getBookSource(userId: string, bookId: string): Promise<PdfSource>;
  saveProgress(userId: string, bookId: string, currentPage: number, pageCount: number): Promise<ReadingProgress>;
  markOpened(userId: string, bookId: string): Promise<void>;
}

export class NotFoundError extends Error {
  constructor(message = 'Not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}
