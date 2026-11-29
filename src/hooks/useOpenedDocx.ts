import { useQuery } from '@tanstack/react-query';
import { useUser } from '../auth/useAuth';
import { api } from '../services/api';
import { openDocx } from '../services/docxService';

export function useOpenedDocx(bookId: string) {
  const user = useUser();
  return useQuery({
    queryKey: ['docx', user.id, bookId],
    queryFn: () =>
      openDocx(`${user.id}:${bookId}`, async () => {
        const source = await api.getBookSource(user.id, bookId);
        if (source.kind === 'data') return source.data;
        const response = await fetch(source.url);
        if (!response.ok) throw new Error(`Download failed (${response.status})`);
        return response.arrayBuffer();
      }),
    staleTime: Infinity,
    // docxService owns the cache; the query is just a handle to it.
    gcTime: 0,
    retry: false,
  });
}
