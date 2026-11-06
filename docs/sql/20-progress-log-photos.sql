-- Add multi-photo support without changing progress_logs RLS or the public bucket.
-- Existing photo_url values are copied into the new array for timeline compatibility.
begin;

alter table public.progress_logs
  add column if not exists photo_urls text[] not null default '{}';

update public.progress_logs
set photo_urls = array[photo_url]
where photo_url is not null
  and coalesce(cardinality(photo_urls), 0) = 0;

alter table public.progress_logs
  drop constraint if exists progress_logs_photo_urls_max_five;
alter table public.progress_logs
  add constraint progress_logs_photo_urls_max_five
  check (cardinality(photo_urls) <= 5);

alter table public.progress_logs
  drop constraint if exists progress_logs_note_or_photo_required;
alter table public.progress_logs
  add constraint progress_logs_note_or_photo_required
  check (
    photo_url is not null
    or cardinality(photo_urls) > 0
    or (note is not null and btrim(note) <> '')
  );

commit;
