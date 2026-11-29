import { config } from '../../config';
import type { Book, BookFormat, ReadingProgress } from '../../types/book';
import { supabase } from '../supabaseClient';
import { callApi, putWithProgress } from './http';
import { NotFoundError, type LibraryApi } from './types';

interface ProgressRow {
  current_page: number;
  progress_percentage: number | string;
  last_opened_at: string;
  updated_at: string;
}

interface BookRow {
  id: string;
  user_id: string;
  format: BookFormat;
  title: string;
  author: string | null;
  s3_key: string;
  cover_key: string | null;
  page_count: number;
  file_size: number;
  created_at: string;
  updated_at: string;
  reading_progress: ProgressRow[] | null;
}

/** Matches the response of /api/upload-url. */
interface UploadTarget {
  key: string;
  url: string;
  headers: Record<string, string>;
}
interface UploadUrls {
  file: UploadTarget;
  cover: UploadTarget | null;
}

const BOOK_COLUMNS =
  'id, user_id, format, title, author, s3_key, cover_key, page_count, file_size, created_at, updated_at, ' +
  'reading_progress (current_page, progress_percentage, last_opened_at, updated_at)';

const cdnUrl = (key: string) => `${config.cdnUrl}/${key}`;

function toProgress(bookId: string, row: ProgressRow): ReadingProgress {
  return {
    bookId,
    currentPage: row.current_page,
    // Postgres numeric comes back as a string.
    progressPercentage: Number(row.progress_percentage),
    lastOpenedAt: row.last_opened_at,
    updatedAt: row.updated_at,
  };
}

function toBook(row: BookRow): Book {
  const progress = row.reading_progress?.[0];
  return {
    id: row.id,
    userId: row.user_id,
    format: row.format,
    title: row.title,
    author: row.author,
    pageCount: row.page_count,
    fileSize: row.file_size,
    coverUrl: row.cover_key ? cdnUrl(row.cover_key) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    progress: progress ? toProgress(row.id, progress) : null,
  };
}

async function fetchBookRow(bookId: string): Promise<BookRow> {
  const { data, error } = await supabase.from('books').select(BOOK_COLUMNS).eq('id', bookId).maybeSingle();
  if (error) throw error;
  // Row-level security hides other users' books, so "not yours" also lands here.
  if (!data) throw new NotFoundError('Book not found');
  return data as unknown as BookRow;
}

function percentFor(currentPage: number, pageCount: number) {
  return pageCount > 0 ? Math.min(100, Math.round((currentPage / pageCount) * 10000) / 100) : 0;
}

// Upload progress is reported for the book file only; the cover is tiny.
const FILE_SHARE = 0.97;

export const cloudApi: LibraryApi = {
  async listBooks() {
    const { data, error } = await supabase.from('books').select(BOOK_COLUMNS).order('created_at');
    if (error) throw error;
    return (data as unknown as BookRow[]).map(toBook);
  },

  async getBook(_userId, bookId) {
    return toBook(await fetchBookRow(bookId));
  },

  async createBook(userId, input, onProgress) {
    // The id is chosen up front so the S3 keys can include it.
    const bookId = crypto.randomUUID();
    const targets = await callApi<UploadUrls>('/api/upload-url', {
      bookId,
      fileSize: input.file.size,
      format: input.format,
      hasCover: Boolean(input.cover),
    });

    try {
      await putWithProgress(targets.file.url, input.file, targets.file.headers, (f) => onProgress?.(f * FILE_SHARE));
      if (input.cover && targets.cover) {
        await putWithProgress(targets.cover.url, input.cover, targets.cover.headers);
      }

      const { data, error } = await supabase
        .from('books')
        .insert({
          id: bookId,
          user_id: userId,
          format: input.format,
          title: input.title,
          author: input.author,
          s3_key: targets.file.key,
          cover_key: input.cover && targets.cover ? targets.cover.key : null,
          page_count: input.pageCount,
          file_size: input.file.size,
        })
        .select(BOOK_COLUMNS)
        .single();
      if (error) throw error;
      onProgress?.(1);
      return toBook(data as unknown as BookRow);
    } catch (error) {
      // Don't leave orphaned files in S3 if any step failed.
      void callApi('/api/delete-book', { bookId }).catch(() => {});
      throw error;
    }
  },

  async deleteBook(_userId, bookId) {
    const { error } = await supabase.from('books').delete().eq('id', bookId);
    if (error) throw error;
    // Best-effort: a leftover file costs fractions of a cent, a stuck delete is worse.
    await callApi('/api/delete-book', { bookId }).catch((err: unknown) => {
      console.warn('Book removed but its files could not be deleted from S3', err);
    });
  },

  async getBookSource(_userId, bookId) {
    const row = await fetchBookRow(bookId);
    // A stable CDN URL lets the browser and CloudFront cache the PDF, and
    // PDF.js fetches it in ranges so large books open without a full download.
    return { kind: 'url', url: cdnUrl(row.s3_key) };
  },

  async saveProgress(userId, bookId, currentPage, pageCount) {
    const { data, error } = await supabase
      .from('reading_progress')
      .upsert(
        {
          user_id: userId,
          book_id: bookId,
          current_page: currentPage,
          progress_percentage: percentFor(currentPage, pageCount),
        },
        { onConflict: 'user_id,book_id' },
      )
      .select('current_page, progress_percentage, last_opened_at, updated_at')
      .single();
    if (error) throw error;
    return toProgress(bookId, data as ProgressRow);
  },

  async markOpened(userId, bookId) {
    const { error } = await supabase
      .from('reading_progress')
      .upsert(
        { user_id: userId, book_id: bookId, last_opened_at: new Date().toISOString() },
        { onConflict: 'user_id,book_id' },
      );
    if (error) throw error;
  },
};
