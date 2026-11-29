import { describe, expect, it } from 'vitest';
import { allBookKeys, bookKeys, MAX_FILE_SIZE, parseBookId, parseUploadRequest } from './books';

const id = '3f1c2b9e-8a7d-4c6b-9e5f-1a2b3c4d5e6f';

describe('book upload validation', () => {
  it('scopes keys to the user', () => {
    expect(bookKeys('user-1', id)).toEqual({
      file: `users/user-1/${id}/book.pdf`,
      cover: `users/user-1/${id}/cover.jpg`,
    });
    expect(bookKeys('user-1', id, 'docx').file).toBe(`users/user-1/${id}/book.docx`);
  });

  it('deletes every key a book could have', () => {
    expect(allBookKeys('u', id)).toHaveLength(3);
  });

  it('rejects ids that are not UUIDs', () => {
    expect(() => parseBookId('../other-user')).toThrow('UUID');
    expect(() => parseBookId(42)).toThrow('UUID');
  });

  it('accepts a valid request', () => {
    expect(parseUploadRequest({ bookId: id, fileSize: 1024, hasCover: true })).toEqual({
      bookId: id,
      fileSize: 1024,
      format: 'pdf',
      hasCover: true,
    });
    expect(parseUploadRequest({ bookId: id, fileSize: 1024, format: 'docx' }).format).toBe('docx');
    expect(() => parseUploadRequest({ bookId: id, fileSize: 1024, format: 'exe' })).toThrow('format');
  });

  it('rejects oversized and invalid sizes', () => {
    expect(() => parseUploadRequest({ bookId: id, fileSize: MAX_FILE_SIZE + 1 })).toThrow('200 MB');
    expect(() => parseUploadRequest({ bookId: id, fileSize: -1 })).toThrow('positive');
  });
});
