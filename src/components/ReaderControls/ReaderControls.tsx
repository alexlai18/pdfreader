import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, Crop, Expand, Maximize2, Minimize2, Shrink, ZoomIn } from 'lucide-react';
import type { ReaderPreferences } from '../../hooks/useReaderPreferences';
import { pageLabel, type BookMode } from '../../utils/bookLayout';
import styles from './ReaderControls.module.scss';

interface ReaderControlsProps {
  visible: boolean;
  title: string;
  author: string | null;
  pageIndex: number;
  pageCount: number;
  mode: BookMode;
  onSeek: (index: number) => void;
  onZoom: () => void;
  prefs: ReaderPreferences;
  onHoldChange: (holding: boolean) => void;
  fullscreen: { supported: boolean; isFullscreen: boolean; toggle: () => void };
}

export function ReaderControls({
  visible,
  title,
  author,
  pageIndex,
  pageCount,
  mode,
  onSeek,
  onZoom,
  prefs,
  onHoldChange,
  fullscreen,
}: ReaderControlsProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const sliderValue = draft ?? pageIndex + 1;

  const commitDraft = () => {
    if (draft !== null) onSeek(draft - 1);
    setDraft(null);
  };

  const onPageInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') setEditing(false);
    if (event.key !== 'Enter') return;
    const value = Number(event.currentTarget.value);
    if (Number.isFinite(value) && value >= 1 && value <= pageCount) onSeek(Math.round(value) - 1);
    setEditing(false);
  };

  const hold = {
    onPointerEnter: () => onHoldChange(true),
    onPointerLeave: () => onHoldChange(false),
    onFocus: () => onHoldChange(true),
    onBlur: () => onHoldChange(false),
  };

  return (
    <div className={`${styles.controls} ${visible ? styles.visible : ''}`} aria-hidden={!visible}>
      <div className={styles.top} {...hold}>
        <Link to="/" className={styles.iconButton} aria-label="Back to library" tabIndex={visible ? 0 : -1}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <div className={styles.titleBlock}>
          <span className={styles.title}>{title}</span>
          {author && <span className={styles.author}>{author}</span>}
        </div>
        <div className={styles.topActions}>
          <button
            type="button"
            className={styles.iconButton}
            onClick={prefs.toggleTrim}
            aria-label="Trim margins"
            aria-pressed={prefs.trim}
            title={prefs.trim ? 'Show full pages' : 'Trim margins'}
            tabIndex={visible ? 0 : -1}
          >
            <Crop size={18} aria-hidden />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={prefs.toggleFit}
            aria-label={prefs.fit === 'fill' ? 'Fit page' : 'Fill screen'}
            title={prefs.fit === 'fill' ? 'Fit page' : 'Fill screen'}
            tabIndex={visible ? 0 : -1}
          >
            {prefs.fit === 'fill' ? <Shrink size={18} aria-hidden /> : <Expand size={18} aria-hidden />}
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onZoom}
            aria-label="Zoom in"
            tabIndex={visible ? 0 : -1}
          >
            <ZoomIn size={19} aria-hidden />
          </button>
          {fullscreen.supported && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={fullscreen.toggle}
              aria-label={fullscreen.isFullscreen ? 'Exit full screen' : 'Full screen'}
              tabIndex={visible ? 0 : -1}
            >
              {fullscreen.isFullscreen ? <Minimize2 size={18} aria-hidden /> : <Maximize2 size={18} aria-hidden />}
            </button>
          )}
        </div>
      </div>

      <div className={styles.bottom} {...hold}>
        <input
          className={styles.slider}
          type="range"
          min={1}
          max={Math.max(1, pageCount)}
          value={sliderValue}
          onChange={(e) => setDraft(Number(e.target.value))}
          onPointerUp={commitDraft}
          onKeyUp={commitDraft}
          onBlur={commitDraft}
          aria-label="Page"
          tabIndex={visible ? 0 : -1}
          style={{ '--fill': `${pageCount > 1 ? ((sliderValue - 1) / (pageCount - 1)) * 100 : 100}%` } as CSSProperties}
        />
        {editing ? (
          <input
            className={styles.pageInput}
            type="number"
            inputMode="numeric"
            min={1}
            max={pageCount}
            defaultValue={pageIndex + 1}
            autoFocus
            onKeyDown={onPageInputKey}
            onBlur={() => setEditing(false)}
            aria-label={`Go to page (1–${pageCount})`}
          />
        ) : (
          <button
            type="button"
            className={styles.pageLabel}
            onClick={() => setEditing(true)}
            tabIndex={visible ? 0 : -1}
            aria-label="Go to page"
          >
            {draft !== null ? `${draft} of ${pageCount}` : pageLabel(pageIndex, pageCount, mode)}
          </button>
        )}
      </div>
    </div>
  );
}
