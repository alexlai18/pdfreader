import { useCallback, useState } from 'react';
import type { PageFit } from '../utils/bookLayout';

const FIT_KEY = 'folio.pageFit';
const TRIM_KEY = 'folio.trimMargins';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the choice just won't persist.
  }
}

export interface ReaderPreferences {
  fit: PageFit;
  trim: boolean;
  toggleFit: () => void;
  toggleTrim: () => void;
}

/** Fill-vs-fit and margin trimming, remembered on this device. Both default on. */
export function useReaderPreferences(): ReaderPreferences {
  const [fit, setFit] = useState<PageFit>(() => (read(FIT_KEY) === 'fit' ? 'fit' : 'fill'));
  const [trim, setTrim] = useState(() => read(TRIM_KEY) !== 'off');

  const toggleFit = useCallback(() => {
    setFit((current) => {
      const next = current === 'fill' ? 'fit' : 'fill';
      write(FIT_KEY, next);
      return next;
    });
  }, []);

  const toggleTrim = useCallback(() => {
    setTrim((current) => {
      write(TRIM_KEY, current ? 'off' : 'on');
      return !current;
    });
  }, []);

  return { fit, trim, toggleFit, toggleTrim };
}
