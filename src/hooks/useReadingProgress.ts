import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useUser } from '../auth/useAuth';
import { api } from '../services/api';
import { bookKeys } from './useLibrary';

const SAVE_DELAY_MS = 1000;

/**
 * Debounces progress writes while reading, and flushes on unmount and when
 * the tab is hidden (iOS may kill a backgrounded PWA without further notice).
 */
export function useReadingProgress(bookId: string, pageCount: number) {
  const user = useUser();
  const queryClient = useQueryClient();
  const pending = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const page = pending.current;
    if (page === null) return;
    pending.current = null;
    void api.saveProgress(user.id, bookId, page, pageCount).then(() => {
      void queryClient.invalidateQueries({ queryKey: bookKeys.all(user.id) });
    });
  }, [bookId, pageCount, queryClient, user.id]);

  const reportPage = useCallback(
    (page: number) => {
      pending.current = page;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  useEffect(() => {
    void api.markOpened(user.id, bookId).then(() => {
      void queryClient.invalidateQueries({ queryKey: bookKeys.all(user.id) });
    });
  }, [bookId, queryClient, user.id]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  return reportPage;
}
