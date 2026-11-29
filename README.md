# Folio

A PDF reader that opens your PDFs like physical books — page-turn animations, two-page spreads, and a quiet, warm reading space. Inspired by Apple Books.

**Status:** Phases 1–2 are done (library, upload, page-flip reader with pinch-to-zoom). The Phase 3 cloud code is written but not yet tested against real accounts: (Supabase auth + database, S3 + CloudFront for files, Vercel functions for upload signing). Design notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Account setup: [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md).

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

`postinstall` copies PDF.js CMaps and standard fonts into `public/pdfjs/` (gitignored).

## Reading controls

- **Turn pages:** drag or swipe a page, click/tap the left or right third of the screen, or use ← → / PageUp / PageDown / Space.
- **Show/hide controls:** tap the middle of the screen (or move the mouse on desktop).
- **Jump:** drag the slider, or tap the page number to type one.
- **Zoom:** pinch with two fingers, or use the magnifier button / `+` key / trackpad pinch on desktop. Pinch back out or tap ✕ to return to the book.

## Stack

React 19, TypeScript, Vite, React Router, TanStack Query, PDF.js (`pdfjs-dist` 4.x), StPageFlip (`page-flip`), SCSS modules, `react-zoom-pan-pinch`, `lucide-react`, Supabase (`@supabase/supabase-js`), AWS SDK v3 (S3 pre-signing), `idb-keyval` for local mode.
