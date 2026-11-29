import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Type } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { useUser } from '../../auth/useAuth';
import { BookReader } from '../../components/BookReader/BookReader';
import type { ReaderAction } from '../../components/ReaderControls/ReaderControls';
import { TextReader } from '../../components/TextReader/TextReader';
import { Spinner } from '../../components/ui/Spinner';
import { highlightKeys } from '../../hooks/useHighlights';
import { useBook } from '../../hooks/useLibrary';
import { useOpenedDocx } from '../../hooks/useOpenedDocx';
import { useOpenedPdf } from '../../hooks/useOpenedPdf';
import { useReadingProgress } from '../../hooks/useReadingProgress';
import { PageWordSource } from '../../services/pdfText/wordSource';
import type { Book } from '../../types/book';
import styles from './ReaderPage.module.scss';

function Status({ children }: { children: ReactNode }) {
  return <div className={styles.status}>{children}</div>;
}

function OpenFailed() {
  return (
    <Status>
      <p>This book couldn’t be opened.</p>
      <Link to="/" className={styles.back}>
        Back to library
      </Link>
    </Status>
  );
}

const Opening = () => (
  <Status>
    <Spinner label="Opening book" />
  </Status>
);

// Text view brings in the paragraph rebuilder and OCR; load it only when asked for.
const PdfTextView = lazy(() =>
  import('../../components/PdfTextView/PdfTextView').then((m) => ({ default: m.PdfTextView })),
);

function PdfScreen({ book }: { book: Book }) {
  const user = useUser();
  const pdf = useOpenedPdf(book.id);
  const reportPage = useReadingProgress(book.id, pdf.data?.doc.numPages ?? book.pageCount);
  const [view, setView] = useState<{ kind: 'page' | 'text'; page: number }>({
    kind: 'page',
    page: book.progress?.currentPage ?? 1,
  });
  // Latest page from either view, so switching views keeps your place.
  const lastPage = useRef(view.page);

  const onPageChange = useCallback(
    (page: number) => {
      lastPage.current = page;
      reportPage(page);
    },
    [reportPage],
  );
  const showPages = useCallback(() => setView({ kind: 'page', page: lastPage.current }), []);
  const doc = pdf.data?.doc;
  // A fresh source each time page view opens, so pages OCR'd in Text view gain their words.
  const wordSource = useMemo(
    () => (doc && view.kind === 'page' ? new PageWordSource(doc, `${user.id}:${book.id}`) : null),
    [doc, view.kind, user.id, book.id],
  );
  const textActions: ReaderAction[] = useMemo(
    () => [
      {
        key: 'text-view',
        label: 'Text view',
        icon: <Type size={18} aria-hidden />,
        onClick: () => setView({ kind: 'text', page: lastPage.current }),
      },
    ],
    [],
  );

  if (pdf.isError) return <OpenFailed />;
  if (!pdf.data || (view.kind === 'page' && !wordSource)) return <Opening />;
  if (view.kind === 'text') {
    return (
      <Suspense fallback={<Opening />}>
        <PdfTextView
          book={book}
          doc={pdf.data.doc}
          textKey={`${user.id}:${book.id}`}
          initialPage={view.page}
          onPageChange={onPageChange}
          onPageView={showPages}
        />
      </Suspense>
    );
  }
  return (
    <BookReader
      book={book}
      pageCount={pdf.data.doc.numPages}
      aspectRatio={pdf.data.aspectRatio}
      renderer={pdf.data.renderer}
      initialPage={view.page}
      onPageChange={onPageChange}
      extraActions={textActions}
      wordSource={wordSource!}
      highlightKey={highlightKeys.pdfPages(user.id, book.id)}
    />
  );
}

function DocxScreen({ book }: { book: Book }) {
  const user = useUser();
  const docx = useOpenedDocx(book.id);
  // Progress is saved in blocks (paragraphs), which don't change with text size.
  const reportBlock = useReadingProgress(book.id, docx.data?.blockCount ?? book.pageCount);
  if (docx.isError) return <OpenFailed />;
  if (!docx.data) return <Opening />;
  return (
    <TextReader
      book={book}
      doc={docx.data}
      initialBlock={Math.max(0, (book.progress?.currentPage ?? 1) - 1)}
      onBlockChange={(block) => reportBlock(block + 1)}
      highlightKey={highlightKeys.text(user.id, book.id)}
    />
  );
}

export function ReaderPage() {
  const { bookId = '' } = useParams();
  const book = useBook(bookId);

  useEffect(() => {
    if (!book.data) return;
    const previous = document.title;
    document.title = `${book.data.title} · Folio`;
    return () => {
      document.title = previous;
    };
  }, [book.data]);

  if (book.isError) return <OpenFailed />;
  if (!book.data) return <Opening />;
  return book.data.format === 'docx' ? <DocxScreen book={book.data} /> : <PdfScreen book={book.data} />;
}
