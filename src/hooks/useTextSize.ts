import { useCallback, useState } from 'react';

const KEY = 'folio.textSize';
export const TEXT_SIZE_MIN = 14;
export const TEXT_SIZE_MAX = 28;
const STEP = 2;
const DEFAULT = 18;

function stored(): number {
  try {
    const value = Number(localStorage.getItem(KEY));
    return value >= TEXT_SIZE_MIN && value <= TEXT_SIZE_MAX ? value : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** Reading text size for Word documents, remembered on this device. */
export function useTextSize() {
  const [size, setSize] = useState(stored);
  const change = useCallback((delta: number) => {
    setSize((current) => {
      const next = Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, current + delta));
      try {
        localStorage.setItem(KEY, String(next));
      } catch {
        // Storage blocked: the size just won't persist.
      }
      return next;
    });
  }, []);
  return {
    size,
    smaller: useCallback(() => change(-STEP), [change]),
    larger: useCallback(() => change(STEP), [change]),
  };
}
