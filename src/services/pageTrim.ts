/**
 * Margin trimming. The goal is bigger text on small screens *without* pages
 * changing scale as you turn them, so instead of cropping every page to its
 * own content we pick one crop size for the whole book (in PDF points) and
 * centre it on each page's content.
 */

/** A rectangle in PDF points (viewport at scale 1, rotation applied). */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface BookTrim {
  /** Crop size applied to every trimmed page, in PDF points. */
  width: number;
  height: number;
  aspectRatio: number;
}

export interface PageAnalysis {
  page: Size;
  content: Box | null;
}

const DARK_LUMINANCE = 190;
// A row/column with fewer dark pixels than this is speckle or scan noise...
const MIN_DARK_FRACTION = 0.004;
// ...and one with more, right at the page edge, is a scan border or gutter
// shadow. Away from the edges dense lines are real content (e.g. photos).
const MAX_DARK_FRACTION = 0.85;
const EDGE_BAND = 0.05;
/** Breathing room kept around the content, as a fraction of its size. */
export const TRIM_PADDING = 0.03;
/** The crop must fit this share of pages; the rest get a slightly larger crop. */
const COVERAGE_PERCENTILE = 0.85;
/** Below this saving trimming isn't worth a rebuild. */
const MIN_USEFUL_SAVING = 0.06;

function span(counts: Uint32Array, total: number): [number, number] | null {
  const edge = Math.ceil(counts.length * EDGE_BAND);
  const isContent = (i: number) => {
    const fraction = counts[i] / total;
    if (fraction < MIN_DARK_FRACTION) return false;
    const nearEdge = i < edge || i >= counts.length - edge;
    return !(nearEdge && fraction > MAX_DARK_FRACTION);
  };
  let first = 0;
  while (first < counts.length && !isContent(first)) first++;
  if (first === counts.length) return null;
  let last = counts.length - 1;
  while (!isContent(last)) last--;
  return [first, last];
}

/**
 * Bounding box, in pixels, of the rows and columns that look like content.
 * Runs columns → rows → columns so a dark scan border down one edge can't
 * make every row look like content.
 */
export function contentBoxFromPixels(data: Uint8ClampedArray, width: number, height: number): Box | null {
  const dark = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < dark.length; i++, p += 4) {
    if (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] < DARK_LUMINANCE) dark[i] = 1;
  }

  const columns = (y0: number, y1: number) => {
    const counts = new Uint32Array(width);
    for (let y = y0; y <= y1; y++) for (let x = 0; x < width; x++) counts[x] += dark[y * width + x];
    return span(counts, y1 - y0 + 1);
  };
  const rows = (x0: number, x1: number) => {
    const counts = new Uint32Array(height);
    for (let y = 0; y < height; y++) for (let x = x0; x <= x1; x++) counts[y] += dark[y * width + x];
    return span(counts, x1 - x0 + 1);
  };

  const roughX = columns(0, height - 1);
  if (!roughX) return null;
  const ys = rows(roughX[0], roughX[1]);
  if (!ys) return null;
  const xs = columns(ys[0], ys[1]) ?? roughX;
  return { x: xs[0], y: ys[0], width: xs[1] - xs[0] + 1, height: ys[1] - ys[0] + 1 };
}

function percentile(values: number[], p: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/** One crop size for the book, or null when the margins are too small to bother. */
export function bookTrimFromAnalyses(analyses: PageAnalysis[]): BookTrim | null {
  const withContent = analyses.filter((a): a is PageAnalysis & { content: Box } => a.content !== null);
  if (withContent.length === 0) return null;

  const width = percentile(withContent.map((a) => a.content.width), COVERAGE_PERCENTILE) * (1 + 2 * TRIM_PADDING);
  const height = percentile(withContent.map((a) => a.content.height), COVERAGE_PERCENTILE) * (1 + 2 * TRIM_PADDING);
  const pageWidth = percentile(analyses.map((a) => a.page.width), 0.5);
  const pageHeight = percentile(analyses.map((a) => a.page.height), 0.5);

  const saving = 1 - (width * height) / (pageWidth * pageHeight);
  if (saving < MIN_USEFUL_SAVING) return null;
  return { width, height, aspectRatio: width / height };
}

/**
 * The region of one page to show. Same size as the book crop, centred on the
 * page's content, so every page renders at the same scale. Content larger
 * than the crop grows it (keeping the aspect ratio) rather than being cut.
 */
export function cropForPage(trim: BookTrim, page: Size, content: Box | null): Box {
  const padded = content
    ? { width: content.width * (1 + 2 * TRIM_PADDING), height: content.height * (1 + 2 * TRIM_PADDING) }
    : null;
  const grow = padded ? Math.max(1, padded.width / trim.width, padded.height / trim.height) : 1;
  const width = trim.width * grow;
  const height = trim.height * grow;
  const centreX = content ? content.x + content.width / 2 : page.width / 2;
  const centreY = content ? content.y + content.height / 2 : page.height / 2;

  // Stay on the page when the crop fits; otherwise centre it (the overflow renders as paper).
  const place = (centre: number, size: number, pageSize: number) =>
    size >= pageSize ? (pageSize - size) / 2 : Math.min(Math.max(centre - size / 2, 0), pageSize - size);

  return { x: place(centreX, width, page.width), y: place(centreY, height, page.height), width, height };
}

/** Pages used to decide the book's crop: evenly spread, skipping the covers. */
export function samplePages(pageCount: number, max = 12): number[] {
  if (pageCount <= 2) return [];
  const first = 2;
  const last = pageCount - 1;
  const count = Math.min(max, last - first + 1);
  if (count === 1) return [first];
  const step = (last - first) / (count - 1);
  return Array.from({ length: count }, (_, i) => Math.round(first + i * step));
}
