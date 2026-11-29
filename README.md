# Folio

A PDF reader that opens your PDFs like physical books — page-turn animations, two-page spreads, and a quiet, warm reading space. Inspired by Apple Books.

**Status:** Phase 1 (frontend foundation) and Phase 2 (PDF reader) are done. Books are stored locally in the browser (IndexedDB) behind the same API interface that Supabase + S3 will implement in Phase 3. Design notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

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

`postinstall` copies PDF.js CMaps and standard fonts into `public/pdfjs/` (gitignored).

## Reading controls

- **Turn pages:** drag or swipe a page, click/tap the left or right third of the screen, or use ← → / PageUp / PageDown / Space.
- **Show/hide controls:** tap the middle of the screen (or move the mouse on desktop).
- **Jump:** drag the slider, or tap the page number to type one.

## Stack

React 19, TypeScript, Vite, React Router, TanStack Query, PDF.js (`pdfjs-dist` 4.x), StPageFlip (`page-flip`), SCSS modules, `idb-keyval`, `lucide-react`.
