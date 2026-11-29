import type { PDFDocumentProxy } from 'pdfjs-dist';
import { LruCache } from '../utils/lruCache';
import {
  bookTrimFromAnalyses,
  contentBoxFromPixels,
  cropForPage,
  samplePages,
  type BookTrim,
  type Box,
  type PageAnalysis,
} from './pageTrim';

export const PAGE_COLOR = '#FFFDF8';
// Small text is where JPEG artefacts show first; 0.95 keeps it crisp for little extra size.
const JPEG_QUALITY = 0.95;
/** Margin analysis only needs to find the text block, not read it. */
const ANALYSIS_WIDTH = 400;

function releaseCanvas(canvas: HTMLCanvasElement) {
  // iOS Safari caps total canvas memory; zeroing releases the backing store now
  // rather than whenever GC runs.
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Renders a page, or just the `crop` region of it (in PDF points), so that the
 * region comes out `targetWidth` pixels wide.
 */
export async function renderPageToBlob(
  doc: PDFDocumentProxy,
  pageNumber: number,
  targetWidth: number,
  crop?: Box,
): Promise<Blob> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const region = crop ?? { x: 0, y: 0, width: base.width, height: base.height };
  const scale = targetWidth / region.width;
  // Offsetting the viewport makes PDF.js draw only the cropped region.
  const viewport = page.getViewport({ scale, offsetX: -region.x * scale, offsetY: -region.y * scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(region.width * scale);
  canvas.height = Math.floor(region.height * scale);
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D context unavailable');

  try {
    await page.render({ canvasContext: context, viewport, background: PAGE_COLOR }).promise;
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))),
        'image/jpeg',
        JPEG_QUALITY,
      ),
    );
  } finally {
    releaseCanvas(canvas);
    page.cleanup();
  }
}

/** Renders a small copy of the page and measures where its content sits. */
async function analyzePage(doc: PDFDocumentProxy, pageNumber: number): Promise<PageAnalysis> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = ANALYSIS_WIDTH / base.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!context) throw new Error('Canvas 2D context unavailable');

  try {
    await page.render({ canvasContext: context, viewport, background: PAGE_COLOR }).promise;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const box = contentBoxFromPixels(pixels.data, canvas.width, canvas.height);
    return {
      page: { width: base.width, height: base.height },
      content: box && {
        x: box.x / scale,
        y: box.y / scale,
        width: box.width / scale,
        height: box.height / scale,
      },
    };
  } finally {
    releaseCanvas(canvas);
    page.cleanup();
  }
}

interface Job {
  key: string;
  pageNumber: number;
  width: number;
  trimmed: boolean;
  resolve: (url: string) => void;
  reject: (error: unknown) => void;
}

export class RenderSkippedError extends Error {
  constructor() {
    super('Render skipped');
    this.name = 'RenderSkippedError';
  }
}

/** Jobs further than this from the current page are dropped instead of rendered. */
const DROP_DISTANCE = 8;
const CACHE_SIZE = 24;
const WIDTH_STEP = 100;

/**
 * Renders PDF pages to image object URLs, one at a time, nearest-to-reader
 * first. Images (not live canvases) are handed to page-flip because they are
 * cheap to transform during the flip animation and survive remounts.
 */
export class PageRenderer {
  private readonly doc: PDFDocumentProxy;
  private readonly cache = new LruCache<string, string>(CACHE_SIZE, (_key, url) => URL.revokeObjectURL(url));
  private readonly inflight = new Map<string, Promise<string>>();
  private readonly analyses = new Map<number, Promise<PageAnalysis>>();
  private readonly pageBoxes = new Map<number, Promise<Box>>();
  /** Which part of the page (in points) each rendered image shows. */
  private readonly regions = new Map<string, Box>();
  private bookTrim: Promise<BookTrim | null> | null = null;
  private queue: Job[] = [];
  private focusPage = 1;
  private running = false;
  private generation = 0;

  constructor(doc: PDFDocumentProxy) {
    this.doc = doc;
  }

  /** Buckets widths so small resizes reuse already-rendered images. */
  static quantizeWidth(width: number): number {
    return Math.max(WIDTH_STEP, Math.ceil(width / WIDTH_STEP) * WIDTH_STEP);
  }

  private static key(pageNumber: number, width: number, trimmed: boolean) {
    return `${pageNumber}@${width}${trimmed ? ':trim' : ''}`;
  }

  setFocus(pageNumber: number): void {
    this.focusPage = pageNumber;
  }

  /**
   * The book-wide margin crop, worked out once from a sample of pages; null
   * when the book has too little margin to be worth trimming.
   */
  getBookTrim(): Promise<BookTrim | null> {
    this.bookTrim ??= Promise.all(samplePages(this.doc.numPages).map((n) => this.analysisFor(n)))
      .then(bookTrimFromAnalyses)
      .catch((error: unknown) => {
        console.warn('Margin analysis failed; showing full pages', error);
        return null;
      });
    return this.bookTrim;
  }

  /**
   * The page region an image shows (the whole page, or its margin crop), once
   * rendered. Lets highlights be placed in page coordinates over the image.
   */
  peekRegion(pageNumber: number, trimmed: boolean): Box | undefined {
    return this.regions.get(`${pageNumber}:${trimmed}`);
  }

  peek(pageNumber: number, width: number, trimmed = false): string | undefined {
    return this.cache.peek(PageRenderer.key(pageNumber, width, trimmed));
  }

  request(pageNumber: number, width: number, trimmed = false): Promise<string> {
    const key = PageRenderer.key(pageNumber, width, trimmed);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.inflight.get(key);
    if (pending) return pending;

    const promise = new Promise<string>((resolve, reject) => {
      this.queue.push({ key, pageNumber, width, trimmed, resolve, reject });
    });
    this.inflight.set(key, promise);
    promise.then(
      () => this.inflight.delete(key),
      () => this.inflight.delete(key),
    );
    void this.pump();
    return promise;
  }

  clear(): void {
    this.generation++;
    for (const job of this.queue) job.reject(new RenderSkippedError());
    this.queue = [];
    this.cache.clear();
  }

  private pageBox(pageNumber: number): Promise<Box> {
    let box = this.pageBoxes.get(pageNumber);
    if (!box) {
      box = this.doc.getPage(pageNumber).then((page) => {
        const { width, height } = page.getViewport({ scale: 1 });
        return { x: 0, y: 0, width, height };
      });
      this.pageBoxes.set(pageNumber, box);
    }
    return box;
  }

  private analysisFor(pageNumber: number): Promise<PageAnalysis> {
    let analysis = this.analyses.get(pageNumber);
    if (!analysis) {
      analysis = analyzePage(this.doc, pageNumber);
      this.analyses.set(pageNumber, analysis);
    }
    return analysis;
  }

  /** The crop for a trimmed render, or undefined to show the whole page. */
  private async cropFor(job: Job): Promise<Box | undefined> {
    // The cover is shown whole: it's artwork, and usually full-bleed anyway.
    if (!job.trimmed || job.pageNumber === 1) return undefined;
    const trim = await this.getBookTrim();
    if (!trim) return undefined;
    const { page, content } = await this.analysisFor(job.pageNumber);
    return cropForPage(trim, page, content);
  }

  private takeNearest(): Job | undefined {
    if (this.queue.length === 0) return undefined;
    let best = 0;
    for (let i = 1; i < this.queue.length; i++) {
      const distance = Math.abs(this.queue[i].pageNumber - this.focusPage);
      if (distance < Math.abs(this.queue[best].pageNumber - this.focusPage)) best = i;
    }
    return this.queue.splice(best, 1)[0];
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      let job: Job | undefined;
      while ((job = this.takeNearest())) {
        if (Math.abs(job.pageNumber - this.focusPage) > DROP_DISTANCE) {
          job.reject(new RenderSkippedError());
          continue;
        }
        const generation = this.generation;
        try {
          const crop = await this.cropFor(job);
          this.regions.set(`${job.pageNumber}:${job.trimmed}`, crop ?? (await this.pageBox(job.pageNumber)));
          const blob = await renderPageToBlob(this.doc, job.pageNumber, job.width, crop);
          if (generation !== this.generation) {
            job.reject(new RenderSkippedError());
            continue;
          }
          const url = URL.createObjectURL(blob);
          this.cache.set(job.key, url);
          job.resolve(url);
        } catch (error) {
          job.reject(error);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
