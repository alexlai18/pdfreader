import type { SelectionEngine, SelectionRange } from '../Selection/types';
import type { HighlightColor, Highlight as HighlightRecord, TextPosition } from '../../types/highlight';

const WORD_CHAR = /[\p{L}\p{N}_'’-]/u;
/** How far "nearest" looks for a word when the finger is between words. */
const SNAP_CHARS = 40;

/** Character offset of (node, offset) within a block's text. */
function offsetInBlock(block: Element, node: Node, offset: number): number {
  let total = 0;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  if (node.nodeType !== Node.TEXT_NODE) {
    // An element position counts its first `offset` children.
    const stop = node.childNodes[offset] ?? null;
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (stop && (stop === text || stop.contains(text) || stop.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
      total += text.textContent?.length ?? 0;
    }
    return total;
  }
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text === node) return total + offset;
    total += text.textContent?.length ?? 0;
  }
  return total;
}

/** The DOM point for a block offset in one copy of the document. */
function domPoint(flow: Element, position: TextPosition): { node: Node; offset: number } | null {
  const block = flow.children[position.block];
  if (!block) return null;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let remaining = position.offset;
  let last: Node | null = null;
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const length = text.textContent?.length ?? 0;
    if (remaining <= length) return { node: text, offset: remaining };
    remaining -= length;
    last = text;
  }
  return last ? { node: last, offset: last.textContent?.length ?? 0 } : { node: block, offset: 0 };
}

function makeRange(flow: Element, start: TextPosition, end: TextPosition): Range | null {
  const a = domPoint(flow, start);
  const b = domPoint(flow, end);
  if (!a || !b) return null;
  const range = document.createRange();
  try {
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
  } catch {
    return null;
  }
  return range;
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const position = doc.caretPositionFromPoint?.(x, y);
  if (position) return { node: position.offsetNode, offset: position.offset };
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/** Expands an offset to the word around it (or the nearest word when `nearest`). */
function wordAround(text: string, offset: number, nearest: boolean): [number, number] | null {
  let i = Math.min(offset, text.length - 1);
  if (!WORD_CHAR.test(text[i] ?? '') && WORD_CHAR.test(text[i - 1] ?? '')) i -= 1;
  if (!WORD_CHAR.test(text[i] ?? '')) {
    if (!nearest) return null;
    let found = -1;
    for (let d = 1; d <= SNAP_CHARS && found < 0; d++) {
      if (WORD_CHAR.test(text[i + d] ?? '')) found = i + d;
      else if (WORD_CHAR.test(text[i - d] ?? '')) found = i - d;
    }
    if (found < 0) return null;
    i = found;
  }
  let start = i;
  let end = i + 1;
  while (start > 0 && WORD_CHAR.test(text[start - 1])) start--;
  while (end < text.length && WORD_CHAR.test(text[end])) end++;
  return [start, end];
}

const compare = (a: TextPosition, b: TextPosition) => a.block - b.block || a.offset - b.offset;

/**
 * Selection in re-typeset text. Each visible page holds its own copy of the
 * document, so positions are stored as (block, offset), and ranges are
 * rebuilt in whichever copy is on screen.
 */
export function createTextSelectionEngine(flowClass: string): SelectionEngine<TextPosition> {
  // Only one reader is ever on screen, so its page copies are the document's.
  const flows = () => [...document.querySelectorAll<HTMLElement>(`.${flowClass}`)];

  const positionAt = (x: number, y: number): { position: TextPosition; text: string } | null => {
    const caret = caretAt(x, y);
    const element = caret && (caret.node.nodeType === Node.TEXT_NODE ? caret.node.parentElement : (caret.node as Element));
    const flow = element?.closest(`.${flowClass}`);
    if (!caret || !flow) return null;
    let block: Element | null = element;
    while (block && block.parentElement !== flow) block = block.parentElement;
    if (!block) return null;
    return {
      position: { block: [...flow.children].indexOf(block), offset: offsetInBlock(block, caret.node, caret.offset) },
      text: block.textContent ?? '',
    };
  };

  return {
    wordAt(x, y, nearest) {
      const hit = positionAt(x, y);
      if (!hit) return null;
      const word = wordAround(hit.text, hit.position.offset, nearest);
      if (!word) return null;
      return { start: { block: hit.position.block, offset: word[0] }, end: { block: hit.position.block, offset: word[1] } };
    },
    compare,
    canExtend: () => true,
    clientRects({ start, end }) {
      const rects: DOMRect[] = [];
      for (const flow of flows()) {
        // Each copy is clipped to its page; only parts inside that window are on screen.
        const clip = flow.parentElement?.getBoundingClientRect();
        const range = makeRange(flow, start, end);
        if (!clip || !range || clip.width === 0) continue;
        for (const rect of range.getClientRects()) {
          if (rect.width === 0 || rect.right <= clip.left || rect.left >= clip.right) continue;
          if (rect.bottom <= clip.top || rect.top >= clip.bottom) continue;
          rects.push(rect);
        }
      }
      return rects.sort((a, b) => a.top - b.top || a.left - b.left);
    },
    text({ start, end }) {
      const flow = flows()[0];
      return (flow && makeRange(flow, start, end)?.toString().trim()) ?? '';
    },
    anchor: ({ start, end }) => ({ kind: 'text', start, end }),
    rangeOf(highlight): SelectionRange<TextPosition> | null {
      return highlight.anchor.kind === 'text' ? { start: highlight.anchor.start, end: highlight.anchor.end } : null;
    },
    highlightAt(x, y, highlights) {
      const hit = positionAt(x, y);
      if (!hit) return null;
      return (
        [...highlights]
          .reverse()
          .find(
            (h) =>
              h.anchor.kind === 'text' &&
              compare(h.anchor.start, hit.position) <= 0 &&
              compare(hit.position, h.anchor.end) < 0,
          ) ?? null
      );
    },
  };
}

const PAINT_NAMES: (HighlightColor | 'selection')[] = ['yellow', 'green', 'blue', 'pink', 'selection'];

/**
 * Paints highlights with the CSS Custom Highlight API: no wrapper elements,
 * so the text (and the page breaks) never move. Browsers without it (Safari
 * before 17.2) just don't show the colours.
 */
export function paintTextHighlights(
  root: HTMLElement | null,
  flowClass: string,
  highlights: HighlightRecord[],
  selection: SelectionRange<TextPosition> | null,
): () => void {
  if (!root || typeof CSS === 'undefined' || !('highlights' in CSS)) return () => {};
  const ranges = new Map<string, Range[]>(PAINT_NAMES.map((name) => [name, []]));
  const flowsHere = [...root.querySelectorAll(`.${flowClass}`)];
  for (const flow of flowsHere) {
    for (const h of highlights) {
      if (h.anchor.kind !== 'text') continue;
      const range = makeRange(flow, h.anchor.start, h.anchor.end);
      if (range) ranges.get(h.color)?.push(range);
    }
    if (selection) {
      const range = makeRange(flow, selection.start, selection.end);
      if (range) ranges.get('selection')?.push(range);
    }
  }
  for (const [name, list] of ranges) CSS.highlights.set(`folio-${name}`, new Highlight(...list));
  return () => {
    for (const name of PAINT_NAMES) CSS.highlights.delete(`folio-${name}`);
  };
}
