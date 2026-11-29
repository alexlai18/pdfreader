import { createStore, del, get, set, values } from 'idb-keyval';
import type { Book, ReadingProgress } from '../../types/book';
import { NotFoundError, type LibraryApi } from './types';

// idb-keyval gives each store its own database, which keeps upgrades trivial.
const booksStore = createStore('folio-books', 'books');
const filesStore = createStore('folio-files', 'files');
const coversStore = createStore('folio-covers', 'covers');
const progressStore = createStore('folio-progress', 'progress');

// `format` is optional because books saved before Word support have none.
type StoredBook = Omit<Book, 'coverUrl' | 'progress' | 'format'> & { hasCover: boolean; format?: Book['format'] };

const coverUrls = new Map<string, string>();

async function coverUrlFor(book: StoredBook): Promise<string | null> {
  if (!book.hasCover) return null;
  const cached = coverUrls.get(book.id);
  if (cached) return cached;
  const blob = await get<Blob>(book.id, coversStore);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  coverUrls.set(book.id, url);
  return url;
}

const progressKey = (userId: string, bookId: string) => `${userId}:${bookId}`;

async function hydrate(book: StoredBook): Promise<Book> {
  const [coverUrl, progress] = await Promise.all([
    coverUrlFor(book),
    get<ReadingProgress>(progressKey(book.userId, book.id), progressStore),
  ]);
  return {
    id: book.id,
    userId: book.userId,
    format: book.format ?? 'pdf',
    title: book.title,
    author: book.author,
    pageCount: book.pageCount,
    fileSize: book.fileSize,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
    coverUrl,
    progress: progress ?? null,
  };
}

async function getOwnedBook(userId: string, bookId: string): Promise<StoredBook> {
  const book = await get<StoredBook>(bookId, booksStore);
  if (!book || book.userId !== userId) throw new NotFoundError('Book not found');
  return book;
}

/** Simulates upload progress so the UI behaves as it will against S3. */
async function simulateProgress(onProgress?: (fraction: number) => void) {
  if (!onProgress) return;
  for (let step = 1; step <= 10; step++) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    onProgress(step / 10);
  }
}

export const localApi: LibraryApi = {
  async listBooks(userId) {
    const all = await values<StoredBook>(booksStore);
    return Promise.all(all.filter((book) => book.userId === userId).map(hydrate));
  },

  async getBook(userId, bookId) {
    return hydrate(await getOwnedBook(userId, bookId));
  },

  async createBook(userId, input, onProgress) {
    const now = new Date().toISOString();
    const stored: StoredBook = {
      id: crypto.randomUUID(),
      userId,
      format: input.format,
      title: input.title,
      author: input.author,
      pageCount: input.pageCount,
      fileSize: input.file.size,
      hasCover: Boolean(input.cover),
      createdAt: now,
      updatedAt: now,
    };
    await simulateProgress(onProgress);
    await set(stored.id, input.file, filesStore);
    if (input.cover) await set(stored.id, input.cover, coversStore);
    await set(stored.id, stored, booksStore);
    // Without this, browsers may clear IndexedDB under storage pressure,
    // and in local mode that would delete the whole library.
    void navigator.storage?.persist?.().catch(() => {});
    return hydrate(stored);
  },

  async deleteBook(userId, bookId) {
    await getOwnedBook(userId, bookId);
    await Promise.all([
      del(bookId, booksStore),
      del(bookId, filesStore),
      del(bookId, coversStore),
      del(progressKey(userId, bookId), progressStore),
    ]);
    const url = coverUrls.get(bookId);
    if (url) URL.revokeObjectURL(url);
    coverUrls.delete(bookId);
  },

  async getBookSource(userId, bookId) {
    await getOwnedBook(userId, bookId);
    const file = await get<Blob>(bookId, filesStore);
    if (!file) throw new NotFoundError('PDF file missing');
    return { kind: 'data', data: await file.arrayBuffer() };
  },

  async saveProgress(userId, bookId, currentPage, pageCount) {
    const key = progressKey(userId, bookId);
    const existing = await get<ReadingProgress>(key, progressStore);
    const now = new Date().toISOString();
    const progress: ReadingProgress = {
      bookId,
      currentPage,
      progressPercentage: pageCount > 0 ? Math.min(100, (currentPage / pageCount) * 100) : 0,
      lastOpenedAt: existing?.lastOpenedAt ?? now,
      updatedAt: now,
    };
    await set(key, progress, progressStore);
    return progress;
  },

  async markOpened(userId, bookId) {
    const key = progressKey(userId, bookId);
    const existing = await get<ReadingProgress>(key, progressStore);
    const now = new Date().toISOString();
    await set(
      key,
      existing
        ? { ...existing, lastOpenedAt: now }
        : { bookId, currentPage: 1, progressPercentage: 0, lastOpenedAt: now, updatedAt: now },
      progressStore,
    );
  },
};
