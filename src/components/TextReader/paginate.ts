export interface TextMetrics {
  /** Size of the text area on one page, in CSS pixels. */
  width: number;
  height: number;
  fontSize: number;
}

export interface Pagination {
  pageCount: number;
  /** For each page, the block (top-level element) it starts in. */
  firstBlock: number[];
}

/** Space between CSS columns; any value works as long as rendering uses the same. */
export const COLUMN_GAP = 48;

export function columnStyle(metrics: TextMetrics) {
  return {
    width: `${metrics.width}px`,
    height: `${metrics.height}px`,
    columnWidth: `${metrics.width}px`,
    columnGap: `${COLUMN_GAP}px`,
    fontSize: `${metrics.fontSize}px`,
    '--page-content-height': `${metrics.height}px`,
  };
}

/**
 * Lets the browser break the document into pages: laid out as CSS columns
 * exactly one page wide and tall, every column is a page. Measured once in a
 * hidden copy; each page then shows the same layout shifted by whole columns.
 */
export function paginate(html: string, metrics: TextMetrics, flowClass: string): Pagination {
  const host = document.createElement('div');
  host.className = flowClass;
  Object.assign(host.style, columnStyle(metrics), {
    position: 'absolute',
    top: '0',
    left: '-100000px',
    visibility: 'hidden',
  });
  host.style.setProperty('--page-content-height', `${metrics.height}px`);
  host.innerHTML = html;
  document.body.appendChild(host);

  try {
    const stride = metrics.width + COLUMN_GAP;
    const pageCount = Math.max(1, Math.round((host.scrollWidth + COLUMN_GAP) / stride));

    const firstBlock = new Array<number>(pageCount).fill(-1);
    const children = [...host.children] as HTMLElement[];
    children.forEach((child, index) => {
      const page = Math.min(pageCount - 1, Math.max(0, Math.floor(child.offsetLeft / stride)));
      if (firstBlock[page] === -1) firstBlock[page] = index;
    });
    // A page that starts mid-paragraph belongs to the block carried over from before.
    for (let page = 0; page < pageCount; page++) {
      if (firstBlock[page] === -1) firstBlock[page] = page === 0 ? 0 : firstBlock[page - 1];
    }
    return { pageCount, firstBlock };
  } finally {
    host.remove();
  }
}

/** The page showing a given block: the last page that starts at or before it. */
export function pageForBlock(pagination: Pagination, block: number): number {
  let page = 0;
  for (let i = 0; i < pagination.firstBlock.length; i++) {
    if (pagination.firstBlock[i] <= block) page = i;
    else break;
  }
  return page;
}
