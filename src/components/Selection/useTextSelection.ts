import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { HighlightsApi } from '../../hooks/useHighlights';
import type { Highlight, HighlightColor } from '../../types/highlight';
import type { PageFlipHandle } from '../PageFlip/PageFlipBook';
import type { SelectionEngine, SelectionRange } from './types';

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 10;

export interface SelectionState<P> {
  range: SelectionRange<P>;
  /** True while the finger is still down and extending the selection. */
  dragging: boolean;
  /** Set when the selection is an existing highlight opened by a tap. */
  highlight: Highlight | null;
}

interface Options<P> {
  stageRef: RefObject<HTMLElement | null>;
  flipRef: RefObject<PageFlipHandle | null>;
  engine: SelectionEngine<P> | null;
  highlights: HighlightsApi;
  onStart?: () => void;
}

function order<P>(engine: SelectionEngine<P>, a: SelectionRange<P>, b: SelectionRange<P>): SelectionRange<P> {
  return {
    start: engine.compare(a.start, b.start) <= 0 ? a.start : b.start,
    end: engine.compare(a.end, b.end) >= 0 ? a.end : b.end,
  };
}

/**
 * Press-and-hold to select, Apple style: hold on a word, drag to extend,
 * lift to get a menu. page-flip also listens for drags on the book, so while
 * selecting we stop its move events in the capture phase (the same trick as
 * the pinch handoff) and the page doesn't fold.
 */
export function useTextSelection<P>({ stageRef, flipRef, engine, highlights, onStart }: Options<P>) {
  const [selection, setSelection] = useState<SelectionState<P> | null>(null);
  const press = useRef<{ x: number; y: number; id: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const anchor = useRef<SelectionRange<P> | null>(null);
  const selecting = useRef(false);
  // Native listeners read the latest values without re-subscribing.
  const latest = useRef({ engine, onStart });
  useEffect(() => {
    latest.current = { engine, onStart };
  });

  const clear = useCallback(() => {
    selecting.current = false;
    anchor.current = null;
    setSelection(null);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const cancelPress = () => {
      if (press.current) clearTimeout(press.current.timer);
      press.current = null;
    };

    const begin = (x: number, y: number) => {
      press.current = null;
      const current = latest.current.engine;
      const state = flipRef.current?.getState();
      if (!current || (state && state !== 'read')) return;
      const word = current.wordAt(x, y, false);
      if (!word) return;
      selecting.current = true;
      anchor.current = word;
      latest.current.onStart?.();
      navigator.vibrate?.(8);
      setSelection({ range: word, dragging: true, highlight: null });
    };

    const onPointerDown = (event: PointerEvent) => {
      cancelPress();
      if (!event.isPrimary || event.button > 0) return;
      const { clientX: x, clientY: y, pointerId: id } = event;
      press.current = { x, y, id, timer: setTimeout(() => begin(x, y), LONG_PRESS_MS) };
    };

    const onPointerMove = (event: PointerEvent) => {
      const pending = press.current;
      if (pending && pending.id === event.pointerId) {
        if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > MOVE_TOLERANCE_PX) cancelPress();
        return;
      }
      const current = latest.current.engine;
      if (!selecting.current || !current || !anchor.current) return;
      const focus = current.wordAt(event.clientX, event.clientY, true);
      if (!focus || !current.canExtend(anchor.current.start, focus.start)) return;
      setSelection({ range: order(current, anchor.current, focus), dragging: true, highlight: null });
    };

    const onPointerEnd = () => {
      cancelPress();
      if (!selecting.current) return;
      selecting.current = false;
      setSelection((current) => (current ? { ...current, dragging: false } : current));
    };

    // While selecting, page-flip must not see finger/mouse movement. End
    // events still go through so it isn't left thinking a drag is in progress.
    const blockMove = (event: Event) => {
      if (!selecting.current) return;
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
    };

    stage.addEventListener('pointerdown', onPointerDown, { capture: true });
    window.addEventListener('pointermove', onPointerMove, { capture: true });
    window.addEventListener('pointerup', onPointerEnd, { capture: true });
    window.addEventListener('pointercancel', onPointerEnd, { capture: true });
    window.addEventListener('touchmove', blockMove, { capture: true, passive: false });
    window.addEventListener('mousemove', blockMove, { capture: true });
    return () => {
      cancelPress();
      stage.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('pointermove', onPointerMove, { capture: true });
      window.removeEventListener('pointerup', onPointerEnd, { capture: true });
      window.removeEventListener('pointercancel', onPointerEnd, { capture: true });
      window.removeEventListener('touchmove', blockMove, { capture: true });
      window.removeEventListener('mousemove', blockMove, { capture: true });
    };
  }, [stageRef, flipRef]);

  /**
   * For the reader's tap handler: closes an open selection, or opens the
   * menu for a highlight under the tap. Returns true when it used the tap.
   */
  const handleTap = useCallback(
    (x: number, y: number): boolean => {
      if (selection) {
        clear();
        return true;
      }
      const found = engine?.highlightAt(x, y, highlights.highlights);
      const range = found && engine?.rangeOf(found);
      if (!found || !range) return false;
      setSelection({ range, dragging: false, highlight: found });
      return true;
    },
    [clear, engine, highlights.highlights, selection],
  );

  /** Moves one end of the selection to the word nearest a point (handle drags). */
  const moveEnd = useCallback(
    (which: 'start' | 'end', x: number, y: number) => {
      setSelection((current) => {
        if (!current || !engine) return current;
        const word = engine.wordAt(x, y, true);
        const fixed = which === 'start' ? current.range.end : current.range.start;
        if (!word || !engine.canExtend(fixed, word.start)) return current;
        const moved = which === 'start' ? word.start : word.end;
        // A handle can't be dragged past the other one.
        const direction = engine.compare(moved, fixed);
        if (which === 'start' ? direction > 0 : direction < 0) return current;
        const range = which === 'start' ? { start: moved, end: fixed } : { start: fixed, end: moved };
        return { ...current, range, highlight: null };
      });
    },
    [engine],
  );

  const applyColor = useCallback(
    (color: HighlightColor) => {
      if (!selection || !engine) return;
      if (selection.highlight) highlights.recolor(selection.highlight.id, color);
      else highlights.add(engine.anchor(selection.range), engine.text(selection.range), color);
      clear();
    },
    [clear, engine, highlights, selection],
  );

  const copy = useCallback(() => {
    if (!selection || !engine) return;
    void navigator.clipboard?.writeText(engine.text(selection.range)).catch(() => {});
    clear();
  }, [clear, engine, selection]);

  const removeHighlight = useCallback(() => {
    if (selection?.highlight) highlights.remove(selection.highlight.id);
    clear();
  }, [clear, highlights, selection]);

  return { selection, clear, handleTap, moveEnd, applyColor, copy, removeHighlight };
}
