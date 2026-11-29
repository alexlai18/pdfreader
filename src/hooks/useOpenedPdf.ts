import { useQuery } from '@tanstack/react-query';
import { useUser } from '../auth/useAuth';
import { api } from '../services/api';
import { openBook } from '../services/pdfService';

export function useOpenedPdf(bookId: string) {
  const user = useUser();
  return useQuery({
    queryKey: ['pdf', user.id, bookId],
    queryFn: () => openBook(`${user.id}:${bookId}`, () => api.getBookSource(user.id, bookId)),
    staleTime: Infinity,
    // pdfService owns the document lifecycle; the query is just a handle to it.
    gcTime: 0,
    retry: false,
  });
}
