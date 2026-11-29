# Folio — architecture notes

Review of the brief and the decisions behind Phase 1–2.

## 1. Architecture review

The proposed stack holds up for a small private group. Changes and clarifications:

| Area | Decision | Why |
| --- | --- | --- |
| Page flipping | `page-flip` (StPageFlip core) with our own React wrapper, **not** `react-pageflip` | See §2. |
| Backend API | Vercel serverless functions in `/api` (Phase 3) | No extra server to run; same deploy as the frontend. Only two endpoints need secrets: issue upload URL, issue download URL. Everything else is Supabase + RLS straight from the client. |
| Book metadata | Supabase Postgres + RLS, queried from the client with the anon key | RLS (`user_id = auth.uid()`) makes a bespoke CRUD API unnecessary. |
| Covers | Rendered client-side at upload (first page → JPEG, 480 px wide) and uploaded to S3 next to the PDF | No server-side PDF tooling needed. |
| PDF delivery | Short-lived pre-signed GET URL, opened by PDF.js with **range requests** | A 200 MB PDF opens after fetching only the pages being viewed. S3 CORS must expose `Accept-Ranges`, `Content-Range`, `Content-Length`. |
| Backend seam | `LibraryApi` interface (`src/services/api/types.ts`) | Phase 1–2 use an IndexedDB implementation so upload → library → reader works end-to-end today; Phase 3 adds a Supabase/S3 implementation and flips one line in `services/api/index.ts`. |

## 2. Limitations of PDF.js inside a page-flip component

1. **DOM ownership.** StPageFlip *moves* the page elements it's given into its own container and removes its root on `destroy()`. With `react-pageflip`, React owns those nodes, so any change to the children (adding pages, re-keying, unmounting) throws or desyncs. Its TypeScript props are also all-required and it doesn't react to size changes.
2. **No resize/orientation API.** The book can't change page size or switch between one- and two-page mode in place; it has to be rebuilt.
3. **Uniform page size.** All pages share one size; PDFs often mix sizes (cover vs. body, inserts).
4. **Height-agnostic `autoSize`.** In stretch mode the book's height is derived from its width (padding-bottom trick), so on a short, wide window it overflows unless the container width is constrained to fit the height.
5. **Rendering cost.** Rendering every page as a canvas up front is impossible for large PDFs (memory, especially iOS Safari's canvas limits).
6. **Gesture conflicts.** StPageFlip handles drag/swipe/corner clicks; tap zones and "tap centre to toggle controls" need to coexist without double-flipping.

## 3. Recommended integration (implemented)

- `PageFlipBook` creates bare `<div>` page elements **imperatively** (one per PDF page, cheap) and passes them to `PageFlip.loadFromHTML`. Page content is rendered into each element with **React portals**, so it doesn't matter where page-flip moves them.
- `computeBookLayout` decides single vs. spread and the exact page size that fits *both* width and height, preserving the PDF aspect ratio (taken from page 2, as covers are often a different shape). The container is sized to exactly 1 or 2 pages and page-flip's `minWidth` is set so its own orientation logic agrees. Any layout change (debounced resize) rebuilds the book at the current page; cached page images make that instant.
- Odd-sized pages are letterboxed with `object-fit: contain` on paper-coloured background.
- `PageRenderer` rasterises pages **on demand** to JPEG object URLs: one at a time, nearest to the current page first, dropping requests that drift > 8 pages away, with a 24-entry LRU (evicted URLs are revoked). Only pages inside a small window (2 behind / 4 ahead for spreads, 1 / 2 for single) mount an `<img>`; the rest show a paper placeholder.
- Images, not live canvases, sit inside the flipping pages: cheap to transform during the animation, and they survive remounts.
- Tap handling: page-flip's click-to-flip is disabled except on corners; the reader detects taps with pointer events (left 30% = back, right 30% = forward, middle = toggle controls) and defers a tick to skip taps that page-flip already turned into a corner flip. Drags and swipes stay with page-flip. Arrow / PageUp / PageDown / Space flip on desktop.
- With `showCover`, a closed book (cover alone on the right) is shifted half a page so it sits centred, and slides back when opened.

### Sharpness and margin trimming

- **Sharpness:** single-page (phone) mode renders at up to 3× pixel density, and spreads stop at 2×. Pages are encoded as JPEG at 95% quality.
- **Fill vs Fit:** Fill makes the paper take the whole screen with the PDF scaled inside it; Fit keeps the PDF's own shape.
- **Trimming margins (`services/pageTrim.ts`):**
  - Sample up to 12 pages, rendering each at 400 px and finding its text block from dark-pixel row and column counts. Speckles are ignored, as are solid lines right at the page edge (scan borders).
  - The book's crop size (in PDF points) is the 85th percentile of the text block sizes plus 3% padding.
  - Each page is cropped to that size, centred on its own text, so every page renders at the same scale even when page sizes or text positions differ.
  - A page with unusually large content gets a slightly bigger crop rather than losing content. The cover is never trimmed.
  - If trimming would save less than 6% of the page area, the book is shown untrimmed.

### Word documents

- **Conversion:** `.docx` files are converted to HTML on the device by `mammoth` (`services/docxService.ts`), which is loaded only when needed. Images stay embedded and get their real sizes written into the markup before layout. Old `.doc` files are rejected with a "save as .docx" message.
- **Pagination (`components/TextReader/paginate.ts`):** the HTML is laid out in a hidden copy as CSS columns exactly one page wide and tall, so the browser does the page breaking. Each page then shows the same layout shifted by a whole number of columns. Only pages near the current one hold a copy.
- **Page turning:** the same `PageFlipBook`, tap zones and controls as the PDF reader (`hooks/useReaderChrome.ts`). Controls show A− / A+ for text size.
- **Saving your place:** stored as the paragraph (top-level block) index, not a page number, because pages change with text size and screen size. `Book.pageCount` is the block count for Word files.
- **Known limits:** very long documents (hundreds of pages) do more layout work per page turn. Complex Word layouts (text boxes, multi-column sections, footnotes) come out simplified.

### Highlighting

- **Gesture (`components/Selection/useTextSelection.ts`):** hold for 450 ms on a word to start a selection, drag to extend, lift for the menu (four colours, Copy, and Remove for existing highlights). While selecting, finger and mouse moves are stopped in the capture phase so page-flip doesn't fold the page; end events still reach it so it never thinks a drag is stuck. Handles and the menu sit in an overlay above the book, outside page-flip's elements.
- **Engines (`components/Selection/types.ts`):** each reader maps screen points to its own text.
  - **PDF page view:** word boxes come from the PDF text layer (`services/pdfText/words.ts`). Each run is split into words using measured font proportions; scanned pages use OCR word boxes. Every page image sits in a box with the exact shape of the region it shows (`PageRenderer.peekRegion`, CSS container units), so page coordinates map straight onto the image even when trimmed or letterboxed. Highlights are drawn there as multiply-blended bands, and a selection stays on one page.
  - **Text reader (Word files, Text view):** positions are (block, character offset), and the word under the finger is found by caret hit-testing. Highlights are painted with the CSS Custom Highlight API, which adds no elements, so pages never re-break. Safari supports it from 17.2.
- **Storage (`services/highlightService.ts`):** per book on the device (IndexedDB `folio-highlights`), with page-view and text highlights kept separately because they anchor differently. Removed along with the book. Not synced in the cloud branch yet.

## 4. Component architecture

```
App (QueryClient, Auth, Router; reader + upload lazy-loaded)
├─ LoginPage
├─ AppLayout → Navigation
│  ├─ LibraryPage → BookGrid (shelf | grid) → BookCard → BookCover
│  └─ UploadPage → UploadDropzone, BookCover
└─ ReaderPage (loads Book + opened PDF)
   └─ BookReader (layout, tap zones, keyboard, controls visibility)
      ├─ PageFlipBook (imperative page-flip + portals)
      │  └─ PdfPage × N (memoised; image from PageRenderer when in window)
      └─ ReaderControls (back, title, fullscreen, slider, go-to-page)
```

Services: `pdfService` (PDF.js setup, open-book LRU of 2 documents, metadata + cover extraction), `pageRenderer` (render queue + image cache), `api/*` (backend seam), `libraryService` (sort/filter/recent), `uploadService` (validation incl. `%PDF-` magic bytes). Hooks: `useLibrary`, `useOpenedPdf`, `useReadingProgress` (1 s debounce, flush on hide/unmount), `useElementSize`, `useFullscreen`.

## 5. Performance risks (mobile especially)

- **iOS canvas memory** (~384 MB total, hard crash when exceeded): one canvas at a time, zeroed after encoding; DPR capped at 2; render width capped at 2000 px.
- **Decoded image memory**: only ~6–8 `<img>` elements live at once; 24 cached JPEG blobs ≈ 5–10 MB.
- **Main-thread jank during flips**: rendering is serialised and JPEG encoding is async; pages ahead are pre-rendered so a flip reveals an already-decoded image. `PdfPage` is memoised so a flip re-renders only pages entering/leaving the window.
- **Large PDFs**: page elements are plain divs (thousands are fine); in Phase 3 range requests avoid full downloads. Locally, IndexedDB currently loads the whole file into memory.
- **Repeated downloads**: the last 2 opened documents stay parsed in memory. Phase 3: cache by S3 key in Cache Storage, since pre-signed URLs change every time and defeat the HTTP cache.
- **Known gaps**: no pinch-zoom inside the book (page-flip owns touches); iPhone Safari has no Fullscreen API (the button hides itself; a home-screen PWA is already chrome-less); page-flip's hard-cover flip uses CSS 3D and can look flat in older WebKit.

## 6. Roadmap

| Phase | What | Where |
| --- | --- | --- |
| 1–2 | Library, upload, page-flip reader, pinch-to-zoom, installable app | `main` (done) |
| **3** | **Reflow text mode: words re-typeset to fit the screen, with OCR for scanned PDFs** | `main` (first version done; see below) |
| 4 | Cloud backend: Supabase auth + data, S3 + CloudFront | `phase-3-cloud` branch (written, untested; it was planned as Phase 3 before reflow took that slot) |

### Phase 3: reflow text mode

**Status:** first version built. The PDF reader has a **Text view** button that opens the book's text in the same reader as Word files (`components/PdfTextView`). Text is pulled from the PDF's text layer and rebuilt into paragraphs (`services/pdfText/reflow.ts`, with tests). Scanned pages can be read with on-device OCR, using Tesseract.js self-hosted under `/tesseract` (`services/pdfText/ocr.ts`). Results are cached per book in IndexedDB (`folio-text`), and OCR saves after every page so it can be stopped and resumed. Still to do: smarter column detection, footnotes, images in Text view, and more OCR languages.

The original plan follows.

**Goal:** a "Text" view alongside the page view. The book's words are re-typeset as live text sized for the phone, with adjustable font size, and still turned as pages with the page-flip animation. This is how a PDF can actually fill a phone screen: re-flowing the words, not scaling the page.

**1. Getting the words (two paths)**
- **PDFs with a text layer** (most digital PDFs): PDF.js `page.getTextContent()` gives every text run with its position, font size and font name. This is instant, exact and needs no OCR.
- **Scanned PDFs** (images of pages, with no text layer): OCR the rendered page on the device with **Tesseract.js** (WebAssembly). It runs offline once its files are cached (about 4 MB for the engine plus about 2–4 MB per language). Expect roughly 2–6 s per page on a recent iPhone. Text is detected per page, and the user sees an "is this scanned?" prompt rather than OCR silently running for minutes.
- **Detection:** a page counts as scanned when `getTextContent()` returns no (or almost no) characters but the page renders non-blank.

**2. Rebuilding the text (the hard part)**
Text runs come out as positioned fragments, not paragraphs. A heuristic pass per page:
- **Lines:** group runs into lines by baseline (y), then sort by x.
- **Columns:** detect columns from gaps in the x coordinates, then read column by column.
- **Paragraphs:** split where line spacing jumps, at first-line indents, or where a line ends well short of the column width. Rejoin words hyphenated across lines.
- **Headers and footers:** drop running headers, footers and page numbers that repeat in the same spot across pages.
- **Headings:** mark lines whose font size is clearly above the body size as headings.
- **Cache:** store the result per book in IndexedDB so each book is processed once.

Known limits: tables, equations, footnotes and complex magazine layouts won't reflow cleanly. Images are dropped in the first version, and those pages can link back to the page view. Quality depends on the PDF.

**3. Typesetting into pages**
- Lay the reflowed text into a container the size of one screen page, using CSS multi-column (`column-width` = page width). The browser then breaks the text into screen-sized pages, and the number of columns is the page count.
- Each column becomes one page element for page-flip, so the turn animation, swipes, taps and spreads all keep working.
- Re-paginate when the font size or screen size changes. Settings: font size, serif/sans, line spacing.

**4. Keeping your place**
- Keep a map from each reflowed page to the PDF page it came from. Switching between Page view and Text view keeps you at the same spot, and progress keeps being saved as PDF page numbers, so the library's progress stays correct.

**5. Performance**
- Extract text in the background, a few pages at a time, starting from the current page.
- OCR uses one Tesseract worker. Results are cached so a page is never processed twice.

**Suggested build order:** (a) text extraction plus paragraph rebuilding for digital PDFs, (b) typesetting and the Text view toggle, (c) font settings, (d) OCR for scanned pages.

## 7. Phase 4: cloud persistence (implemented on this branch)

Set-up steps: [BACKEND_SETUP.md](BACKEND_SETUP.md).

- **Backend switch:** `VITE_BACKEND=local | cloud` (`src/config.ts`). It picks both the auth service and the `LibraryApi` implementation. Local mode stays fully usable with no accounts.
- **Auth:** Supabase email + password with email confirmation off, which is the bare minimum. `AuthProvider` reads the stored session on load and follows `onAuthStateChange`.
- **Data:** `cloudApi` talks to Supabase directly with the anon key; row-level security limits every query to the signed-in user. Progress is an upsert on `(user_id, book_id)`.
- **Uploads:** client picks the book id → `POST /api/upload-url` (verifies the Supabase token, derives keys from the verified user id, returns 15-minute pre-signed PUTs) → browser PUTs the PDF and cover straight to S3 with XHR progress events → client inserts the `books` row. A failed step deletes any uploaded files.
- **Reading:** PDFs and covers load from CloudFront at stable URLs (`users/{uid}/{bookId}/…`), so CloudFront and the browser can cache them. PDF.js fetches the PDF in byte ranges.
- **Deletes:** the row is deleted first (progress cascades), then `POST /api/delete-book` removes the files on a best-effort basis.
- **Trade-off:** CDN URLs aren't signed. They can't be guessed, but anyone holding one can read the file. CloudFront signed URLs would close that gap at the cost of a signing call per open.
