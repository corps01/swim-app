-- Requires 64. Marks one Session complete after it ends. This never reads as attendance or a health check and never changes them.
-- Safe to replay.
begin;

-- One open row for each Session. Undoing closes the row and keeps it.
create table if not exists public.session_completions(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  base_date date not null, base_start time not null,
  completed_at timestamptz not null default now(), completed_by uuid not null references public.profiles(id),
  undone_at timestamptz, undone_by uuid references public.profiles(id), undo_note text check (char_length(undo_note)<=500)
);
create unique index if not exists session_completions_one on public.session_completions(class_id,base_date,base_start) where undone_at is null;
create index if not exists session_completions_session on public.session_completions(class_id,base_date,base_start);
alter table public.session_completions enable row level security;
revoke all on public.session_completions from public,anon,authenticated;
grant select on public.session_completions to service_role;

-- What is still missing for each student in Sessions that have ended. An absent student needs no health check or progress note.
-- A progress post belongs to the Session it follows: from its start until that student's next one, at most seven days.
create or replace function private.session_records(p_course uuid, p_from date, p_to date)
returns table(base_date date, base_start time, session_date date, child_id uuid, student text, unmarked boolean, buds_missing boolean, note_missing boolean)
language sql stable security definer set search_path='' as $$
  with booked as (
    select s.*,least(s.starts_at+interval '7 days',lead(s.starts_at) over (partition by s.child_id order by s.starts_at)) as until
    from private.student_sessions(p_course,p_from,p_to+7) s where not s.cancelled
  ), daily as (
    select cf.template_id from public.class_forms cf join public.form_templates ft on ft.id=cf.template_id and ft.is_active
    where cf.class_id=p_course and exists(select from public.form_template_questions tq join public.question_bank qb on qb.id=tq.question_id
      where tq.template_id=cf.template_id and qb.category='isr_buds')
  )
  select b.base_date,b.base_start,b.session_date,b.child_id,concat_ws(' ',ch.first_name,ch.last_name),a.mark is null,
    a.mark is distinct from 'absent' and exists(select from daily d where not exists(select from public.form_submissions fs
      where fs.class_id=p_course and fs.child_id=b.child_id and fs.template_id=d.template_id
        and coalesce(fs.session_date,(fs.signed_at at time zone c.timezone)::date)=b.session_date)),
    a.mark is distinct from 'absent' and not exists(select from public.progress_logs l
      where l.child_id=b.child_id and l.instructor_id=c.instructor_id and (l.class_id=p_course or l.class_id is null) and l.created_at>=b.starts_at and l.created_at<b.until)
  from booked b join public.classes c on c.id=p_course join public.children ch on ch.id=b.child_id
  left join public.attendance_logs a on a.class_id=p_course and a.child_id=b.child_id and a.session_date=b.session_date
  where b.session_date between p_from and p_to and b.ends_at<=now()
    -- Nothing is missing from before the student joined.
    and (b.added or exists(select from private.past_sessions h where h.class_id=p_course and h.child_id=b.child_id and h.base_date=b.base_date and h.base_start=b.base_start)
      or case when c.slot_interval_minutes is null then exists(select from public.child_instructor_relationships e where e.class_id=p_course and e.child_id=b.child_id and e.created_at<b.ends_at)
        else exists(select from public.class_slot_assignments s where s.class_id=p_course and s.child_id=b.child_id and s.day_of_week=extract(isodow from b.base_date) and s.slot_start_time=b.base_start and s.created_at<b.ends_at) end)
$$;

create or replace function private.completion_json(p_course uuid, p_date date, p_start time, p_missing jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('class_id',p_course,'base_date',p_date,'base_start',to_char(p_start,'HH24:MI'),
    'completed_at',(select completed_at from public.session_completions where class_id=p_course and base_date=p_date and base_start=p_start and undone_at is null),
    'missing',p_missing,
    'history',(select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'completed_at',h.completed_at,'undone_at',h.undone_at,'note',h.undo_note) order by h.completed_at),'[]')
      from public.session_completions h where h.class_id=p_course and h.base_date=p_date and h.base_start=p_start and h.undone_at is not null))
$$;
create or replace function private.missing_json(p_course uuid, p_from date, p_to date)
returns table(base_date date, base_start time, missing jsonb) language sql stable security definer set search_path='' as $$
  select r.base_date,r.base_start,jsonb_build_object(
    'attendance',coalesce(jsonb_agg(r.student order by r.student) filter(where r.unmarked),'[]'),
    'buds',coalesce(jsonb_agg(r.student order by r.student) filter(where r.buds_missing),'[]'),
    'progress',coalesce(jsonb_agg(r.student order by r.student) filter(where r.note_missing),'[]'))
  from private.session_records(p_course,p_from,p_to) r group by r.base_date,r.base_start
$$;

-- Ended Sessions that had students, with their completion and missing records.
create or replace function public.get_session_completions(p_from date, p_to date, p_class_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.profiles where id=auth.uid() and role='instructor') then raise exception 'Sign in with your instructor account'; end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+62 then raise exception 'Choose a shorter date range'; end if;
  return (select coalesce(jsonb_agg(private.completion_json(c.id,m.base_date,m.base_start,m.missing)),'[]')
    from public.classes c cross join lateral private.missing_json(c.id,p_from,p_to) m
    where c.instructor_id=auth.uid() and (p_class_id is null or c.id=p_class_id));
end $$;

-- p_complete=false is a correction. Repeating either request changes nothing.
create or replace function public.set_session_complete(p_class_id uuid, p_date date, p_start time, p_complete boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s record; missing jsonb;
begin
  perform 1 from public.classes where id=p_class_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Session not found'; end if;
  select * into s from private.find_session(p_class_id,p_date,p_start);
  if p_complete then
    if s.base_date is null then raise exception 'This Session is no longer on the schedule.'; end if;
    if s.cancelled then raise exception 'This Session is cancelled.'; end if;
    if s.ends_at>now() then raise exception 'Mark the Session complete after it ends.'; end if;
    insert into public.session_completions(class_id,base_date,base_start,completed_by) values(p_class_id,p_date,p_start,auth.uid())
      on conflict(class_id,base_date,base_start) where undone_at is null do nothing;
  else
    update public.session_completions set undone_at=now(),undone_by=auth.uid(),undo_note=nullif(btrim(p_note),'')
      where class_id=p_class_id and base_date=p_date and base_start=p_start and undone_at is null;
  end if;
  select m.missing into missing from private.missing_json(p_class_id,s.session_date,s.session_date) m where m.base_date=p_date and m.base_start=p_start;
  return private.completion_json(p_class_id,p_date,p_start,coalesce(missing,'{"attendance":[],"buds":[],"progress":[]}'));
end $$;

-- One Session by its identity, wherever a move put it. Same shape as get_instructor_sessions.
create or replace function public.get_instructor_session(p_class_id uuid, p_date date, p_start time) returns jsonb
language sql stable security definer set search_path='' as $$
  select v from private.find_session(p_class_id,p_date,p_start) s
    cross join lateral jsonb_array_elements(public.get_instructor_sessions(s.session_date,s.session_date,p_class_id)) v
  where v->>'base_date'=p_date::text and v->>'base_start'=to_char(p_start,'HH24:MI')
$$;

-- The policy this student's booking was made with, so a no-show can say what it will do before it is saved.
create or replace function public.get_student_session_policy(p_class_id uuid, p_child_id uuid, p_date date, p_start time) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.classes where id=p_class_id and instructor_id=auth.uid()) then raise exception 'Session not found'; end if;
  return private.policy_json(private.session_policy(p_class_id,p_child_id,p_date,p_start));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')
    and p.proname in ('session_records','completion_json','missing_json','get_session_completions','set_session_complete','get_instructor_session','get_student_session_policy') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
commit;
