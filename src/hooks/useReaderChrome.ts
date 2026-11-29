import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { PageFlipHandle } from '../components/PageFlip/PageFlipBook';

const CONTROLS_TIMEOUT_MS = 3000;
const TAP_SLOP_PX = 10;
const TAP_MAX_MS = 400;
/** Fraction of the screen at each side that turns the page on tap. */
const TAP_SIDE_ZONE = 0.2;

export interface ControlsVisibility {
  visible: boolean;
  show: () => void;
  hide: () => void;
  toggle: () => void;
  /** While the pointer or focus is on the controls they stay up. */
  onHoldChange: (holding: boolean) => void;
}

/** Reader controls that appear on demand and fade after a few seconds. */
export function useControlsVisibility(): ControlsVisibility {
  const [visible, setVisible] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holding = useRef(false);

  const scheduleHide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!holding.current) setVisible(false);
    }, CONTROLS_TIMEOUT_MS);
  }, []);

  const show = useCallback(() => {
    setVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setVisible(false);
  }, []);

  const toggle = useCallback(() => {
    setVisible((current) => {
      if (current) {
        if (timer.current) clearTimeout(timer.current);
        return false;
      }
      scheduleHide();
      return true;
    });
  }, [scheduleHide]);

  const onHoldChange = useCallback(
    (next: boolean) => {
      holding.current = next;
      if (!next) scheduleHide();
    },
    [scheduleHide],
  );

  useEffect(() => {
    scheduleHide();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [scheduleHide]);

  return { visible, show, hide, toggle, onHoldChange };
}

interface TapZoneOptions {
  flipRef: RefObject<PageFlipHandle | null>;
  controls: ControlsVisibility;
  /** e.g. while a zoom view is open over the book. */
  isBlocked?: () => boolean;
  /** Runs first; return true to use the tap (closing a selection, opening a highlight). */
  onTap?: (x: number, y: number) => boolean;
}

/**
 * Taps on the reading area: right fifth → next page, left fifth → previous
 * page, anywhere else toggles the controls. Drags and multi-finger touches
 * are never taps.
 */
export function useTapZones({ flipRef, controls, isBlocked, onTap }: TapZoneOptions) {
  const start = useRef<{ x: number; y: number; time: number } | null>(null);
  const pointersDown = useRef(0);
  const suppress = useRef(false);

  const onPointerDown = (event: PointerEvent) => {
    pointersDown.current += 1;
    // A second finger makes this a pinch, never a tap.
    if (pointersDown.current > 1) suppress.current = true;
    start.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  };

  const onPointerUp = (event: PointerEvent) => {
    pointersDown.current = Math.max(0, pointersDown.current - 1);
    const tap = start.current;
    start.current = null;
    if (suppress.current) {
      if (pointersDown.current === 0) suppress.current = false;
      return;
    }
    if (!tap || isBlocked?.()) return;
    const moved = Math.hypot(event.clientX - tap.x, event.clientY - tap.y);
    if (moved > TAP_SLOP_PX || event.timeStamp - tap.time > TAP_MAX_MS) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = (event.clientX - bounds.left) / bounds.width;
    const { clientX, clientY } = event;
    // Pointer events fire before page-flip's mouse/touch handlers; waiting a
    // tick lets us see whether it already started a corner flip for this click.
    setTimeout(() => {
      const state = flipRef.current?.getState();
      if (state && state !== 'read') return;
      if (onTap?.(clientX, clientY)) return;
      if (relativeX < TAP_SIDE_ZONE) flipRef.current?.flipPrev();
      else if (relativeX > 1 - TAP_SIDE_ZONE) flipRef.current?.flipNext();
      else controls.toggle();
    }, 0);
  };

  const onPointerCancel = () => {
    pointersDown.current = Math.max(0, pointersDown.current - 1);
    start.current = null;
    if (pointersDown.current === 0) suppress.current = false;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && !start.current && !controls.visible) controls.show();
  };

  return { onPointerDown, onPointerUp, onPointerCancel, onPointerMove };
}

/**
 * ← → / PageUp / PageDown / Space turn pages. `onKey` runs first and can
 * claim a key by returning true (e.g. zoom shortcuts).
 */
export function useFlipKeys(flipRef: RefObject<PageFlipHandle | null>, onKey?: (event: KeyboardEvent) => boolean) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (onKey?.(event)) return;
      if (['ArrowRight', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault();
        flipRef.current?.flipNext();
      } else if (['ArrowLeft', 'PageUp'].includes(event.key)) {
        event.preventDefault();
        flipRef.current?.flipPrev();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [flipRef, onKey]);
}
