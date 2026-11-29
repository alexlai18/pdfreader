import type { BookFormat } from '../types/book';

export const MAX_FILE_SIZE = 200 * 1024 * 1024;
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const ACCEPTED_FILE_TYPES = `application/pdf,.pdf,${DOCX_MIME},.docx`;

export type DetectionResult = { ok: true; format: BookFormat } | { ok: false; error: string };

function claimedFormat(file: File): BookFormat | 'doc' | null {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (file.type === DOCX_MIME || /\.docx$/i.test(file.name)) return 'docx';
  if (file.type === 'application/msword' || /\.doc$/i.test(file.name)) return 'doc';
  return null;
}

// Extensions and MIME types lie; the magic bytes don't. A .docx is a zip archive.
const MAGIC: Record<BookFormat, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  docx: [0x50, 0x4b, 0x03, 0x04], // PK\3\4
};

export async function detectBookFile(file: File): Promise<DetectionResult> {
  const format = claimedFormat(file);
  if (format === 'doc') {
    return { ok: false, error: 'Older .doc files aren’t supported. Open it in Word and save it as .docx first.' };
  }
  if (!format) return { ok: false, error: 'Only PDF and Word (.docx) files can be added.' };
  if (file.size === 0) return { ok: false, error: 'This file is empty.' };
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: `This file is larger than ${MAX_FILE_SIZE / 1024 / 1024} MB.` };
  }

  const expected = MAGIC[format];
  const header = new Uint8Array(await file.slice(0, expected.length).arrayBuffer());
  if (!expected.every((byte, i) => header[i] === byte)) {
    return { ok: false, error: format === 'pdf' ? "This doesn't look like a valid PDF." : "This doesn't look like a valid Word document." };
  }
  return { ok: true, format };
}
