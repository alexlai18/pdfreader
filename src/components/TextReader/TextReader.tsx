import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AArrowDown, AArrowUp } from 'lucide-react';
import { useElementSize } from '../../hooks/useElementSize';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useHighlights } from '../../hooks/useHighlights';
import { useControlsVisibility, useFlipKeys, useTapZones } from '../../hooks/useReaderChrome';
import { TEXT_SIZE_MAX, TEXT_SIZE_MIN, useTextSize } from '../../hooks/useTextSize';
/** What the text reader needs from a Word file or a PDF's extracted text. */
export interface TextDocument {
  html: string;
  blockCount: number;
}
import type { Book } from '../../types/book';
import { computeBookLayout, renderWindow, visiblePageIndexes, type BookMode } from '../../utils/bookLayout';
import { PageFlipBook, type PageFlipHandle } from '../PageFlip/PageFlipBook';
import { ReaderControls, type ReaderAction } from '../ReaderControls/ReaderControls';
import { SelectionOverlay } from '../Selection/SelectionOverlay';
import { useTextSelection } from '../Selection/useTextSelection';
import { createTextSelectionEngine, paintTextHighlights } from './textSelectionEngine';
import { COLUMN_GAP, columnStyle, pageForBlock, paginate, type TextMetrics } from './paginate';
import styles from './TextReader.module.scss';

interface TextReaderProps {
  book: Book;
  doc: TextDocument;
  /** 0-based block to open at. */
  initialBlock: number;
  /** Reports the 0-based first block on screen. */
  onBlockChange: (block: number) => void;
  /** Extra top-bar buttons, e.g. "Page view" when reading a PDF as text. */
  extraActions?: ReaderAction[];
  /** Where this text's highlights are stored. */
  highlightKey: string;
}

/** Text pages are shaped like a paperback; in practice they fill the screen. */
const PAGE_RATIO = 0.68;
/** Line length cap, in multiples of the font size (~65–70 characters). */
const MEASURE_EM = 34;

function textMetrics(pageWidth: number, pageHeight: number, fontSize: number): TextMetrics & { left: number; top: number } {
  const sidePadding = Math.max(24, (pageWidth - fontSize * MEASURE_EM) / 2);
  const top = pageWidth < 500 ? 28 : 48;
  const bottom = pageWidth < 500 ? 44 : 60;
  return {
    left: sidePadding,
    top,
    width: Math.max(100, Math.floor(pageWidth - sidePadding * 2)),
    height: Math.max(100, Math.floor(pageHeight - top - bottom)),
    fontSize,
  };
}

interface TextPageProps {
  html: string;
  metrics: ReturnType<typeof textMetrics>;
  index: number;
  active: boolean;
  side: 'left' | 'right' | 'none';
}

const TextPage = memo(function TextPage({ html, metrics, index, active, side }: TextPageProps) {
  return (
    <div className={`${styles.page} ${side === 'none' ? '' : styles[side]}`}>
      {active && (
        <div
          className={styles.viewport}
          style={{ left: metrics.left, top: metrics.top, width: metrics.width, height: metrics.height }}
        >
          <div
            className={styles.flow}
            style={{
              ...(columnStyle(metrics) as CSSProperties),
              transform: `translateX(${-index * (metrics.width + COLUMN_GAP)}px)`,
            }}
            // mammoth emits only its own tag set with text escaped; nothing executable.
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      )}
      <span className={styles.folio}>{index + 1}</span>
    </div>
  );
});

function sideFor(index: number, mode: BookMode) {
  if (mode !== 'spread') return 'none' as const;
  return index === 0 || index % 2 === 0 ? ('right' as const) : ('left' as const);
}

/** Reader for Word documents: the text is re-typeset into screen-sized pages. */
export function TextReader({
  book,
  doc,
  initialBlock,
  onBlockChange,
  extraActions = [],
  highlightKey,
}: TextReaderProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlipHandle>(null);

  const controls = useControlsVisibility();
  const highlights = useHighlights(highlightKey);
  const selectionEngine = useMemo(() => createTextSelectionEngine(styles.flow), []);
  const textSelection = useTextSelection({
    stageRef,
    flipRef,
    engine: selectionEngine,
    highlights,
    onStart: controls.hide,
  });
  const { selection, clear: clearSelection } = textSelection;
  const textSize = useTextSize();
  const fullscreen = useFullscreen(rootRef);
  const size = useElementSize(stageRef);
  const stageWidth = size?.width ?? 0;
  const stageHeight = size?.height ?? 0;
  const layout = useMemo(
    () => (stageWidth > 0 ? computeBookLayout(stageWidth, stageHeight, PAGE_RATIO, 'fill') : null),
    [stageWidth, stageHeight],
  );
  const metrics = useMemo(
    () => (layout ? textMetrics(layout.pageWidth, layout.pageHeight, textSize.size) : null),
    [layout, textSize.size],
  );
  const pagination = useMemo(() => (metrics ? paginate(doc.html, metrics, styles.flow) : null), [doc.html, metrics]);

  // Where you are is a block (paragraph), because page numbers change with
  // text size and screen. `page` is only trusted for the pagination it was set in.
  const [position, setPosition] = useState<{ block: number; page: number | null; pagination: unknown }>({
    block: initialBlock,
    page: null,
    pagination: null,
  });
  const pageIndex = pagination
    ? position.pagination === pagination && position.page !== null
      ? position.page
      : pageForBlock(pagination, position.block)
    : 0;

  const onFlip = useCallback(
    (index: number) => {
      if (!pagination) return;
      const block = pagination.firstBlock[index] ?? 0;
      setPosition({ block, page: index, pagination });
      onBlockChange(block);
      clearSelection();
    },
    [onBlockChange, pagination, clearSelection],
  );

  useFlipKeys(flipRef);
  const tapZones = useTapZones({ flipRef, controls, onTap: textSelection.handleTap });

  const actions: ReaderAction[] = [
    {
      key: 'smaller',
      label: 'Smaller text',
      icon: <AArrowDown size={19} aria-hidden />,
      onClick: textSize.smaller,
      disabled: textSize.size <= TEXT_SIZE_MIN,
    },
    {
      key: 'larger',
      label: 'Larger text',
      icon: <AArrowUp size={19} aria-hidden />,
      onClick: textSize.larger,
      disabled: textSize.size >= TEXT_SIZE_MAX,
    },
    ...extraActions,
  ];

  // Repaint after every render: page copies come and go as you turn pages.
  const selectionRange = selection && !selection.highlight ? selection.range : null;
  useLayoutEffect(
    () => paintTextHighlights(rootRef.current, styles.flow, highlights.highlights, selectionRange),
    [highlights.highlights, selectionRange, pageIndex, pagination, metrics],
  );

  const pageCount = pagination?.pageCount ?? 1;
  const mode = layout?.mode ?? 'single';
  const [first, last] = renderWindow(pageIndex, pageCount, mode);
  const visible = visiblePageIndexes(pageIndex, pageCount, mode);

  return (
    <div ref={rootRef} className={styles.reader}>
      <div ref={stageRef} className={styles.stage} {...tapZones}>
        {layout && metrics && pagination && (
          <div
            className={styles.book}
            style={{
              width: layout.mode === 'spread' ? layout.pageWidth * 2 : layout.pageWidth,
              height: layout.pageHeight,
            }}
          >
            <PageFlipBook
              // A new text size re-breaks every page; rebuild so the book opens
              // at the current paragraph even if the page count is unchanged.
              key={metrics.fontSize}
              ref={flipRef}
              pageCount={pagination.pageCount}
              pageWidth={layout.pageWidth}
              pageHeight={layout.pageHeight}
              mode={layout.mode}
              startIndex={pageIndex}
              renderPage={(index) => (
                <TextPage
                  html={doc.html}
                  metrics={metrics}
                  index={index}
                  active={index >= first && index <= last}
                  side={sideFor(index, layout.mode)}
                />
              )}
              onFlip={onFlip}
              onStateChange={(state) => {
                if (state === 'flipping' || state === 'user_fold') controls.hide();
              }}
            />
          </div>
        )}
      </div>

      {selection && (
        <SelectionOverlay
          engine={selectionEngine}
          selection={selection}
          onMoveEnd={textSelection.moveEnd}
          onColor={textSelection.applyColor}
          onCopy={textSelection.copy}
          onRemove={textSelection.removeHighlight}
        />
      )}

      <ReaderControls
        visible={controls.visible}
        title={book.title}
        author={book.author}
        pageIndex={visible[0] ?? pageIndex}
        pageCount={pageCount}
        mode={mode}
        onSeek={(index) => flipRef.current?.turnToPage(index)}
        actions={actions}
        onHoldChange={controls.onHoldChange}
        fullscreen={fullscreen}
      />
    </div>
  );
}
