-- Folio schema. Paste into Supabase → SQL editor → Run.

create table public.books (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null,
  author      text,
  s3_key      text not null,
  cover_key   text,
  page_count  integer not null check (page_count > 0),
  file_size   bigint not null check (file_size > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index books_user_id_idx on public.books (user_id);

create table public.reading_progress (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id             uuid not null references public.books (id) on delete cascade,
  current_page        integer not null default 1 check (current_page > 0),
  progress_percentage numeric(5, 2) not null default 0,
  last_opened_at      timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (user_id, book_id)
);

create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger books_touch before update on public.books
  for each row execute function public.touch_updated_at();
create trigger reading_progress_touch before update on public.reading_progress
  for each row execute function public.touch_updated_at();

-- The anon key ships in the browser, so without these anyone holding it could
-- read or delete every user's rows. One rule per table: you only see your own.
alter table public.books enable row level security;
alter table public.reading_progress enable row level security;

create policy "Own books" on public.books
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Own progress" on public.reading_progress
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
