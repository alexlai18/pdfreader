import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { PageFlip, type FlipCorner, type FlipState } from 'page-flip';
import type { BookMode } from '../../utils/bookLayout';
import styles from './PageFlipBook.module.scss';

export interface PageFlipHandle {
  flipNext: () => void;
  flipPrev: () => void;
  turnToPage: (index: number) => void;
  getState: () => FlipState | null;
}

interface PageFlipBookProps {
  pageCount: number;
  pageWidth: number;
  pageHeight: number;
  mode: BookMode;
  /** Read only when the book is (re)built, e.g. after a layout change. */
  startIndex: number;
  renderPage: (index: number) => ReactNode;
  onFlip: (index: number) => void;
  onStateChange?: (state: FlipState) => void;
  ref?: Ref<PageFlipHandle>;
}

/**
 * React wrapper around StPageFlip.
 *
 * page-flip takes ownership of the page elements it is given (moves them into
 * its own DOM and removes its root on destroy), which breaks React's
 * reconciliation if React owns those nodes — the core problem with
 * react-pageflip. Instead we create bare page elements imperatively and render
 * each page's content into them with portals, so React never needs to know
 * where page-flip has put them.
 */
export function PageFlipBook({
  pageCount,
  pageWidth,
  pageHeight,
  mode,
  startIndex,
  renderPage,
  onFlip,
  onStateChange,
  ref,
}: PageFlipBookProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);

  // page-flip has no API for resizing pages or switching orientation in place,
  // so a layout change rebuilds the book from fresh elements.
  const layoutKey = `${mode}:${pageWidth}x${pageHeight}`;
  const pageElements = useMemo(
    () =>
      Array.from({ length: pageCount }, (_, index) => {
        const element = document.createElement('div');
        element.className = styles.sheet;
        element.dataset.layout = layoutKey;
        if (index === 0 || index === pageCount - 1) element.dataset.density = 'hard';
        return element;
      }),
    [pageCount, layoutKey],
  );

  const getStartIndex = useEffectEvent(() => startIndex);
  const handleFlip = useEffectEvent((index: number) => onFlip(index));
  const handleState = useEffectEvent((state: FlipState) => onStateChange?.(state));

  useEffect(() => {
    const container = containerRef.current;
    if (!container || pageElements.length === 0) return;

    // page-flip removes its root element on destroy, so give it a throwaway one.
    const root = document.createElement('div');
    container.appendChild(root);

    const flip = new PageFlip(root, {
      width: pageWidth,
      height: pageHeight,
      size: 'stretch',
      // In stretch mode page-flip goes portrait when the block is narrower than
      // 2 × minWidth. Our container is exactly 1 or 2 pages wide, so 0.75 ×
      // pageWidth makes it pick the orientation we already decided on.
      minWidth: Math.ceil(pageWidth * 0.75),
      maxWidth: pageWidth,
      minHeight: Math.ceil(pageHeight * 0.5),
      maxHeight: pageHeight,
      autoSize: true,
      usePortrait: true,
      showCover: true,
      drawShadow: true,
      maxShadowOpacity: 0.35,
      flippingTime: 700,
      // We handle taps ourselves (left/centre/right zones); only drags,
      // swipes and corner clicks go to page-flip.
      disableFlipByClick: true,
      showPageCorners: true,
      mobileScrollSupport: false,
      swipeDistance: 30,
      startPage: Math.min(Math.max(getStartIndex(), 0), pageElements.length - 1),
    });

    // flipNext/flipPrev work by faking a click near the page edge, and
    // `disableFlipByClick` throws that click away unless it lands on a corner.
    // In portrait the fake "back" click never does, so swipe-right, our left
    // tap zone and ← all silently failed. Lift the setting just for these calls
    // (page-flip's own swipe handler goes through the same instance methods).
    const settings = flip.getSettings();
    const allowProgrammatic =
      (turn: (corner?: FlipCorner) => void) =>
      (corner?: FlipCorner): void => {
        settings.disableFlipByClick = false;
        try {
          turn(corner);
        } finally {
          settings.disableFlipByClick = true;
        }
      };
    flip.flipNext = allowProgrammatic(flip.flipNext.bind(flip));
    flip.flipPrev = allowProgrammatic(flip.flipPrev.bind(flip));

    flip.loadFromHTML(pageElements);
    flip.on('flip', (event) => handleFlip(event.data));
    flip.on('changeState', (event) => handleState(event.data));
    flipRef.current = flip;

    return () => {
      flipRef.current = null;
      flip.destroy();
    };
  }, [pageElements, pageWidth, pageHeight]);

  useImperativeHandle(
    ref,
    () => ({
      flipNext: () => flipRef.current?.flipNext(),
      flipPrev: () => flipRef.current?.flipPrev(),
      turnToPage: (index) => flipRef.current?.turnToPage(index),
      getState: () => flipRef.current?.getState() ?? null,
    }),
    [],
  );

  return (
    <div ref={containerRef} className={styles.container}>
      {pageElements.map((element, index) => createPortal(renderPage(index), element, String(index)))}
    </div>
  );
}
