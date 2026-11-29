import type { Book } from '../../types/book';
import { BookCard } from '../BookCard/BookCard';
import styles from './BookGrid.module.scss';

interface BookGridProps {
  books: Book[];
  variant?: 'grid' | 'shelf';
  onRemove?: (book: Book) => void;
}

/** `shelf` is a single horizontally scrolling row of larger covers. */
export function BookGrid({ books, variant = 'grid', onRemove }: BookGridProps) {
  return (
    <ul className={`${styles.list} ${styles[variant]}`}>
      {books.map((book) => (
        <li key={book.id}>
          <BookCard book={book} onRemove={onRemove} size={variant === 'shelf' ? 'lg' : 'md'} />
        </li>
      ))}
    </ul>
  );
}
