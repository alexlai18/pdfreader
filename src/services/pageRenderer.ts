import type { PDFDocumentProxy } from 'pdfjs-dist';
import { LruCache } from '../utils/lruCache';

export const PAGE_COLOR = '#FFFDF8';

export async function renderPageToBlob(
  doc: PDFDocumentProxy,
  pageNumber: number,
  targetWidth: number,
  type: 'image/jpeg' | 'image/png' = 'image/jpeg',
): Promise<Blob> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: targetWidth / base.width });

  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D context unavailable');

  try {
    await page.render({ canvasContext: context, viewport, background: PAGE_COLOR }).promise;
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), type, 0.9),
    );
  } finally {
    // iOS Safari caps total canvas memory; zeroing releases the backing store now
    // rather than whenever GC runs.
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}


interface Job {
  key: string;
  pageNumber: number;
  width: number;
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

  private static key(pageNumber: number, width: number) {
    return `${pageNumber}@${width}`;
  }

  setFocus(pageNumber: number): void {
    this.focusPage = pageNumber;
  }

  peek(pageNumber: number, width: number): string | undefined {
    return this.cache.peek(PageRenderer.key(pageNumber, width));
  }

  request(pageNumber: number, width: number): Promise<string> {
    const key = PageRenderer.key(pageNumber, width);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.inflight.get(key);
    if (pending) return pending;

    const promise = new Promise<string>((resolve, reject) => {
      this.queue.push({ key, pageNumber, width, resolve, reject });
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
          const blob = await renderPageToBlob(this.doc, job.pageNumber, job.width);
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
