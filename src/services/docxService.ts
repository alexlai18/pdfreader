import { LruCache } from '../utils/lruCache';

export interface DocxDocument {
  /** Sanitised-by-construction HTML from mammoth: its own small tag set, text escaped. */
  html: string;
  /** Top-level blocks (paragraphs, headings, lists, tables…), the unit progress is saved in. */
  blockCount: number;
  wordCount: number;
  /** Text of the first heading, if the document starts with one. */
  heading: string | null;
}

/**
 * Pins every image's intrinsic size into the markup. Pagination measures the
 * layout once, synchronously; an image without dimensions would be 0px tall
 * at that moment and push everything after it onto the wrong page later.
 */
async function sizeImages(container: HTMLElement): Promise<void> {
  const images = [...container.querySelectorAll('img')];
  await Promise.all(
    images.map(async (img) => {
      try {
        const probe = new Image();
        probe.src = img.src;
        await probe.decode();
        img.setAttribute('width', String(probe.naturalWidth));
        img.setAttribute('height', String(probe.naturalHeight));
      } catch {
        img.remove();
      }
    }),
  );
}

export async function convertDocx(data: ArrayBuffer): Promise<DocxDocument> {
  // Loaded on demand: the converter is only needed when a Word file is opened or added.
  const { default: mammoth } = await import('mammoth');
  const result = await mammoth.convertToHtml({ arrayBuffer: data }, { ignoreEmptyParagraphs: true });

  const container = document.createElement('div');
  container.innerHTML = result.value;
  await sizeImages(container);

  const first = container.firstElementChild;
  const text = container.textContent ?? '';
  return {
    html: container.innerHTML,
    blockCount: Math.max(1, container.children.length),
    wordCount: text.trim() ? text.trim().split(/\s+/).length : 0,
    heading: first && /^H[1-3]$/.test(first.tagName) ? first.textContent?.trim() || null : null,
  };
}

// Converting takes up to a second for long documents; reopening should be instant.
const converted = new LruCache<string, Promise<DocxDocument>>(2);

export function openDocx(key: string, load: () => Promise<ArrayBuffer>): Promise<DocxDocument> {
  const existing = converted.get(key);
  if (existing) return existing;
  const opening = load().then(convertDocx);
  converted.set(key, opening);
  opening.catch(() => converted.delete(key));
  return opening;
}

export function closeDocx(key: string): void {
  converted.delete(key);
}
