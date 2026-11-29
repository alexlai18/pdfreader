import { useEffect, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { BookReader } from '../../components/BookReader/BookReader';
import { TextReader } from '../../components/TextReader/TextReader';
import { Spinner } from '../../components/ui/Spinner';
import { useBook } from '../../hooks/useLibrary';
import { useOpenedDocx } from '../../hooks/useOpenedDocx';
import { useOpenedPdf } from '../../hooks/useOpenedPdf';
import { useReadingProgress } from '../../hooks/useReadingProgress';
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

function PdfScreen({ book }: { book: Book }) {
  const pdf = useOpenedPdf(book.id);
  const reportPage = useReadingProgress(book.id, pdf.data?.doc.numPages ?? book.pageCount);
  if (pdf.isError) return <OpenFailed />;
  if (!pdf.data) return <Opening />;
  return (
    <BookReader
      book={book}
      pageCount={pdf.data.doc.numPages}
      aspectRatio={pdf.data.aspectRatio}
      renderer={pdf.data.renderer}
      initialPage={book.progress?.currentPage ?? 1}
      onPageChange={reportPage}
    />
  );
}

function DocxScreen({ book }: { book: Book }) {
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
