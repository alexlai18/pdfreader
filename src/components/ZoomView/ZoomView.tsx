import { useRef, type RefObject } from 'react';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { X } from 'lucide-react';
import type { PageRenderer } from '../../services/pageRenderer';
import { PdfPage, type PageSide } from '../PageFlip/PdfPage';
import styles from './ZoomView.module.scss';

export interface ZoomPage {
  pageNumber: number;
  side: PageSide;
  /** Where the page sat on screen when zoom opened, so scale 1 matches the book exactly. */
  rect: { left: number; top: number; width: number; height: number };
}

export const MAX_ZOOM = 5;
/** Below this the gesture counts as "not really zoomed" and the view closes. */
export const ZOOM_CLOSE_THRESHOLD = 1.05;

interface ZoomViewProps {
  pages: ZoomPage[];
  renderer: PageRenderer;
  renderWidth: number;
  sharpWidth: number;
  trimmed: boolean;
  zoomRef: RefObject<ReactZoomPanPinchRef | null>;
  onReady: (ref: ReactZoomPanPinchRef) => void;
  onClose: () => void;
}

/**
 * Pan/zoom overlay for the visible page(s). page-flip owns every touch on the
 * book, so zooming happens here instead, on a copy laid out exactly where the
 * pages were — opening and closing at scale 1 are visually seamless.
 */
export function ZoomView({
  pages,
  renderer,
  renderWidth,
  sharpWidth,
  trimmed,
  zoomRef,
  onReady,
  onClose,
}: ZoomViewProps) {
  // Opening starts at scale 1, so only a return to 1 after zooming means "close".
  const hasZoomed = useRef(false);

  return (
    <div className={styles.overlay}>
      <TransformWrapper
        ref={zoomRef}
        minScale={1}
        maxScale={MAX_ZOOM}
        limitToBounds
        doubleClick={{ mode: 'reset', animationTime: 250 }}
        onInit={onReady}
        onTransform={(_ref, { scale }) => {
          if (scale > ZOOM_CLOSE_THRESHOLD) hasZoomed.current = true;
          else if (hasZoomed.current && scale <= 1.001) onClose();
        }}
      >
        <TransformComponent wrapperClass={styles.wrapper} contentClass={styles.content}>
          {pages.map((page) => (
            <div
              key={page.pageNumber}
              className={styles.sheet}
              style={{
                left: page.rect.left,
                top: page.rect.top,
                width: page.rect.width,
                height: page.rect.height,
              }}
            >
              <PdfPage
                renderer={renderer}
                pageNumber={page.pageNumber}
                renderWidth={renderWidth}
                upgradeWidth={sharpWidth}
                active
                trimmed={trimmed}
                side={page.side}
              />
            </div>
          ))}
        </TransformComponent>
      </TransformWrapper>

      <button
        type="button"
        className={styles.close}
        aria-label="Close zoom"
        onClick={() => {
          const ref = zoomRef.current;
          if (ref && ref.state.scale > 1.001) void ref.resetTransform(250);
          else onClose();
        }}
      >
        <X size={20} aria-hidden />
      </button>
    </div>
  );
}
