export const MAX_FILE_SIZE = 200 * 1024 * 1024;

export type ValidationResult = { ok: true } | { ok: false; error: string };

export async function validatePdf(file: File): Promise<ValidationResult> {
  const looksLikePdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksLikePdf) return { ok: false, error: 'Only PDF files can be added.' };
  if (file.size === 0) return { ok: false, error: 'This file is empty.' };
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: `This file is larger than ${MAX_FILE_SIZE / 1024 / 1024} MB.` };
  }
  // Extensions and MIME types lie; the magic bytes don't.
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const magic = String.fromCharCode(...header);
  if (magic !== '%PDF-') return { ok: false, error: "This doesn't look like a valid PDF." };
  return { ok: true };
}
