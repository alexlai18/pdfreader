import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '../auth/useAuth';
import { api } from '../services/api';
import type { Book, NewBookInput } from '../types/book';

export const bookKeys = {
  all: (userId: string) => ['books', userId] as const,
  detail: (userId: string, bookId: string) => ['books', userId, bookId] as const,
};

export function useBooks() {
  const user = useUser();
  return useQuery({ queryKey: bookKeys.all(user.id), queryFn: () => api.listBooks(user.id) });
}

export function useBook(bookId: string) {
  const user = useUser();
  return useQuery({
    queryKey: bookKeys.detail(user.id, bookId),
    queryFn: () => api.getBook(user.id, bookId),
  });
}

export function useUploadBook() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, onProgress }: { input: NewBookInput; onProgress?: (fraction: number) => void }) =>
      api.createBook(user.id, input, onProgress),
    onSuccess: (book) => {
      queryClient.setQueryData<Book[]>(bookKeys.all(user.id), (books) => (books ? [...books, book] : books));
    },
  });
}

export function useDeleteBook() {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookId: string) => api.deleteBook(user.id, bookId),
    onSuccess: (_data, bookId) => {
      // Dynamic so the library screen doesn't pull pdf.js into its bundle.
      void import('../services/pdfService').then(({ closeBook }) => closeBook(`${user.id}:${bookId}`));
      void import('../services/docxService').then(({ closeDocx }) => closeDocx(`${user.id}:${bookId}`));
      void import('../services/pdfText/extract').then(({ forgetPdfText }) => forgetPdfText(`${user.id}:${bookId}`));
      void import('../services/highlightService').then(({ forgetHighlights }) =>
        forgetHighlights([`${user.id}:${bookId}:pages`, `${user.id}:${bookId}:text`]),
      );
      queryClient.setQueryData<Book[]>(bookKeys.all(user.id), (books) => books?.filter((b) => b.id !== bookId));
      queryClient.removeQueries({ queryKey: bookKeys.detail(user.id, bookId) });
    },
  });
}
