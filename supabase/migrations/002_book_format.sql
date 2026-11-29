-- Word document support. Run after 001_init.sql (Supabase → SQL editor → Run).
-- For Word files, page_count holds the number of top-level blocks (paragraphs,
-- headings, …) and reading_progress.current_page is a block index, since their
-- page count depends on screen and text size.
alter table public.books
  add column format text not null default 'pdf' check (format in ('pdf', 'docx'));
