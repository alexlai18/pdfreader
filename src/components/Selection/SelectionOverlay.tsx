import type { PointerEvent as ReactPointerEvent } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { HIGHLIGHT_COLORS, type HighlightColor } from '../../types/highlight';
import type { SelectionEngine } from './types';
import type { SelectionState } from './useTextSelection';
import styles from './SelectionOverlay.module.scss';

interface SelectionOverlayProps<P> {
  engine: SelectionEngine<P>;
  selection: SelectionState<P>;
  onMoveEnd: (which: 'start' | 'end', x: number, y: number) => void;
  onColor: (color: HighlightColor) => void;
  onCopy: () => void;
  onRemove: () => void;
}

const MENU_HEIGHT = 44;
const MENU_GAP = 12;
const COLOR_NAMES: Record<HighlightColor, string> = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink' };

/**
 * Handles and the colour menu, drawn above the book (not inside page-flip's
 * pages) so dragging a handle never reaches page-flip.
 */
export function SelectionOverlay<P>({ engine, selection, onMoveEnd, onColor, onCopy, onRemove }: SelectionOverlayProps<P>) {
  const rects = engine.clientRects(selection.range);
  if (rects.length === 0) return null;
  const first = rects[0];
  const last = rects[rects.length - 1];
  const top = Math.min(...rects.map((r) => r.top));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  const centre = (Math.min(...rects.map((r) => r.left)) + Math.max(...rects.map((r) => r.right))) / 2;
  const menuTop = top - MENU_HEIGHT - MENU_GAP > 8 ? top - MENU_HEIGHT - MENU_GAP : bottom + MENU_GAP;
  const menuLeft = Math.min(Math.max(centre, 150), window.innerWidth - 150);

  const dragHandle = (which: 'start' | 'end') => ({
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      event.stopPropagation();
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      // Aim at the text beside the stem, not under the finger covering it.
      const offsetY = which === 'start' ? 18 : -18;
      onMoveEnd(which, event.clientX, event.clientY + offsetY);
    },
  });

  return (
    <div className={styles.overlay}>
      {!selection.highlight && (
        <>
          <div
            className={`${styles.handle} ${styles.startHandle}`}
            style={{ left: first.left, top: first.top - 12, height: first.height + 12 }}
            aria-hidden
            {...dragHandle('start')}
          />
          <div
            className={`${styles.handle} ${styles.endHandle}`}
            style={{ left: last.right, top: last.top, height: last.height + 12 }}
            aria-hidden
            {...dragHandle('end')}
          />
        </>
      )}
      {!selection.dragging && (
        <div className={styles.menu} style={{ top: menuTop, left: menuLeft }} role="menu">
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              role="menuitemradio"
              className={`${styles.swatch} ${styles[color]}`}
              aria-label={`Highlight ${COLOR_NAMES[color].toLowerCase()}`}
              aria-pressed={selection.highlight?.color === color}
              onClick={() => onColor(color)}
            />
          ))}
          <span className={styles.divider} aria-hidden />
          <button type="button" role="menuitem" className={styles.action} onClick={onCopy} aria-label="Copy">
            <Copy size={16} aria-hidden />
          </button>
          {selection.highlight && (
            <button type="button" role="menuitem" className={styles.action} onClick={onRemove} aria-label="Remove highlight">
              <Trash2 size={16} aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
