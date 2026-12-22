-- Invite lookup happens after login. Share one failed-code budget across
-- course and availability previews, including calls from class_slot_open_days.
create schema if not exists course_guard;
revoke all on schema course_guard from public,anon,authenticated;
create table if not exists course_guard.misses (
  account uuid primary key references auth.users(id) on delete cascade,
  started timestamptz not null, failures integer not null
);
alter table course_guard.misses enable row level security;
create or replace function course_guard.check_code(code text) returns void
language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  recent course_guard.misses;
begin
  if caller is null then raise insufficient_privilege; end if;
  insert into course_guard.misses values(caller,clock_timestamp(),0) on conflict do nothing;
  select * into recent from course_guard.misses where account=caller for update;
  if recent.started <= clock_timestamp()-interval '5 minutes' then
    update course_guard.misses set failures=0, started=clock_timestamp() where account=caller;
  elsif recent.failures >= 5 then
    raise exception 'Too many incorrect course codes. Try again in five minutes.';
  end if;
  if not exists(select from public.classes where class_code=upper(trim(code))) then
    update course_guard.misses set failures=failures+1 where account=caller;
  end if;
end $$;
revoke all on function course_guard.check_code(text) from public,anon,authenticated;

do $$ begin
  if to_regprocedure('course_guard.get_class_by_code(text)') is null then
    alter function public.get_class_by_code(text) set schema course_guard;
  end if;
  if to_regprocedure('course_guard.class_slot_availability(text)') is null then
    alter function public.class_slot_availability(text) set schema course_guard;
  end if;
end $$;
revoke all on function course_guard.get_class_by_code(text),course_guard.class_slot_availability(text)
  from public,anon,authenticated;
create or replace function public.get_class_by_code(p_code text) returns json
language plpgsql security definer set search_path='' as $$
begin
  perform course_guard.check_code(p_code);
  return course_guard.get_class_by_code(p_code);
end $$;
create or replace function public.class_slot_availability(p_class_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform course_guard.check_code(p_class_code);
  return course_guard.class_slot_availability(p_class_code);
end $$;
revoke all on function public.get_class_by_code(text),public.class_slot_availability(text) from public,anon;
grant execute on function public.get_class_by_code(text),public.class_slot_availability(text) to authenticated;
