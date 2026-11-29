import { memo, useState } from 'react';
import { Link } from 'react-router';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import type { Book } from '../../types/book';
import { formatPercent } from '../../utils/format';
import { BookCover } from './BookCover';
import styles from './BookCard.module.scss';

interface BookCardProps {
  book: Book;
  size?: 'md' | 'lg';
  onRemove?: (book: Book) => void;
}

export const BookCard = memo(function BookCard({ book, size = 'md', onRemove }: BookCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const percent = book.progress?.progressPercentage ?? 0;
  const started = Boolean(book.progress && book.progress.currentPage > 1);

  return (
    <article className={styles.card}>
      <Link to={`/read/${book.id}`} className={styles.link} aria-label={`Read ${book.title}`}>
        <BookCover title={book.title} author={book.author} coverUrl={book.coverUrl} size={size} />
      </Link>

      <div className={styles.meta}>
        <div className={styles.text}>
          <h3 className={styles.title} title={book.title}>
            {book.title}
          </h3>
          {book.author && <p className={styles.author}>{book.author}</p>}
        </div>

        {onRemove && (
          <div className={styles.menuWrap}>
            <button
              type="button"
              className={styles.menuButton}
              aria-label={`Options for ${book.title}`}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <MoreHorizontal size={18} aria-hidden />
            </button>
            {menuOpen && (
              <div className={styles.menu} role="menu" onMouseLeave={() => setMenuOpen(false)}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRemove(book);
                  }}
                >
                  <Trash2 size={15} aria-hidden /> Remove
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={styles.progress}>
        {started ? (
          <>
            <div className={styles.bar} aria-hidden>
              <span style={{ width: `${percent}%` }} />
            </div>
            <span className={styles.percent}>{percent >= 100 ? 'Finished' : formatPercent(percent)}</span>
          </>
        ) : (
          <span className={styles.badge}>New</span>
        )}
      </div>
    </article>
  );
});
