import { memo, useEffect, useReducer, type CSSProperties } from 'react';
import { RenderSkippedError, type PageRenderer } from '../../services/pageRenderer';
import type { PageWordSource } from '../../services/pdfText/wordSource';
import { markRects, type PageMark } from './pageMarks';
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
  /** Highlights and the live selection on this page. */
  marks?: PageMark[];
  /** Word positions, needed to draw `marks`. */
  words?: PageWordSource;
}

const NO_MARKS: PageMark[] = [];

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
  marks = NO_MARKS,
  words,
}: PdfPageProps) {
  // The renderer's and word source's caches are the source of truth; this only triggers a re-read.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const base = active ? renderer.peek(pageNumber, renderWidth, trimmed) : undefined;
  const sharp = active && upgradeWidth ? renderer.peek(pageNumber, upgradeWidth, trimmed) : undefined;
  const src = sharp ?? base;
  const region = renderer.peekRegion(pageNumber, trimmed);
  const pageWords = words?.peek(pageNumber);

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

  useEffect(() => {
    if (!active || !words || pageWords) return;
    let cancelled = false;
    void words.get(pageNumber).then(() => !cancelled && rerender());
    return () => {
      cancelled = true;
    };
  }, [active, words, pageWords, pageNumber]);

  const image = src ? (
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
  );

  return (
    <div className={`${styles.page} ${styles[side]}`} data-page-number={pageNumber}>
      {region && src ? (
        // Sized to exactly the image's shape, so page coordinates map onto it.
        <div
          className={styles.content}
          style={{ '--ratio': region.width / region.height } as CSSProperties}
          data-region={`${region.x},${region.y},${region.width},${region.height}`}
        >
          {image}
          {pageWords && marks.length > 0 && (
            <div className={styles.marks} aria-hidden>
              {marks.flatMap((mark) =>
                markRects(pageWords, mark.startWord, mark.endWord).map((rect, i) => (
                  <span
                    key={`${mark.id}-${i}`}
                    className={`${styles.mark} ${styles[mark.color]}`}
                    style={{
                      left: `${((rect.x - region.x) / region.width) * 100}%`,
                      top: `${((rect.y - region.y) / region.height) * 100}%`,
                      width: `${(rect.width / region.width) * 100}%`,
                      height: `${(rect.height / region.height) * 100}%`,
                    }}
                  />
                )),
              )}
            </div>
          )}
        </div>
      ) : (
        image
      )}
      <div className={styles.shade} aria-hidden />
    </div>
  );
});
