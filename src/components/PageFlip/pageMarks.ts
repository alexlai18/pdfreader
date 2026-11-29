import type { Box } from '../../services/pageTrim';
import type { WordBox } from '../../services/pdfText/words';
import type { HighlightColor } from '../../types/highlight';

/** A highlight (or the live selection) on one page, as a word range. */
export interface PageMark {
  id: string;
  color: HighlightColor | 'selection';
  startWord: number;
  endWord: number;
}

/** Merges a word range into one rectangle per line, so highlights read as bands. */
export function markRects(words: WordBox[], startWord: number, endWord: number): Box[] {
  const rects: Box[] = [];
  for (let i = Math.max(0, startWord); i <= Math.min(endWord, words.length - 1); i++) {
    const word = words[i];
    const last = rects[rects.length - 1];
    const sameLine = last && Math.abs(last.y - word.y) < word.height * 0.5 && word.x >= last.x - 1;
    if (sameLine) {
      const right = Math.max(last.x + last.width, word.x + word.width);
      const bottom = Math.max(last.y + last.height, word.y + word.height);
      last.y = Math.min(last.y, word.y);
      last.width = right - last.x;
      last.height = bottom - last.y;
    } else {
      rects.push({ x: word.x, y: word.y, width: word.width, height: word.height });
    }
  }
  return rects;
}
