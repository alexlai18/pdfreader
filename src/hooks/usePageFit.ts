import { useCallback, useState } from 'react';
import type { PageFit } from '../utils/bookLayout';

const STORAGE_KEY = 'folio.pageFit';

function readStored(): PageFit {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'fit' ? 'fit' : 'fill';
  } catch {
    return 'fill';
  }
}

/** Fill-screen vs fit-page, remembered on this device. */
export function usePageFit() {
  const [fit, setFit] = useState<PageFit>(readStored);
  const toggle = useCallback(() => {
    setFit((current) => {
      const next = current === 'fill' ? 'fit' : 'fill';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Private mode or blocked storage: the choice just won't persist.
      }
      return next;
    });
  }, []);
  return { fit, toggle };
}
