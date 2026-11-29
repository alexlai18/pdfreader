/**
 * Turns PDF text runs (positioned fragments) back into paragraphs. PDFs store
 * where each piece of text is drawn, not paragraphs, so this is heuristic:
 * lines from baselines, reading order from columns, paragraph breaks from
 * spacing/indents/short lines, and running headers/footers dropped.
 */

/** A piece of text in page coordinates (points, origin top-left, y = baseline). */
export interface TextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
}

export interface Line {
  text: string;
  x: number;
  right: number;
  y: number;
  fontSize: number;
}

export interface PageLines {
  width: number;
  height: number;
  lines: Line[];
}

export interface Block {
  kind: 'p' | 'h';
  text: string;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

const collapse = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Groups runs sharing a baseline into lines, inserting spaces at visible gaps. */
export function linesFromRuns(runs: TextRun[]): Line[] {
  const sorted = runs.filter((r) => r.str.trim() || r.str === ' ').sort((a, b) => a.y - b.y || a.x - b.x);
  const groups: TextRun[][] = [];
  for (const run of sorted) {
    const current = groups[groups.length - 1];
    const tolerance = 0.4 * Math.min(run.fontSize, current?.[0].fontSize ?? run.fontSize);
    if (current && Math.abs(current[0].y - run.y) <= tolerance) current.push(run);
    else groups.push([run]);
  }

  return groups
    .map((group) => {
      group.sort((a, b) => a.x - b.x);
      let text = '';
      let right = group[0].x;
      for (const run of group) {
        const gap = run.x - right;
        if (text && gap > 0.2 * run.fontSize && !text.endsWith(' ') && !run.str.startsWith(' ')) text += ' ';
        text += run.str;
        right = Math.max(right, run.x + run.width);
      }
      return {
        text: collapse(text),
        x: group[0].x,
        right,
        y: median(group.map((r) => r.y)),
        fontSize: median(group.map((r) => r.fontSize)),
      };
    })
    .filter((line) => line.text.length > 0);
}

/**
 * Reading order. Pages with two clear columns are read left column then
 * right; everything else top to bottom.
 */
export function readingOrder(page: PageLines): Line[][] {
  const { lines, width } = page;
  const narrow = lines.filter((l) => l.right - l.x < width * 0.55);
  const left = narrow.filter((l) => l.right <= width * 0.55).length;
  const right = narrow.filter((l) => l.x >= width * 0.45).length;
  const twoColumns = left >= lines.length * 0.3 && right >= lines.length * 0.3 && lines.length >= 6;
  if (!twoColumns) return [lines];
  const isRight = (l: Line) => l.x >= width * 0.45 && l.right - l.x < width * 0.55;
  return [lines.filter((l) => !isRight(l)), lines.filter(isRight)];
}

const PAGE_NUMBER = /^(page\s*)?(\d{1,4}|[ivxlcdm]{1,7})$/i;
const MARGIN_BAND = 0.08;

const marginKey = (text: string) => text.toLowerCase().replace(/\d+/g, '#').trim();

function inMargin(line: Line, page: PageLines) {
  return line.y < page.height * MARGIN_BAND || line.y > page.height * (1 - MARGIN_BAND);
}

/**
 * Running headers, footers and page numbers: lines in the top or bottom band
 * that repeat (digits ignored) on many pages, or are just a page number.
 */
export function marginalLines(pages: PageLines[]): Set<string> {
  const counts = new Map<string, number>();
  for (const page of pages) {
    const seen = new Set<string>();
    for (const line of page.lines) if (inMargin(line, page)) seen.add(marginKey(line.text));
    for (const key of seen) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const threshold = Math.max(3, pages.length * 0.2);
  return new Set([...counts].filter(([, count]) => count >= threshold).map(([key]) => key));
}

export function isMarginal(line: Line, page: PageLines, repeated: Set<string>): boolean {
  if (!inMargin(line, page)) return false;
  return PAGE_NUMBER.test(line.text) || repeated.has(marginKey(line.text));
}

const ENDS_SENTENCE = /[.!?:;"”’')\]]$/;

/** Joins wrapped lines, rejoining words hyphenated across a line break. */
export function joinLines(lines: string[]): string {
  let text = '';
  for (const line of lines) {
    if (!text) text = line;
    else if (/[A-Za-z]-$/.test(text) && /^[a-z]/.test(line)) text = text.slice(0, -1) + line;
    else text += ` ${line}`;
  }
  return text;
}

/** Splits one column's lines into headings and paragraphs. */
export function blocksFromLines(lines: Line[], bodySize: number): Block[] {
  if (lines.length === 0) return [];
  const gaps = lines.slice(1).map((line, i) => line.y - lines[i].y).filter((gap) => gap > 0);
  const lineGap = median(gaps) || bodySize * 1.2;
  const columnLeft = percentile(lines.map((l) => l.x), 0.1);
  const fullWidth = percentile(lines.map((l) => l.right - l.x), 0.9);

  const blocks: Block[] = [];
  let current: { kind: Block['kind']; lines: string[] } | null = null;
  const flush = () => {
    if (current?.lines.length) blocks.push({ kind: current.kind, text: joinLines(current.lines) });
    current = null;
  };

  lines.forEach((line, i) => {
    const kind: Block['kind'] = line.fontSize >= bodySize * 1.25 && line.text.length < 120 ? 'h' : 'p';
    const prev = lines[i - 1];
    let breakHere = !current || current.kind !== kind;
    if (!breakHere && prev) {
      const gap = line.y - prev.y;
      const prevShort = prev.right - prev.x < fullWidth * 0.8 && ENDS_SENTENCE.test(prev.text);
      const indented = line.x - columnLeft > 1.2 * line.fontSize && prev.x - columnLeft < 0.5 * line.fontSize;
      breakHere = gap > lineGap * 1.6 || gap < 0 || (kind === 'p' && (prevShort || indented));
    }
    if (breakHere) {
      flush();
      current = { kind, lines: [] };
    }
    current!.lines.push(line.text);
  });
  flush();
  return blocks;
}

/** Paragraphs from OCR output, where blank lines separate paragraphs. */
export function blocksFromOcrText(text: string): Block[] {
  return text
    .split(/\n\s*\n/)
    .map((para) => joinLines(para.split('\n').map(collapse).filter(Boolean)))
    .filter((para) => para.length > 0)
    .map((para) => ({ kind: 'p' as const, text: para }));
}

/** A paragraph split by a page break continues if it didn't end a sentence and the next page starts lowercase. */
export function continuesOnNextPage(last: Block | undefined, next: Block | undefined): boolean {
  return Boolean(last && next && last.kind === 'p' && next.kind === 'p' && !ENDS_SENTENCE.test(last.text) && /^[a-z]/.test(next.text));
}

export function bodyFontSize(pages: PageLines[]): number {
  const sizes = pages.flatMap((page) => page.lines.map((line) => line.fontSize));
  return median(sizes) || 10;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface AssembledText {
  html: string;
  blockCount: number;
  wordCount: number;
  /** For each PDF page (0-based), the block it starts at; used to keep your place between views. */
  firstBlockForPage: number[];
}

/** Joins per-page blocks into one document, merging paragraphs split across pages. */
export function assemble(pages: Block[][]): AssembledText {
  const blocks: Block[] = [];
  const firstBlockForPage: number[] = [];
  for (const pageBlocks of pages) {
    let start = 0;
    if (continuesOnNextPage(blocks[blocks.length - 1], pageBlocks[0])) {
      blocks[blocks.length - 1] = {
        kind: 'p',
        text: joinLines([blocks[blocks.length - 1].text, pageBlocks[0].text]),
      };
      firstBlockForPage.push(blocks.length - 1);
      start = 1;
    } else {
      firstBlockForPage.push(blocks.length);
    }
    blocks.push(...pageBlocks.slice(start));
  }
  const html = blocks.map((b) => (b.kind === 'h' ? `<h2>${escapeHtml(b.text)}</h2>` : `<p>${escapeHtml(b.text)}</p>`)).join('');
  const wordCount = blocks.reduce((sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length, 0);
  return {
    html: html || '<p></p>',
    blockCount: Math.max(1, blocks.length),
    wordCount,
    firstBlockForPage: firstBlockForPage.map((b) => Math.min(b, Math.max(0, blocks.length - 1))),
  };
}
