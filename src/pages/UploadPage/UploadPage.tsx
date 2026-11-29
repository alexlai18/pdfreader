import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { BookCover } from '../../components/BookCard/BookCover';
import { UploadDropzone } from '../../components/UploadDropzone/UploadDropzone';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useUploadBook } from '../../hooks/useLibrary';
import { readBookFile, type BookFileInfo } from '../../services/bookFileService';
import { detectBookFile } from '../../services/uploadService';
import type { Book } from '../../types/book';
import { formatFileSize, titleFromFilename } from '../../utils/format';
import styles from './UploadPage.module.scss';

type Step =
  | { name: 'idle'; error?: string }
  | { name: 'reading'; file: File }
  | { name: 'ready'; file: File; info: BookFileInfo }
  | { name: 'uploading'; file: File; info: BookFileInfo; progress: number }
  | { name: 'done'; book: Book };

export function UploadPage() {
  const navigate = useNavigate();
  const upload = useUploadBook();
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');

  const info = step.name === 'ready' || step.name === 'uploading' ? step.info : null;
  const coverUrl = useMemo(() => (info?.cover ? URL.createObjectURL(info.cover) : null), [info]);
  useEffect(() => () => void (coverUrl && URL.revokeObjectURL(coverUrl)), [coverUrl]);

  const onFile = async (file: File) => {
    const detected = await detectBookFile(file);
    if (!detected.ok) {
      setStep({ name: 'idle', error: detected.error });
      return;
    }
    setStep({ name: 'reading', file });
    try {
      const parsed = await readBookFile(file, detected.format);
      setTitle(parsed.title ?? titleFromFilename(file.name));
      setAuthor(parsed.author ?? '');
      setStep({ name: 'ready', file, info: parsed });
    } catch {
      setStep({
        name: 'idle',
        error:
          detected.format === 'pdf'
            ? 'This PDF could not be opened. It may be damaged or password-protected.'
            : 'This Word document could not be opened. It may be damaged.',
      });
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (step.name !== 'ready') return;
    const { file, info: parsed } = step;
    setStep({ name: 'uploading', file, info: parsed, progress: 0 });
    upload.mutate(
      {
        input: {
          format: parsed.format,
          file,
          title: title.trim() || titleFromFilename(file.name),
          author: author.trim() || null,
          pageCount: parsed.pageCount,
          cover: parsed.cover,
        },
        onProgress: (progress) =>
          setStep((current) => (current.name === 'uploading' ? { ...current, progress } : current)),
      },
      {
        onSuccess: (book) => setStep({ name: 'done', book }),
        onError: () => setStep({ name: 'ready', file, info: parsed }),
      },
    );
  };

  const reset = () => {
    upload.reset();
    setStep({ name: 'idle' });
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Add a book</h1>
        <p>PDFs and Word documents are stored privately in your library.</p>
      </header>

      {step.name === 'idle' && (
        <>
          <UploadDropzone onFile={(file) => void onFile(file)} />
          {step.error && (
            <p className={styles.error} role="alert">
              <AlertCircle size={16} aria-hidden /> {step.error}
            </p>
          )}
        </>
      )}

      {step.name === 'reading' && (
        <div className={styles.reading}>
          <Spinner label="Reading PDF" />
          <p>Reading “{step.file.name}”…</p>
        </div>
      )}

      {(step.name === 'ready' || step.name === 'uploading') && (
        <form className={styles.preview} onSubmit={onSubmit}>
          <div className={styles.coverCol}>
            <BookCover title={title} author={author || null} coverUrl={coverUrl} size="lg" />
          </div>

          <div className={styles.details}>
            <button
              type="button"
              className={styles.close}
              onClick={reset}
              aria-label="Choose a different file"
              disabled={step.name === 'uploading'}
            >
              <X size={18} aria-hidden />
            </button>

            <label className={styles.field}>
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={step.name === 'uploading'} />
            </label>
            <label className={styles.field}>
              <span>Author</span>
              <input
                value={author}
                placeholder="Unknown"
                onChange={(e) => setAuthor(e.target.value)}
                disabled={step.name === 'uploading'}
              />
            </label>

            <dl className={styles.facts}>
              <div>
                <dt>{step.info.summary.label}</dt>
                <dd>{step.info.summary.value}</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{formatFileSize(step.file.size)}</dd>
              </div>
              <div>
                <dt>File</dt>
                <dd title={step.file.name}>{step.file.name}</dd>
              </div>
            </dl>

            {step.name === 'uploading' ? (
              <div className={styles.progress} role="progressbar" aria-valuenow={Math.round(step.progress * 100)}>
                <div className={styles.track}>
                  <span style={{ width: `${step.progress * 100}%` }} />
                </div>
                <span>{Math.round(step.progress * 100)}%</span>
              </div>
            ) : (
              <Button type="submit" className={styles.submit}>
                Add to library
              </Button>
            )}

            {upload.isError && (
              <p className={styles.error} role="alert">
                <AlertCircle size={16} aria-hidden /> Upload failed. Please try again.
              </p>
            )}
          </div>
        </form>
      )}

      {step.name === 'done' && (
        <div className={styles.done}>
          <CheckCircle2 size={40} strokeWidth={1.5} className={styles.doneIcon} aria-hidden />
          <h2>“{step.book.title}” is on your shelf</h2>
          <div className={styles.doneActions}>
            <Button onClick={() => navigate(`/read/${step.book.id}`)}>Start reading</Button>
            <Button variant="secondary" onClick={reset}>
              Add another
            </Button>
          </div>
          <Link to="/" className={styles.backLink}>
            Back to library
          </Link>
        </div>
      )}
    </div>
  );
}
