import type { PDFDocumentProxy } from 'pdfjs-dist';
import { cachedOcrWords } from './extract';
import { pdfPageWords, type WordBox } from './words';

/**
 * Word positions per page for selection and highlights, loaded on demand and
 * kept for the session. Falls back to OCR words for scanned pages that have
 * been read in Text view.
 */
export class PageWordSource {
  private readonly doc: PDFDocumentProxy;
  private readonly textKey: string;
  private readonly loading = new Map<number, Promise<WordBox[]>>();
  private readonly loaded = new Map<number, WordBox[]>();

  constructor(doc: PDFDocumentProxy, textKey: string) {
    this.doc = doc;
    this.textKey = textKey;
  }

  peek(pageNumber: number): WordBox[] | undefined {
    return this.loaded.get(pageNumber);
  }

  get(pageNumber: number): Promise<WordBox[]> {
    let pending = this.loading.get(pageNumber);
    if (!pending) {
      pending = pdfPageWords(this.doc, pageNumber)
        .then(async (words) => (words.length > 0 ? words : ((await cachedOcrWords(this.textKey, pageNumber)) ?? [])))
        .catch(() => [] as WordBox[])
        .then((words) => {
          this.loaded.set(pageNumber, words);
          return words;
        });
      this.loading.set(pageNumber, pending);
    }
    return pending;
  }
}
