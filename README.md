# Folio

A reader that opens your PDFs and Word documents like physical books — page-turn animations, two-page spreads, and a quiet, warm reading space. Inspired by Apple Books.

**Status:** this branch (`phase-3-cloud`) adds the cloud backend on top of `main`'s local version: Supabase auth and database, S3 + CloudFront for files, and Vercel functions for upload signing. The code is written but not yet tested against real accounts. Design notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Account setup: [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md).

## Getting started

Requires Node 20.19+ (`nvm use`).

```bash
npm install
npm run dev
```

With `VITE_BACKEND=local` in `.env.local`, everything stays in your browser: sign in with any email, add a PDF, and open it from the library. For cloud mode, follow [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md) and copy [.env.example](.env.example) to `.env.local`.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck and production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |

`postinstall` copies PDF.js CMaps and fonts into `public/pdfjs/`, and the Tesseract OCR engine and English data into `public/tesseract/`. Both folders are gitignored.

## Deploying

- **Cloud mode (default):** import the repo into Vercel and add the environment variables from [.env.example](.env.example). See [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md).
- **Local mode on this branch:** set `VITE_BACKEND=local` and no other variables are needed.
- **Vercel:** `vercel.json` sets the Vite preset, the rewrite that lets page links work on refresh (except `/api`), and cache headers.
- **Anywhere else:** run `npm run build`, upload `dist/`, and make sure unknown paths serve `index.html`.

HTTPS is required to install it as an app. Vercel provides it.

## Installing as an app

- **iPhone / iPad:** open the site in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → ⋮ → **Install app**.
- **Desktop Chrome / Edge:** use the install icon in the address bar.

The installed app opens full screen and works offline once it has loaded once. In cloud mode, books follow your account across devices. In local mode they stay on that device, and deleting the app or clearing the site's data deletes them.

## Reading controls

- **Turn pages:** drag or swipe a page, tap the left or right fifth of the screen, or use ← → / PageUp / PageDown / Space.
- **Show/hide controls:** tap the middle of the screen (or move the mouse on desktop).
- **Jump:** drag the slider, or tap the page number to type one.
- **Word documents (.docx):** the text is re-typeset into pages that fit your screen. Use the A− / A+ buttons to change the text size; you stay on the same paragraph.
- **Text view (PDFs):** the **T** button re-typesets a PDF's words to fit your screen, like a Word document. Scanned pages can be read with OCR on the device (a few seconds a page, no internet or accounts needed). The book button goes back to the page view; your place is kept both ways.
- **Highlight:** press and hold a word, drag to select more (or drag the blue handles), then pick a colour or Copy. Tap a highlight to change its colour or remove it. Works on PDF pages (in their original look), Word documents and Text view. Scanned PDF pages can be highlighted after they've been read with OCR in Text view.
- **Zoom (PDFs):** pinch with two fingers, or use the magnifier button / `+` key / trackpad pinch on desktop. Pinch back out or tap ✕ to return to the book.

## Stack

React 19, TypeScript, Vite, React Router, TanStack Query, PDF.js (`pdfjs-dist` 4.x), StPageFlip (`page-flip`), SCSS modules, `react-zoom-pan-pinch`, `mammoth` (Word → HTML), `tesseract.js` (on-device OCR), `lucide-react`, Supabase (`@supabase/supabase-js`), AWS SDK v3 (S3 pre-signing), `idb-keyval` for local mode.
