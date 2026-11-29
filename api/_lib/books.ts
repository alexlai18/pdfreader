import { HttpError } from './http.js';

export const MAX_FILE_SIZE = 200 * 1024 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Keys are derived from the verified user id, never from client input, so a
 * caller can only ever write or delete inside their own folder.
 */
export type BookFormat = 'pdf' | 'docx';

export const CONTENT_TYPES: Record<BookFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function bookKeys(userId: string, bookId: string, format: BookFormat = 'pdf') {
  const prefix = `users/${userId}/${bookId}`;
  return { file: `${prefix}/book.${format}`, cover: `${prefix}/cover.jpg` };
}

/** Every key a book could have used, so deletes don't need to know the format. */
export function allBookKeys(userId: string, bookId: string): string[] {
  return [bookKeys(userId, bookId, 'pdf').file, bookKeys(userId, bookId, 'docx').file, bookKeys(userId, bookId).cover];
}

export function parseBookId(value: unknown): string {
  // Also rules out path tricks like "../" in the key.
  if (typeof value !== 'string' || !UUID.test(value)) throw new HttpError(400, 'bookId must be a UUID');
  return value.toLowerCase();
}

export function parseUploadRequest(body: Record<string, unknown>) {
  const bookId = parseBookId(body.bookId);
  const { fileSize, hasCover } = body;
  const format: BookFormat = body.format === undefined ? 'pdf' : (body.format as BookFormat);
  if (!(format in CONTENT_TYPES)) throw new HttpError(400, 'format must be "pdf" or "docx"');
  if (typeof fileSize !== 'number' || !Number.isInteger(fileSize) || fileSize <= 0) {
    throw new HttpError(400, 'fileSize must be a positive integer');
  }
  if (fileSize > MAX_FILE_SIZE) throw new HttpError(413, 'File is larger than 200 MB');
  return { bookId, fileSize, format, hasCover: hasCover === true };
}
