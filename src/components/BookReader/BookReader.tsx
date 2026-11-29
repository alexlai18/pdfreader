import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { FlipState } from 'page-flip';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { useElementSize } from '../../hooks/useElementSize';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useReaderPreferences } from '../../hooks/useReaderPreferences';
import { PageRenderer } from '../../services/pageRenderer';
import type { BookTrim } from '../../services/pageTrim';
import type { Book } from '../../types/book';
import {
  computeBookLayout,
  contentWidth,
  renderWindow,
  spreadOffset,
  visiblePageIndexes,
  type BookMode,
} from '../../utils/bookLayout';
import { PageFlipBook, type PageFlipHandle } from '../PageFlip/PageFlipBook';
import { PdfPage, type PageSide } from '../PageFlip/PdfPage';
import { ReaderControls } from '../ReaderControls/ReaderControls';
import { MAX_ZOOM, ZOOM_CLOSE_THRESHOLD, ZoomView, type ZoomPage } from '../ZoomView/ZoomView';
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
/** Fraction of the screen at each side that turns the page on tap. */
const TAP_SIDE_ZONE = 0.3;
// Phones get their full 3× density (a phone page is only ~1200 px wide); big
// screens stop at 2×, where 3× would mean huge images for little visible gain.
const MAX_DPR_SINGLE = 3;
const MAX_DPR_SPREAD = 2;
const MAX_RENDER_WIDTH = 2000;
// ~8 MP per page: sharp at 2–3× zoom and well inside iOS's per-canvas limit.
const MAX_ZOOM_RENDER_WIDTH = 2400;
const ZOOM_RENDER_FACTOR = 2.5;
const BUTTON_ZOOM = 2;

interface PinchHandoff {
  startDistance: number;
  startX: number;
  startY: number;
  scale: number;
}

function sideFor(index: number, mode: BookMode): PageSide {
  if (mode !== 'spread') return 'none';
  return index === 0 || index % 2 === 0 ? 'right' : 'left';
}

function touchGeometry(touches: TouchList) {
  const [a, b] = [touches[0], touches[1]];
  return {
    distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
  };
}

export function BookReader({ book, pageCount, aspectRatio, renderer, initialPage, onPageChange }: BookReaderProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlipHandle>(null);
  const zoomRef = useRef<ReactZoomPanPinchRef>(null);
  const tapStart = useRef<{ x: number; y: number; time: number } | null>(null);
  const pointersDown = useRef(0);
  const suppressTap = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdingControls = useRef(false);
  const pinch = useRef<PinchHandoff | null>(null);
  const zoomOpen = useRef(false);
  const pendingZoom = useRef<{ scale: number; x: number; y: number } | null>(null);

  const [pageIndex, setPageIndex] = useState(() => Math.min(Math.max(initialPage - 1, 0), pageCount - 1));
  const [controlsVisible, setControlsVisible] = useState(true);
  const [zoomPages, setZoomPages] = useState<ZoomPage[] | null>(null);

  const prefs = useReaderPreferences();
  const [bookTrim, setBookTrim] = useState<{ renderer: PageRenderer; trim: BookTrim | null } | null>(null);
  // Only use a result computed for this book (the renderer is per document).
  const trim = prefs.trim && bookTrim?.renderer === renderer ? bookTrim.trim : null;
  const pageAspect = trim ? trim.aspectRatio : aspectRatio;

  useEffect(() => {
    if (!prefs.trim) return;
    let cancelled = false;
    void renderer.getBookTrim().then((result) => {
      if (!cancelled) setBookTrim({ renderer, trim: result });
    });
    return () => {
      cancelled = true;
    };
  }, [prefs.trim, renderer]);

  const size = useElementSize(stageRef);
  const layout = size ? computeBookLayout(size.width, size.height, pageAspect, prefs.fit) : null;
  const fullscreen = useFullscreen(rootRef);

  const maxDpr = layout?.mode === 'spread' ? MAX_DPR_SPREAD : MAX_DPR_SINGLE;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  // Render at the size the PDF is actually drawn, not the (possibly larger) paper.
  const drawnWidth = layout ? contentWidth(layout, pageAspect) : 0;
  const renderWidth = layout ? Math.min(MAX_RENDER_WIDTH, PageRenderer.quantizeWidth(drawnWidth * dpr)) : 0;
  const sharpWidth = layout
    ? Math.min(MAX_ZOOM_RENDER_WIDTH, PageRenderer.quantizeWidth(drawnWidth * dpr * ZOOM_RENDER_FACTOR))
    : 0;

  useEffect(() => {
    renderer.setFocus(pageIndex + 1);
  }, [renderer, pageIndex]);

  // Native listeners and zoom entry points read these without re-subscribing.
  const latest = useRef({ layout, pageIndex });
  useEffect(() => {
    latest.current = { layout, pageIndex };
  });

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

  // ---- Zoom -----------------------------------------------------------------

  /** Snapshot where the visible pages are on screen, then open the overlay over them. */
  const openZoom = useCallback((): boolean => {
    const stage = stageRef.current;
    const root = rootRef.current;
    const { layout, pageIndex } = latest.current;
    if (!stage || !root || !layout || zoomOpen.current) return false;

    const origin = root.getBoundingClientRect();
    const visible = new Set(visiblePageIndexes(pageIndex, pageCount, layout.mode).map((i) => i + 1));
    const pages: ZoomPage[] = [];
    stage.querySelectorAll<HTMLElement>('[data-page-number]').forEach((element) => {
      const pageNumber = Number(element.dataset.pageNumber);
      const rect = element.getBoundingClientRect();
      if (!visible.has(pageNumber) || rect.width === 0) return;
      pages.push({
        pageNumber,
        side: sideFor(pageNumber - 1, layout.mode),
        rect: { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height },
      });
    });
    if (pages.length === 0) return false;

    zoomOpen.current = true;
    hideControls();
    setZoomPages(pages);
    return true;
  }, [hideControls, pageCount]);

  const closeZoom = useCallback(() => {
    zoomOpen.current = false;
    pinch.current = null;
    pendingZoom.current = null;
    setZoomPages(null);
  }, []);

  const requestCloseZoom = useCallback(() => {
    const zoom = zoomRef.current;
    // Animating back to 1 first makes the exit seamless; ZoomView closes itself at 1.
    if (zoom && zoom.state.scale > 1.001) void zoom.resetTransform(250);
    else closeZoom();
  }, [closeZoom]);

  /** Desktop entry points (button, keyboard, trackpad pinch) zoom towards a point. */
  const zoomAt = useCallback(
    (scale: number, x: number, y: number) => {
      if (zoomOpen.current) {
        void zoomRef.current?.zoomToPoint(scale, x, y, 250);
        return;
      }
      pendingZoom.current = { scale, x, y };
      if (!openZoom()) pendingZoom.current = null;
    },
    [openZoom],
  );

  const onZoomReady = useCallback((ref: ReactZoomPanPinchRef) => {
    const pending = pendingZoom.current;
    pendingZoom.current = null;
    if (pending) void ref.zoomToPoint(pending.scale, pending.x, pending.y, 250);
  }, []);

  const zoomToCentre = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) zoomAt(BUTTON_ZOOM, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }, [zoomAt]);

  /**
   * Two-finger handoff. page-flip listens for touches on the book and on
   * window, so we intercept in the capture phase: the second finger is never
   * seen by page-flip, and until the fingers lift we drive the zoom overlay
   * ourselves (touches stay bound to the element they started on, so the
   * overlay can't pick up a gesture that began on the book).
   */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length < 2 || zoomOpen.current) return;
      // Mid page-drag: let the turn finish rather than freezing it half-folded.
      if (flipRef.current?.getState() === 'user_fold') return;
      event.stopPropagation();
      event.preventDefault();
      const { distance, x, y } = touchGeometry(event.touches);
      if (!openZoom()) return;
      pinch.current = { startDistance: Math.max(distance, 1), startX: x, startY: y, scale: 1 };
    };

    const onTouchMove = (event: TouchEvent) => {
      const gesture = pinch.current;
      if (!gesture) return;
      event.stopPropagation();
      event.preventDefault();
      if (event.touches.length < 2) return;
      const { distance, x, y } = touchGeometry(event.touches);
      const scale = Math.min(MAX_ZOOM, Math.max(1, distance / gesture.startDistance));
      gesture.scale = scale;
      // Keep the content point that started under the fingers' midpoint under it.
      void zoomRef.current?.setTransform(x - scale * gesture.startX, y - scale * gesture.startY, scale, 0);
    };

    const onTouchEnd = (event: TouchEvent) => {
      const gesture = pinch.current;
      if (!gesture) return;
      event.stopPropagation();
      if (event.touches.length >= 2) return;
      pinch.current = null;
      if (gesture.scale < ZOOM_CLOSE_THRESHOLD) closeZoom();
    };

    const onWheel = (event: WheelEvent) => {
      // Trackpad pinch arrives as ctrl+wheel in Chromium and Firefox.
      if (!event.ctrlKey || zoomOpen.current || event.deltaY >= 0) return;
      event.preventDefault();
      zoomAt(1.25, event.clientX, event.clientY);
    };

    // iOS Safari's own pinch gesture would otherwise try to zoom the whole app.
    const preventGesture = (event: Event) => event.preventDefault();

    stage.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    window.addEventListener('touchend', onTouchEnd, { capture: true });
    window.addEventListener('touchcancel', onTouchEnd, { capture: true });
    stage.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('gesturestart', preventGesture);
    return () => {
      stage.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('touchmove', onTouchMove, { capture: true });
      window.removeEventListener('touchend', onTouchEnd, { capture: true });
      window.removeEventListener('touchcancel', onTouchEnd, { capture: true });
      stage.removeEventListener('wheel', onWheel);
      document.removeEventListener('gesturestart', preventGesture);
    };
  }, [closeZoom, openZoom, zoomAt]);

  // ---- Page turning -----------------------------------------------------------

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
      if (zoomOpen.current) {
        if (event.key === 'Escape') requestCloseZoom();
        return;
      }
      if (['ArrowRight', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault();
        flipRef.current?.flipNext();
      } else if (['ArrowLeft', 'PageUp'].includes(event.key)) {
        event.preventDefault();
        flipRef.current?.flipPrev();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomToCentre();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestCloseZoom, zoomToCentre]);

  const onPointerDown = (event: PointerEvent) => {
    pointersDown.current += 1;
    // A second finger makes this a pinch, never a tap.
    if (pointersDown.current > 1) suppressTap.current = true;
    tapStart.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  };

  const onPointerUp = (event: PointerEvent) => {
    pointersDown.current = Math.max(0, pointersDown.current - 1);
    const start = tapStart.current;
    tapStart.current = null;
    if (suppressTap.current) {
      if (pointersDown.current === 0) suppressTap.current = false;
      return;
    }
    if (!start || zoomOpen.current) return;
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (moved > TAP_SLOP_PX || event.timeStamp - start.time > TAP_MAX_MS) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = (event.clientX - bounds.left) / bounds.width;
    // On touch screens going back is a swipe, so a stray tap near the left
    // edge doesn't jump backwards; only the right side turns forward.
    const backZone = event.pointerType === 'touch' ? 0 : TAP_SIDE_ZONE;
    // Pointer events fire before page-flip's mouse/touch handlers; waiting a
    // tick lets us see whether it already started a corner flip for this click.
    setTimeout(() => {
      const state = flipRef.current?.getState();
      if (state && state !== 'read') return;
      if (relativeX < backZone) flipRef.current?.flipPrev();
      else if (relativeX > 1 - TAP_SIDE_ZONE) flipRef.current?.flipNext();
      else if (controlsVisible) hideControls();
      else showControls();
    }, 0);
  };

  const onPointerCancel = () => {
    pointersDown.current = Math.max(0, pointersDown.current - 1);
    tapStart.current = null;
    if (pointersDown.current === 0) suppressTap.current = false;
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
    return (
      <PdfPage
        renderer={renderer}
        pageNumber={index + 1}
        renderWidth={renderWidth}
        active={index >= first && index <= last}
        trimmed={trim !== null}
        side={sideFor(index, layout.mode)}
      />
    );
  };

  const visible = layout ? visiblePageIndexes(pageIndex, pageCount, layout.mode) : [];
  const offset = layout ? spreadOffset(pageIndex, pageCount, layout.mode, layout.pageWidth) : 0;

  return (
    <div ref={rootRef} className={styles.reader}>
      <div
        ref={stageRef}
        className={`${styles.stage} ${prefs.fit === 'fill' ? styles.fill : ''}`}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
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

      {zoomPages && (
        <ZoomView
          pages={zoomPages}
          renderer={renderer}
          renderWidth={renderWidth}
          sharpWidth={sharpWidth}
          trimmed={trim !== null}
          zoomRef={zoomRef}
          onReady={onZoomReady}
          onClose={closeZoom}
        />
      )}

      <ReaderControls
        visible={controlsVisible && !zoomPages}
        title={book.title}
        author={book.author}
        pageIndex={visible[0] ?? pageIndex}
        pageCount={pageCount}
        mode={layout?.mode ?? 'single'}
        onSeek={onSeek}
        onZoom={zoomToCentre}
        prefs={prefs}
        onHoldChange={onHoldChange}
        fullscreen={fullscreen}
      />
    </div>
  );
}
