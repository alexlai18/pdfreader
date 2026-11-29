import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { BookReader } from '../../components/BookReader/BookReader';
import { Spinner } from '../../components/ui/Spinner';
import { useBook } from '../../hooks/useLibrary';
import { useOpenedPdf } from '../../hooks/useOpenedPdf';
import { useReadingProgress } from '../../hooks/useReadingProgress';
import styles from './ReaderPage.module.scss';

export function ReaderPage() {
  const { bookId = '' } = useParams();
  const book = useBook(bookId);
  const pdf = useOpenedPdf(bookId);
  const pageCount = pdf.data?.doc.numPages ?? book.data?.pageCount ?? 0;
  const reportPage = useReadingProgress(bookId, pageCount);

  useEffect(() => {
    if (!book.data) return;
    const previous = document.title;
    document.title = `${book.data.title} · Folio`;
    return () => {
      document.title = previous;
    };
  }, [book.data]);

  if (book.isError || pdf.isError) {
    return (
      <div className={styles.status}>
        <p>This book couldn’t be opened.</p>
        <Link to="/" className={styles.back}>
          Back to library
        </Link>
      </div>
    );
  }

  if (!book.data || !pdf.data) {
    return (
      <div className={styles.status}>
        <Spinner label="Opening book" />
      </div>
    );
  }

  return (
    <BookReader
      book={book.data}
      pageCount={pdf.data.doc.numPages}
      aspectRatio={pdf.data.aspectRatio}
      renderer={pdf.data.renderer}
      initialPage={book.data.progress?.currentPage ?? 1}
      onPageChange={reportPage}
    />
  );
}
