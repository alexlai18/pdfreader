import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, Search } from 'lucide-react';
import { BookGrid } from '../../components/BookGrid/BookGrid';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Spinner } from '../../components/ui/Spinner';
import { useBooks, useDeleteBook } from '../../hooks/useLibrary';
import { filterBooks, recentlyOpened, sortBooks } from '../../services/libraryService';
import type { Book, BookSort } from '../../types/book';
import styles from './LibraryPage.module.scss';

const SORT_LABELS: Record<BookSort, string> = {
  recent: 'Recently opened',
  title: 'Title',
  added: 'Date added',
};

export function LibraryPage() {
  const { data: books = [], isPending, isError, refetch } = useBooks();
  const deleteBook = useDeleteBook();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<BookSort>('recent');
  const [toRemove, setToRemove] = useState<Book | null>(null);

  const recent = useMemo(() => recentlyOpened(books, 6), [books]);
  const visible = useMemo(() => sortBooks(filterBooks(books, query), sort), [books, query, sort]);
  const searching = query.trim().length > 0;

  if (isPending) {
    return (
      <div className={styles.center}>
        <Spinner label="Loading library" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className={styles.center}>
        <p>We couldn’t load your library.</p>
        <Button variant="secondary" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (books.length === 0) {
    return (
      <div className={styles.empty}>
        <div className={styles.emptyIcon}>
          <BookOpen size={28} strokeWidth={1.5} aria-hidden />
        </div>
        <h1>Your library is empty</h1>
        <p>Add a PDF and it will open like a real book.</p>
        <Link to="/upload">
          <Button>Add your first book</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {!searching && recent.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Continue reading</h2>
          <BookGrid books={recent} variant="shelf" />
        </section>
      )}

      <section className={styles.section}>
        <div className={styles.toolbar}>
          <h1 className={styles.heading}>
            Library <span className={styles.count}>{books.length}</span>
          </h1>
          <div className={styles.controls}>
            <label className={styles.search}>
              <Search size={16} aria-hidden />
              <input
                type="search"
                placeholder="Search title or author"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search books"
              />
            </label>
            <select
              className={styles.sort}
              value={sort}
              onChange={(e) => setSort(e.target.value as BookSort)}
              aria-label="Sort books"
            >
              {(Object.keys(SORT_LABELS) as BookSort[]).map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {visible.length > 0 ? (
          <BookGrid books={visible} onRemove={setToRemove} />
        ) : (
          <p className={styles.noResults}>No books match “{query}”.</p>
        )}
      </section>

      <ConfirmDialog
        open={toRemove !== null}
        title="Remove book?"
        message={toRemove ? `“${toRemove.title}” and your reading progress will be deleted.` : ''}
        confirmLabel="Remove"
        destructive
        busy={deleteBook.isPending}
        onCancel={() => setToRemove(null)}
        onConfirm={() => {
          if (!toRemove) return;
          deleteBook.mutate(toRemove.id, { onSettled: () => setToRemove(null) });
        }}
      />
    </div>
  );
}
