import { markRects, type PageMark } from '../PageFlip/pageMarks';
import type { Box } from '../../services/pageTrim';
import type { PageWordSource } from '../../services/pdfText/wordSource';
import type { WordBox } from '../../services/pdfText/words';
import type { Highlight } from '../../types/highlight';
import type { SelectionEngine, SelectionRange } from '../Selection/types';

/** A word on a PDF page: the page number and the word's index in that page's word list. */
export interface PdfPosition {
  page: number;
  word: number;
}

interface PageHit {
  page: number;
  /** The point in page coordinates (points). */
  x: number;
  y: number;
  words: WordBox[];
}

function parseRegion(value: string | undefined): Box | null {
  const parts = value?.split(',').map(Number);
  if (!parts || parts.length !== 4 || parts.some(Number.isNaN)) return null;
  const [x, y, width, height] = parts;
  return { x, y, width, height };
}

/** Closest word, measuring from the point to each word's box. */
function nearestWord(words: WordBox[], x: number, y: number): number {
  let best = -1;
  let bestDistance = Infinity;
  words.forEach((word, i) => {
    const dx = Math.max(word.x - x, 0, x - (word.x + word.width));
    // Vertical distance counts more, so dragging along a line stays on it.
    const dy = Math.max(word.y - y, 0, y - (word.y + word.height)) * 2;
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  });
  return best;
}

/** Selection on PDF page images, using word boxes from the text layer (or OCR). */
/** Marks the reading area so the engine can find pages without holding a ref. */
export const PDF_STAGE_ATTRIBUTE = 'data-pdf-stage';

export function createPdfSelectionEngine(words: PageWordSource): SelectionEngine<PdfPosition> {
  const getStage = () => document.querySelector<HTMLElement>(`[${PDF_STAGE_ATTRIBUTE}]`);
  const contentFor = (page: number) =>
    getStage()?.querySelector<HTMLElement>(`[data-page-number="${page}"] [data-region]`) ?? null;

  const hit = (clientX: number, clientY: number): PageHit | null => {
    const stage = getStage();
    if (!stage) return null;
    for (const element of document.elementsFromPoint(clientX, clientY)) {
      const content = element.closest<HTMLElement>('[data-region]');
      if (!content || !stage.contains(content)) continue;
      const page = Number(content.closest<HTMLElement>('[data-page-number]')?.dataset.pageNumber);
      const region = parseRegion(content.dataset.region);
      const pageWords = words.peek(page);
      if (!region || !pageWords || pageWords.length === 0) return null;
      const rect = content.getBoundingClientRect();
      return {
        page,
        x: region.x + ((clientX - rect.left) / rect.width) * region.width,
        y: region.y + ((clientY - rect.top) / rect.height) * region.height,
        words: pageWords,
      };
    }
    return null;
  };

  const toClient = (page: number, boxes: Box[]): DOMRect[] => {
    const content = contentFor(page);
    const region = parseRegion(content?.dataset.region);
    if (!content || !region) return [];
    const rect = content.getBoundingClientRect();
    const sx = rect.width / region.width;
    const sy = rect.height / region.height;
    return boxes.map(
      (box) => new DOMRect(rect.left + (box.x - region.x) * sx, rect.top + (box.y - region.y) * sy, box.width * sx, box.height * sy),
    );
  };

  const wordIndexAt = (clientX: number, clientY: number, nearest: boolean) => {
    const found = hit(clientX, clientY);
    if (!found) return null;
    let index = found.words.findIndex(
      (w) => found.x >= w.x && found.x <= w.x + w.width && found.y >= w.y && found.y <= w.y + w.height,
    );
    if (index < 0 && nearest) index = nearestWord(found.words, found.x, found.y);
    return index < 0 ? null : { page: found.page, word: index };
  };

  return {
    wordAt(x, y, nearest) {
      const position = wordIndexAt(x, y, nearest);
      return position ? { start: position, end: position } : null;
    },
    compare: (a, b) => a.page - b.page || a.word - b.word,
    // Highlights live on one page; a selection can't run across the spine.
    canExtend: (anchor, focus) => anchor.page === focus.page,
    clientRects({ start, end }) {
      const pageWords = words.peek(start.page);
      return pageWords ? toClient(start.page, markRects(pageWords, start.word, end.word)) : [];
    },
    text({ start, end }) {
      return (words.peek(start.page) ?? [])
        .slice(start.word, end.word + 1)
        .map((w) => w.text)
        .join(' ');
    },
    anchor: ({ start, end }) => ({ kind: 'pdf', page: start.page, startWord: start.word, endWord: end.word }),
    rangeOf(highlight): SelectionRange<PdfPosition> | null {
      const { anchor } = highlight;
      if (anchor.kind !== 'pdf') return null;
      return { start: { page: anchor.page, word: anchor.startWord }, end: { page: anchor.page, word: anchor.endWord } };
    },
    highlightAt(x, y, highlights) {
      const position = wordIndexAt(x, y, false);
      if (!position) return null;
      // Latest first, so the most recent of overlapping highlights wins.
      return (
        [...highlights]
          .reverse()
          .find(
            (h) =>
              h.anchor.kind === 'pdf' &&
              h.anchor.page === position.page &&
              position.word >= h.anchor.startWord &&
              position.word <= h.anchor.endWord,
          ) ?? null
      );
    },
  };
}

/** Saved highlights plus the live selection, grouped by page for PdfPage. */
export function marksByPage(
  highlights: Highlight[],
  selection: SelectionRange<PdfPosition> | null,
): Map<number, PageMark[]> {
  const byPage = new Map<number, PageMark[]>();
  const push = (page: number, mark: PageMark) => {
    const list = byPage.get(page) ?? [];
    list.push(mark);
    byPage.set(page, list);
  };
  for (const h of highlights) {
    if (h.anchor.kind !== 'pdf') continue;
    push(h.anchor.page, { id: h.id, color: h.color, startWord: h.anchor.startWord, endWord: h.anchor.endWord });
  }
  if (selection) {
    push(selection.start.page, {
      id: 'selection',
      color: 'selection',
      startWord: selection.start.word,
      endWord: selection.end.word,
    });
  }
  return byPage;
}
