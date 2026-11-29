import { memo, useEffect, useReducer } from 'react';
import { RenderSkippedError, type PageRenderer } from '../../services/pageRenderer';
import styles from './PdfPage.module.scss';

export type PageSide = 'left' | 'right' | 'none';

interface PdfPageProps {
  renderer: PageRenderer;
  pageNumber: number;
  /** Device-pixel width to render at (already quantized). */
  renderWidth: number;
  /** Outside the render window we drop the image to bound decoded-image memory. */
  active: boolean;
  side: PageSide;
}

export const PdfPage = memo(function PdfPage({ renderer, pageNumber, renderWidth, active, side }: PdfPageProps) {
  // The renderer's cache is the source of truth; this only triggers a re-read.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const src = active ? renderer.peek(pageNumber, renderWidth) : undefined;

  useEffect(() => {
    if (!active || src) return;
    let cancelled = false;
    renderer.request(pageNumber, renderWidth).then(
      () => !cancelled && rerender(),
      (error: unknown) => {
        if (!(error instanceof RenderSkippedError)) console.warn(`Page ${pageNumber} failed to render`, error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [active, src, renderer, pageNumber, renderWidth]);

  return (
    <div className={`${styles.page} ${styles[side]}`}>
      {src ? (
        <img className={styles.image} src={src} alt={`Page ${pageNumber}`} draggable={false} decoding="async" />
      ) : (
        <div className={styles.placeholder} aria-hidden>
          <span />
          <span />
          <span />
        </div>
      )}
      <div className={styles.shade} aria-hidden />
    </div>
  );
});
