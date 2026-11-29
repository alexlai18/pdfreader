import { useEffect, useState, type RefObject } from 'react';

export interface Size {
  width: number;
  height: number;
}

/**
 * Observed element size. Updates after `debounceMs` of quiet so expensive
 * consumers (rebuilding the page-flip book) don't run on every resize frame.
 */
export function useElementSize(ref: RefObject<HTMLElement | null>, debounceMs = 150): Size | null {
  const [size, setSize] = useState<Size | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let first = true;

    const observer = new ResizeObserver(([entry]) => {
      const next = { width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) };
      const apply = () =>
        setSize((prev) => (prev && prev.width === next.width && prev.height === next.height ? prev : next));
      clearTimeout(timer);
      if (first) {
        first = false;
        apply();
      } else {
        timer = setTimeout(apply, debounceMs);
      }
    });
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [ref, debounceMs]);

  return size;
}
