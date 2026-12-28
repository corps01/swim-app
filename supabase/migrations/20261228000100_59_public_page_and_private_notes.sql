-- Notes an instructor keeps for themselves about a student. Run after 58.
-- Re-runnable. Families have no read path: only the author can see a note.
begin;

create table if not exists public.instructor_student_notes (
  instructor_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  updated_at timestamptz not null default now(),
  primary key (instructor_id, child_id)
);
create index if not exists instructor_student_notes_child on public.instructor_student_notes(child_id);

alter table public.instructor_student_notes enable row level security;
revoke all on public.instructor_student_notes from public, anon, authenticated;
grant select, insert, update, delete on public.instructor_student_notes to authenticated;

drop policy if exists instructor_student_notes_owner on public.instructor_student_notes;
create policy instructor_student_notes_owner on public.instructor_student_notes for all to authenticated
  using (instructor_id = auth.uid() and public.auth_user_is_instructor())
  with check (instructor_id = auth.uid() and public.auth_user_is_instructor()
    and public.auth_user_is_instructor_for_child(child_id));

-- Two repairs to the public page. A course code enrolls without the instructor's approval, so the
-- page must not send it. Migration 53 made code previews sign-in only, which also blocked this page
-- for visitors; it already limits itself to published courses, so read availability directly.
do $$
declare
  definition text := pg_get_functiondef('public.get_public_instructor_page(uuid)'::regprocedure);
  cleaned text := regexp_replace(definition, '''class_code''\s*,\s*c\.class_code\s*,\s*', '');
begin
  if to_regprocedure('course_guard.class_slot_availability(text)') is null then
    raise exception 'Run migration 53 first';
  end if;
  cleaned := replace(cleaned, 'public.class_slot_availability(', 'course_guard.class_slot_availability(');
  if cleaned ~ '''class_code''' then raise exception 'Review get_public_instructor_page: it still returns a course code'; end if;
  if cleaned <> definition then execute cleaned; end if;
end $$;

notify pgrst, 'reload schema';
commit;
