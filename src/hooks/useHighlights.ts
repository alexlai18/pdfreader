import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { loadHighlights, saveHighlights } from '../services/highlightService';
import type { Highlight, HighlightAnchor, HighlightColor } from '../types/highlight';

export interface HighlightsApi {
  highlights: Highlight[];
  add: (anchor: HighlightAnchor, text: string, color: HighlightColor) => void;
  recolor: (id: string, color: HighlightColor) => void;
  remove: (id: string) => void;
}

/** Highlights for one book view, saved on this device. Updates show instantly. */
export function useHighlights(storeKey: string): HighlightsApi {
  const queryClient = useQueryClient();
  const queryKey = ['highlights', storeKey];
  const { data: highlights = [] } = useQuery({ queryKey, queryFn: () => loadHighlights(storeKey), staleTime: Infinity });

  const update = useCallback(
    (change: (current: Highlight[]) => Highlight[]) => {
      const next = change(queryClient.getQueryData<Highlight[]>(['highlights', storeKey]) ?? []);
      queryClient.setQueryData(['highlights', storeKey], next);
      void saveHighlights(storeKey, next);
    },
    [queryClient, storeKey],
  );

  return {
    highlights,
    add: useCallback(
      (anchor, text, color) =>
        update((current) => [
          ...current,
          { id: crypto.randomUUID(), anchor, text, color, createdAt: new Date().toISOString() },
        ]),
      [update],
    ),
    recolor: useCallback(
      (id, color) => update((current) => current.map((h) => (h.id === id ? { ...h, color } : h))),
      [update],
    ),
    remove: useCallback((id) => update((current) => current.filter((h) => h.id !== id)), [update]),
  };
}

export const highlightKeys = {
  pdfPages: (userId: string, bookId: string) => `${userId}:${bookId}:pages`,
  text: (userId: string, bookId: string) => `${userId}:${bookId}:text`,
};
