import { describe, expect, it } from 'vitest';
import type { Book } from '../types/book';
import { filterBooks, recentlyOpened, sortBooks } from './libraryService';

function book(id: string, title: string, createdAt: string, lastOpenedAt?: string, author = null): Book {
  return {
    id,
    userId: 'u',
    format: 'pdf',
    title,
    author,
    pageCount: 10,
    fileSize: 1,
    coverUrl: null,
    createdAt,
    updatedAt: createdAt,
    progress: lastOpenedAt
      ? { bookId: id, currentPage: 1, progressPercentage: 10, lastOpenedAt, updatedAt: lastOpenedAt }
      : null,
  };
}

const books = [
  book('a', 'Walden', '2026-01-01', '2026-03-01'),
  book('b', 'atlas', '2026-02-01'),
  book('c', 'Moby Dick', '2026-01-15', '2026-04-01'),
];

describe('libraryService', () => {
  it('sorts by title case-insensitively', () => {
    expect(sortBooks(books, 'title').map((b) => b.id)).toEqual(['b', 'c', 'a']);
  });

  it('sorts by date added, newest first', () => {
    expect(sortBooks(books, 'added').map((b) => b.id)).toEqual(['b', 'c', 'a']);
  });

  it('sorts by recently opened, unopened last', () => {
    expect(sortBooks(books, 'recent').map((b) => b.id)).toEqual(['c', 'a', 'b']);
  });

  it('filters on title', () => {
    expect(filterBooks(books, 'moby').map((b) => b.id)).toEqual(['c']);
  });

  it('only lists opened books as recent', () => {
    expect(recentlyOpened(books).map((b) => b.id)).toEqual(['c', 'a']);
  });
});
