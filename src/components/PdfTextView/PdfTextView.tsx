import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { extractPdfText, ocrScannedPages, pageForTextBlock, type ExtractProgress, type PdfText } from '../../services/pdfText/extract';
import { stopOcr } from '../../services/pdfText/ocr';
import type { Book } from '../../types/book';
import type { ReaderAction } from '../ReaderControls/ReaderControls';
import { TextReader } from '../TextReader/TextReader';
import { Button } from '../ui/Button';
import styles from './PdfTextView.module.scss';

interface PdfTextViewProps {
  book: Book;
  doc: PDFDocumentProxy;
  /** Cache key for this user's copy of the book. */
  textKey: string;
  /** 1-based PDF page to open at. */
  initialPage: number;
  /** Reports the PDF page being read, so progress and "Page view" stay in sync. */
  onPageChange: (page: number) => void;
  onPageView: () => void;
}

// Measured on recent iPhones with the self-hosted LSTM engine.
const OCR_SECONDS_PER_PAGE = 4;

function estimate(pages: number) {
  const minutes = Math.ceil((pages * OCR_SECONDS_PER_PAGE) / 60);
  return minutes <= 1 ? 'about a minute' : `about ${minutes} minutes`;
}

function Progress({ title, progress, onCancel }: { title: string; progress: ExtractProgress | null; onCancel?: () => void }) {
  const fraction = progress && progress.total > 0 ? progress.done / progress.total : 0;
  return (
    <div className={styles.status} role="status">
      <h2>{title}</h2>
      <div className={styles.track} aria-hidden>
        <span style={{ width: `${fraction * 100}%` }} />
      </div>
      {progress && (
        <p>
          {progress.done} of {progress.total} pages
        </p>
      )}
      {onCancel && (
        <Button variant="secondary" onClick={onCancel}>
          Stop
        </Button>
      )}
    </div>
  );
}

/**
 * A PDF read as reflowed text: the words are pulled out of the PDF (or read
 * from scanned pages with OCR) and re-typeset by the same reader as Word files.
 */
export function PdfTextView({ book, doc, textKey, initialPage, onPageChange, onPageView }: PdfTextViewProps) {
  const [text, setText] = useState<PdfText | null>(null);
  const [failed, setFailed] = useState(false);
  const [extracting, setExtracting] = useState<ExtractProgress | null>(null);
  const [ocr, setOcr] = useState<ExtractProgress | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const stopRequested = useRef(false);
  // Where to reopen after OCR adds text; set from page turns, read only in handlers.
  const currentPage = useRef(initialPage);
  const [resumePage, setResumePage] = useState(initialPage);

  useEffect(() => {
    let cancelled = false;
    extractPdfText(textKey, doc, (progress) => !cancelled && setExtracting(progress)).then(
      (result) => !cancelled && setText(result),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [doc, textKey]);

  useEffect(
    () => () => {
      stopRequested.current = true;
      void stopOcr();
    },
    [],
  );

  const runOcr = async () => {
    if (!text) return;
    stopRequested.current = false;
    setOcr({ done: 0, total: text.scannedPages.length });
    try {
      const updated = await ocrScannedPages(textKey, doc, text.scannedPages, setOcr, () => stopRequested.current);
      setResumePage(currentPage.current);
      setText(updated);
    } catch {
      setFailed(true);
    } finally {
      setOcr(null);
      void stopOcr();
    }
  };

  const extraActions: ReaderAction[] = useMemo(
    () => [{ key: 'page-view', label: 'Page view', icon: <BookOpen size={18} aria-hidden />, onClick: onPageView }],
    [onPageView],
  );

  if (failed) {
    return (
      <div className={styles.status}>
        <h2>Text view isn’t available for this book</h2>
        <p>Its text couldn’t be read.</p>
        <Button onClick={onPageView}>Back to page view</Button>
      </div>
    );
  }
  if (ocr) {
    return <Progress title="Reading scanned pages…" progress={ocr} onCancel={() => (stopRequested.current = true)} />;
  }
  if (!text) return <Progress title="Preparing text view…" progress={extracting} />;

  const scanned = text.scannedPages.length;
  const allScanned = scanned > 0 && scanned === doc.numPages;

  if (allScanned) {
    return (
      <div className={styles.status}>
        <h2>This book is made of scanned pages</h2>
        <p>
          To show it as text, Folio can read the pages with OCR on this device. That takes {estimate(scanned)} for{' '}
          {scanned} pages; you can stop at any time and continue later.
        </p>
        <div className={styles.actions}>
          <Button onClick={() => void runOcr()}>Read pages</Button>
          <Button variant="secondary" onClick={onPageView}>
            Back to page view
          </Button>
        </div>
      </div>
    );
  }

  const startBlock = text.firstBlockForPage[Math.max(0, resumePage - 1)] ?? 0;

  return (
    <>
      <TextReader
        // New text (after OCR) re-paginates everything; reopen at the same page.
        key={text.blockCount}
        book={book}
        doc={text}
        initialBlock={startBlock}
        onBlockChange={(block) => {
          const page = pageForTextBlock(text, block);
          currentPage.current = page;
          onPageChange(page);
        }}
        extraActions={extraActions}
        // Text view highlights anchor to paragraphs, so they're kept apart from page-view ones.
        highlightKey={`${textKey}:text`}
      />
      {scanned > 0 && !bannerDismissed && (
        <div className={styles.banner} role="status">
          <p>
            {scanned} scanned {scanned === 1 ? 'page isn’t' : 'pages aren’t'} in the text yet ({estimate(scanned)} to read).
          </p>
          <button type="button" onClick={() => void runOcr()}>
            Read them
          </button>
          <button type="button" className={styles.dismiss} aria-label="Dismiss" onClick={() => setBannerDismissed(true)}>
            <X size={16} aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}
