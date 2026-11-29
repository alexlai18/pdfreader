# Folio

A reader that opens your PDFs and Word documents like physical books — page-turn animations, two-page spreads, and a quiet, warm reading space. Inspired by Apple Books.

**Status:** this branch (`main`) is the **local version**: library, upload, the page-flip reader with pinch-to-zoom, installable as an app. Each device keeps its own library in the browser (IndexedDB); there are no accounts and no server. The cloud backend (Supabase + S3 + CloudFront) is on the [`phase-3-cloud`](https://github.com/alexlai18/pdfreader/tree/phase-3-cloud) branch. Design notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Getting started

Requires Node 20.19+ (`nvm use`).

```bash
npm install
npm run dev
```

Sign in with any email (local mode), add a PDF on the Add book screen, and open it from the library.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck and production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |

`postinstall` copies PDF.js CMaps and fonts into `public/pdfjs/`, and the Tesseract OCR engine and English data into `public/tesseract/`. Both folders are gitignored.

## Deploying (local version)

It's a static site, so no environment variables or server are needed.

- **Vercel:** import the repo. `vercel.json` sets the Vite preset, the rewrite that lets page links work on refresh, and cache headers.
- **Anywhere else:** run `npm run build`, upload `dist/`, and make sure unknown paths serve `index.html`.

HTTPS is required to install it as an app. Vercel provides it.

## Installing as an app

- **iPhone / iPad:** open the site in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → ⋮ → **Install app**.
- **Desktop Chrome / Edge:** use the install icon in the address bar.

The installed app opens full screen and works offline once it has loaded once. Books stay on that device: each phone or browser has its own library until the cloud branch is in use. Deleting the app or clearing the site's data deletes its books.

## Reading controls

- **Turn pages:** drag or swipe a page, tap the left or right fifth of the screen, or use ← → / PageUp / PageDown / Space.
- **Show/hide controls:** tap the middle of the screen (or move the mouse on desktop).
- **Jump:** drag the slider, or tap the page number to type one.
- **Word documents (.docx):** the text is re-typeset into pages that fit your screen. Use the A− / A+ buttons to change the text size; you stay on the same paragraph.
- **Text view (PDFs):** the **T** button re-typesets a PDF's words to fit your screen, like a Word document. Scanned pages can be read with OCR on the device (a few seconds a page, no internet or accounts needed). The book button goes back to the page view; your place is kept both ways.
- **Highlight:** press and hold a word, drag to select more (or drag the blue handles), then pick a colour or Copy. Tap a highlight to change its colour or remove it. Works on PDF pages (in their original look), Word documents and Text view. Scanned PDF pages can be highlighted after they've been read with OCR in Text view.
- **Zoom (PDFs):** pinch with two fingers, or use the magnifier button / `+` key / trackpad pinch on desktop. Pinch back out or tap ✕ to return to the book.

## Stack

React 19, TypeScript, Vite, React Router, TanStack Query, PDF.js (`pdfjs-dist` 4.x), StPageFlip (`page-flip`), SCSS modules, `react-zoom-pan-pinch`, `mammoth` (Word → HTML), `tesseract.js` (on-device OCR), `idb-keyval`, `lucide-react`.
