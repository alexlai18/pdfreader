// PDF.js fetches CMaps (CJK text) and standard font data at runtime, so they
// must be served as static files rather than bundled.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pdfjsRoot = dirname(require.resolve('pdfjs-dist/package.json'));
const target = join(process.cwd(), 'public', 'pdfjs');

mkdirSync(target, { recursive: true });
for (const dir of ['cmaps', 'standard_fonts']) {
  cpSync(join(pdfjsRoot, dir), join(target, dir), { recursive: true });
}
