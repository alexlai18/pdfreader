import type { Book, BookSort } from '../types/book';

export function lastOpened(book: Book): number {
  return book.progress ? Date.parse(book.progress.lastOpenedAt) : 0;
}

export function sortBooks(books: Book[], sort: BookSort): Book[] {
  const sorted = [...books];
  switch (sort) {
    case 'title':
      return sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    case 'added':
      return sorted.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    case 'recent':
      return sorted.sort(
        (a, b) => lastOpened(b) - lastOpened(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
  }
}

export function filterBooks(books: Book[], query: string): Book[] {
  const q = query.trim().toLowerCase();
  if (!q) return books;
  return books.filter(
    (book) => book.title.toLowerCase().includes(q) || (book.author ?? '').toLowerCase().includes(q),
  );
}

export function recentlyOpened(books: Book[], limit = 6): Book[] {
  return books
    .filter((book) => book.progress && lastOpened(book) > 0)
    .sort((a, b) => lastOpened(b) - lastOpened(a))
    .slice(0, limit);
}
