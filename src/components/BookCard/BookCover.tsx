import styles from './BookCover.module.scss';

interface BookCoverProps {
  title: string;
  author: string | null;
  coverUrl: string | null;
  size?: 'md' | 'lg';
}

/** Cover image, or a typeset placeholder when the PDF had no renderable first page. */
export function BookCover({ title, author, coverUrl, size = 'md' }: BookCoverProps) {
  return (
    <div className={`${styles.cover} ${styles[size]}`}>
      {coverUrl ? (
        <img src={coverUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        <div className={styles.placeholder}>
          <span className={styles.placeholderTitle}>{title}</span>
          {author && <span className={styles.placeholderAuthor}>{author}</span>}
        </div>
      )}
      <span className={styles.spine} aria-hidden />
    </div>
  );
}
