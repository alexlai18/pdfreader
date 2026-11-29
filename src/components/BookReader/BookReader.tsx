import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { FlipState } from 'page-flip';
import { useElementSize } from '../../hooks/useElementSize';
import { useFullscreen } from '../../hooks/useFullscreen';
import { PageRenderer } from '../../services/pageRenderer';
import type { Book } from '../../types/book';
import { computeBookLayout, renderWindow, spreadOffset, visiblePageIndexes } from '../../utils/bookLayout';
import { PageFlipBook, type PageFlipHandle } from '../PageFlip/PageFlipBook';
import { PdfPage, type PageSide } from '../PageFlip/PdfPage';
import { ReaderControls } from '../ReaderControls/ReaderControls';
import styles from './BookReader.module.scss';

interface BookReaderProps {
  book: Book;
  pageCount: number;
  aspectRatio: number;
  renderer: PageRenderer;
  initialPage: number;
  onPageChange: (page: number) => void;
}

const CONTROLS_TIMEOUT_MS = 3000;
const TAP_SLOP_PX = 10;
const TAP_MAX_MS = 400;
// Retina is plenty for page images; DPR 3 phones would triple memory for little gain.
const MAX_DPR = 2;
const MAX_RENDER_WIDTH = 2000;

export function BookReader({ book, pageCount, aspectRatio, renderer, initialPage, onPageChange }: BookReaderProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlipHandle>(null);
  const tapStart = useRef<{ x: number; y: number; time: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdingControls = useRef(false);

  const [pageIndex, setPageIndex] = useState(() => Math.min(Math.max(initialPage - 1, 0), pageCount - 1));
  const [controlsVisible, setControlsVisible] = useState(true);

  const size = useElementSize(stageRef);
  const layout = size ? computeBookLayout(size.width, size.height, aspectRatio) : null;
  const fullscreen = useFullscreen(rootRef);

  const renderWidth = layout
    ? Math.min(
        MAX_RENDER_WIDTH,
        PageRenderer.quantizeWidth(layout.pageWidth * Math.min(window.devicePixelRatio || 1, MAX_DPR)),
      )
    : 0;

  useEffect(() => {
    renderer.setFocus(pageIndex + 1);
  }, [renderer, pageIndex]);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!holdingControls.current) setControlsVisible(false);
    }, CONTROLS_TIMEOUT_MS);
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  const hideControls = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setControlsVisible(false);
  }, []);

  useEffect(() => {
    scheduleHide();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [scheduleHide]);

  const onFlip = useCallback(
    (index: number) => {
      setPageIndex(index);
      onPageChange(index + 1);
    },
    [onPageChange],
  );

  const onFlipState = useCallback(
    (state: FlipState) => {
      if (state === 'flipping' || state === 'user_fold') hideControls();
    },
    [hideControls],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (['ArrowRight', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault();
        flipRef.current?.flipNext();
      } else if (['ArrowLeft', 'PageUp'].includes(event.key)) {
        event.preventDefault();
        flipRef.current?.flipPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onPointerDown = (event: PointerEvent) => {
    tapStart.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  };

  const onPointerUp = (event: PointerEvent) => {
    const start = tapStart.current;
    tapStart.current = null;
    if (!start) return;
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (moved > TAP_SLOP_PX || event.timeStamp - start.time > TAP_MAX_MS) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = (event.clientX - bounds.left) / bounds.width;
    // Pointer events fire before page-flip's mouse/touch handlers; waiting a
    // tick lets us see whether it already started a corner flip for this click.
    setTimeout(() => {
      const state = flipRef.current?.getState();
      if (state && state !== 'read') return;
      if (relativeX < 0.3) flipRef.current?.flipPrev();
      else if (relativeX > 0.7) flipRef.current?.flipNext();
      else if (controlsVisible) hideControls();
      else showControls();
    }, 0);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && !tapStart.current && !controlsVisible) showControls();
  };

  const onSeek = useCallback((index: number) => {
    flipRef.current?.turnToPage(index);
  }, []);

  const onHoldChange = useCallback(
    (holding: boolean) => {
      holdingControls.current = holding;
      if (!holding) scheduleHide();
    },
    [scheduleHide],
  );

  const renderPage = (index: number) => {
    if (!layout) return null;
    const [first, last] = renderWindow(pageIndex, pageCount, layout.mode);
    let side: PageSide = 'none';
    if (layout.mode === 'spread') side = index === 0 || index % 2 === 0 ? 'right' : 'left';
    return (
      <PdfPage
        renderer={renderer}
        pageNumber={index + 1}
        renderWidth={renderWidth}
        active={index >= first && index <= last}
        side={side}
      />
    );
  };

  const visible = layout ? visiblePageIndexes(pageIndex, pageCount, layout.mode) : [];
  const offset = layout ? spreadOffset(pageIndex, pageCount, layout.mode, layout.pageWidth) : 0;

  return (
    <div ref={rootRef} className={styles.reader}>
      <div
        ref={stageRef}
        className={styles.stage}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerMove={onPointerMove}
      >
        {layout && (
          <div
            className={styles.book}
            style={{
              width: layout.mode === 'spread' ? layout.pageWidth * 2 : layout.pageWidth,
              height: layout.pageHeight,
              transform: `translateX(${offset}px)`,
            }}
          >
            <PageFlipBook
              ref={flipRef}
              pageCount={pageCount}
              pageWidth={layout.pageWidth}
              pageHeight={layout.pageHeight}
              mode={layout.mode}
              startIndex={pageIndex}
              renderPage={renderPage}
              onFlip={onFlip}
              onStateChange={onFlipState}
            />
          </div>
        )}
      </div>

      <ReaderControls
        visible={controlsVisible}
        title={book.title}
        author={book.author}
        pageIndex={visible[0] ?? pageIndex}
        pageCount={pageCount}
        mode={layout?.mode ?? 'single'}
        onSeek={onSeek}
        onHoldChange={onHoldChange}
        fullscreen={fullscreen}
      />
    </div>
  );
}
