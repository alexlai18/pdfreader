import { memo, useEffect, useReducer } from 'react';
import { RenderSkippedError, type PageRenderer } from '../../services/pageRenderer';
import styles from './PdfPage.module.scss';

export type PageSide = 'left' | 'right' | 'none';

interface PdfPageProps {
  renderer: PageRenderer;
  pageNumber: number;
  /** Device-pixel width to render at (already quantized). */
  renderWidth: number;
  /**
   * Optional sharper width (zoom view). The `renderWidth` image shows straight
   * away and is swapped for this one once rendered.
   */
  upgradeWidth?: number;
  /** Outside the render window we drop the image to bound decoded-image memory. */
  active: boolean;
  /** Crop the page's margins to the book-wide trim. */
  trimmed: boolean;
  side: PageSide;
}

function logFailure(pageNumber: number) {
  return (error: unknown) => {
    if (!(error instanceof RenderSkippedError)) console.warn(`Page ${pageNumber} failed to render`, error);
  };
}

export const PdfPage = memo(function PdfPage({
  renderer,
  pageNumber,
  renderWidth,
  upgradeWidth,
  active,
  trimmed,
  side,
}: PdfPageProps) {
  // The renderer's cache is the source of truth; this only triggers a re-read.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const base = active ? renderer.peek(pageNumber, renderWidth, trimmed) : undefined;
  const sharp = active && upgradeWidth ? renderer.peek(pageNumber, upgradeWidth, trimmed) : undefined;
  const src = sharp ?? base;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const done = () => !cancelled && rerender();
    if (!base && !sharp) renderer.request(pageNumber, renderWidth, trimmed).then(done, logFailure(pageNumber));
    if (upgradeWidth && !sharp) {
      renderer.request(pageNumber, upgradeWidth, trimmed).then(done, logFailure(pageNumber));
    }
    return () => {
      cancelled = true;
    };
  }, [active, base, sharp, renderer, pageNumber, renderWidth, upgradeWidth, trimmed]);

  return (
    <div className={`${styles.page} ${styles[side]}`} data-page-number={pageNumber}>
      {src ? (
        <img
          key={src === sharp ? 'sharp' : 'base'}
          className={`${styles.image} ${src === sharp && base ? styles.noFade : ''}`}
          src={src}
          alt={`Page ${pageNumber}`}
          draggable={false}
          decoding="async"
        />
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
