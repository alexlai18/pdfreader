// Runtime files that libraries fetch by URL, so they must be served as static
// files rather than bundled: PDF.js CMaps and fonts, and the Tesseract OCR
// engine and English language data. Hosting them here (not on a CDN) keeps
// the installed app working offline.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = (pkg) => dirname(require.resolve(`${pkg}/package.json`));
const publicDir = join(process.cwd(), 'public');

const pdfjs = root('pdfjs-dist');
for (const dir of ['cmaps', 'standard_fonts']) {
  cpSync(join(pdfjs, dir), join(publicDir, 'pdfjs', dir), { recursive: true });
}

const tesseract = join(publicDir, 'tesseract');
mkdirSync(join(tesseract, 'core'), { recursive: true });
mkdirSync(join(tesseract, 'lang'), { recursive: true });
cpSync(join(root('tesseract.js'), 'dist', 'worker.min.js'), join(tesseract, 'worker.min.js'));
// Only the LSTM builds: that's the recognition mode we use.
const core = root('tesseract.js-core');
for (const file of readdirSync(core).filter((name) => /^tesseract-core(-[a-z]+)?-lstm\.(js|wasm|wasm\.js)$/.test(name))) {
  cpSync(join(core, file), join(tesseract, 'core', file));
}
cpSync(
  join(root('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'),
  join(tesseract, 'lang', 'eng.traineddata.gz'),
);
