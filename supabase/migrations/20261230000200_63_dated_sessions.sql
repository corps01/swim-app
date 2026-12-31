-- Requires 62. One dated schedule for every screen: Session moves, one-time places, family requests and
-- instructor scheduling. Weekly rules, weekly times and the course waitlist keep working as before.
-- A Session is identified by (class_id, base_date, base_start): where the weekly rule first put it.
-- Moving a Session changes when and where it happens, never its identity.
-- Safe to replay. Never replay 18, 24, 33, 34, 41, 48, 56 or 60 afterwards.
begin;

alter table public.child_instructor_relationships add column if not exists dated_only boolean not null default false;
comment on column public.child_instructor_relationships.dated_only is
  'The student holds single dated Sessions, not a weekly place. Does not count toward course enrollment.';

create table if not exists public.session_moves(
  class_id uuid not null references public.classes(id) on delete cascade,
  base_date date not null, base_start time not null,
  new_date date not null, new_start time not null,
  facility_id uuid references public.instructor_locations(id) on delete set null,
  note text check (char_length(note)<=500),
  moved_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  primary key(class_id,base_date,base_start)
);
create index if not exists session_moves_new_date on public.session_moves(class_id,new_date);

create table if not exists public.session_requests(
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  request_key uuid not null,
  kind text not null check (kind in ('one_time','block','weekly','reschedule')),
  status text not null default 'pending' check (status in ('pending','approved','declined','withdrawn')),
  input jsonb not null,
  note text check (char_length(note)<=500),
  instructor_note text check (char_length(instructor_note)<=500),
  conflict jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz, decided_by uuid references public.profiles(id),
  unique(requested_by,request_key)
);
create index if not exists session_requests_instructor on public.session_requests(instructor_id,status);

create table if not exists public.session_request_items(
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.session_requests(id) on delete cascade,
  position integer not null,
  child_id uuid not null references public.children(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  -- A dated Session, or a weekly time when weekday is set.
  base_date date, base_start time not null, weekday integer check (weekday between 1 and 7),
  from_class_id uuid references public.classes(id) on delete cascade, from_date date, from_start time,
  from_weekday integer check (from_weekday between 1 and 7),
  -- What the family saw when asking: course, place, price and both times.
  snapshot jsonb not null default '{}',
  -- First weekly enrollments keep using the booking and checkout flow.
  booking_id uuid references public.booking_requests(id) on delete set null,
  unique(request_id,position),
  check ((base_date is null) <> (weekday is null)),
  check ((from_class_id is null)=(from_start is null) and (from_class_id is null)=(coalesce(from_date::text,from_weekday::text) is null))
);
create index if not exists session_request_items_child on public.session_request_items(child_id,class_id);
create index if not exists session_request_items_booking on public.session_request_items(booking_id);

create table if not exists public.session_places(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  base_date date not null, base_start time not null,
  kind text not null check (kind in ('added','removed')),
  request_id uuid references public.session_requests(id) on delete set null,
  actor_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(), ended_at timestamptz
);
create unique index if not exists session_places_active on public.session_places(class_id,child_id,base_date,base_start) where ended_at is null;
create index if not exists session_places_session on public.session_places(class_id,base_date,base_start) where ended_at is null;

create table if not exists public.session_history(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  base_date date not null, base_start time not null,
  child_id uuid references public.children(id) on delete set null,
  actor_id uuid references public.profiles(id), action text not null,
  before_value jsonb, after_value jsonb, created_at timestamptz not null default now()
);
create index if not exists session_history_session on public.session_history(class_id,base_date,base_start);

do $$ declare t text; begin
  foreach t in array array['session_moves','session_requests','session_request_items','session_places','session_history'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to service_role',t);
  end loop;
end $$;

-- A date change with a new time is a move, not a cancellation. Older rows could say both.
alter table public.class_schedule_exceptions disable trigger user;
update public.class_schedule_exceptions set is_cancelled=false where is_cancelled and override_start_time is not null;
alter table public.class_schedule_exceptions enable trigger user;
create or replace function private.normalize_date_change() returns trigger language plpgsql set search_path='' as $$
begin
  if new.override_start_time is not null then new.is_cancelled:=false; end if;
  return new;
end $$;
drop trigger if exists normalize_date_change on public.class_schedule_exceptions;
create trigger normalize_date_change before insert or update on public.class_schedule_exceptions
  for each row execute function private.normalize_date_change();

-- ---------------------------------------------------------------- the dated schedule
-- Started Sessions are kept as they happened. Weekly times and hours can then change without rewriting the past.
create table if not exists private.past_sessions(
  class_id uuid not null references public.classes(id) on delete cascade, child_id uuid not null references public.children(id) on delete cascade,
  added boolean not null, base_date date not null, base_start time not null, rule_id uuid, session_date date not null, start_time time not null, end_time time not null,
  starts_at timestamptz not null, ends_at timestamptz not null, facility_id uuid, capacity integer, moved boolean not null, cancelled boolean not null, note text,
  primary key(class_id,child_id,base_date,base_start)
);
create index if not exists past_sessions_date on private.past_sessions(class_id,session_date);
-- Up to when a course's past is kept. After it, Sessions come from the current rules.
create table if not exists private.kept_courses(class_id uuid primary key references public.classes(id) on delete cascade, through timestamptz not null);
revoke all on private.past_sessions,private.kept_courses from public,anon,authenticated;

-- Every Session of a course that happens between two course-local dates.
create or replace function private.course_sessions(p_course uuid, p_from date, p_to date)
returns table(base_date date, base_start time, rule_id uuid, session_date date, start_time time, end_time time,
  starts_at timestamptz, ends_at timestamptz, facility_id uuid, capacity integer, moved boolean, cancelled boolean,
  blocked boolean, note text)
language sql stable security definer set search_path='' as $$
  with dates as (
    select d::date as d from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') d
    union select m.base_date from public.session_moves m where m.class_id=p_course and m.new_date between p_from and p_to
  ), slots as (
    select dates.d,r.id as rule,r.max_students,r.start_time as rs,
      r.start_time+make_interval(mins=>coalesce(c.slot_interval_minutes,0)*n) as tick,
      case when c.slot_interval_minutes is null then r.end_time-r.start_time else make_interval(mins=>c.slot_interval_minutes) end as len,
      coalesce(r.facility_id,c.facility_id) as place,c.timezone,c.status,c.slot_interval_minutes as mins,c.max_capacity,
      x.id is not null and x.is_cancelled and x.override_start_time is null as day_cancelled,
      x.override_start_time as xs,x.override_end_time as xe,x.note as xnote,r.end_time as re
    from public.classes c cross join dates
    cross join lateral (select * from public.class_schedule_rules r where r.class_id=c.id
      and r.day_of_week=extract(isodow from dates.d)::int and dates.d>=r.effective_from
      and (r.effective_until is null or dates.d<=r.effective_until) order by r.created_at,r.id limit 1) r
    cross join lateral generate_series(0,case when c.slot_interval_minutes is null then 0
      else floor(extract(epoch from r.end_time-r.start_time)/60/c.slot_interval_minutes)::int-1 end) n
    left join public.class_schedule_exceptions x on x.class_id=c.id and x.exception_date=dates.d
    where c.id=p_course
  ), placed as (
    select s.*,m.class_id is not null as moved,m.note as mnote,
      case when m.class_id is not null then coalesce(m.facility_id,s.place) else s.place end as at_place,
      case when m.class_id is not null then m.new_date+m.new_start
        else s.d+s.tick+coalesce(s.xs-s.rs,interval '0') end as begins
    from slots s left join public.session_moves m on m.class_id=p_course and m.base_date=s.d and m.base_start=s.tick
  )
  select p.d,p.tick,p.rule,p.begins::date,p.begins::time,
    (p.begins+case when p.mins is null and not p.moved then coalesce(p.xe-p.xs,p.len) else p.len end)::time,
    p.begins at time zone p.timezone,
    (p.begins at time zone p.timezone)+case when p.mins is null and not p.moved then coalesce(p.xe-p.xs,p.len) else p.len end,
    p.at_place,case when p.mins is null then p.max_capacity else p.max_students end,p.moved,
    p.status='cancelled' or case when p.moved then exists(select from public.class_schedule_exceptions x where x.class_id=p_course
      and x.exception_date=p.begins::date and x.is_cancelled) else p.day_cancelled end,
    not p.moved and exists(select from public.session_moves m where m.class_id=p_course and m.new_date=p.begins::date
      and (m.base_date,m.base_start)<>(p.d,p.tick)
      and m.new_date+m.new_start<p.begins+p.len and p.begins<m.new_date+m.new_start+p.len),
    coalesce(p.mnote,p.xnote)
  from placed p
  where p.begins::date between p_from and p_to
    -- A shortened day drops the times that no longer fit, as the calendar always has.
    and (p.moved or p.mins is null or p.xe is null or p.begins+p.len<=p.d+p.xe)
    and p.begins at time zone p.timezone>coalesce((select k.through from private.kept_courses k where k.class_id=p_course),'-infinity')
    and not exists(select from private.past_sessions h where h.class_id=p_course and h.base_date=p.d and h.base_start=p.tick)
  union all
  select distinct on (h.base_date,h.base_start) h.base_date,h.base_start,h.rule_id,h.session_date,h.start_time,h.end_time,h.starts_at,h.ends_at,h.facility_id,h.capacity,h.moved,h.cancelled,false,h.note
  from private.past_sessions h where h.class_id=p_course and h.session_date between p_from and p_to
$$;

-- Who attends those Sessions. Students still waiting for a weekly time have no Session yet.
create or replace function private.student_sessions(p_course uuid, p_from date, p_to date, p_child uuid default null)
returns table(child_id uuid, added boolean, base_date date, base_start time, session_date date, start_time time, end_time time,
  starts_at timestamptz, ends_at timestamptz, facility_id uuid, moved boolean, cancelled boolean, note text, rule_id uuid)
language sql stable security definer set search_path='' as $$
  select who.child_id,bool_and(who.added),s.base_date,s.base_start,s.session_date,s.start_time,s.end_time,
    s.starts_at,s.ends_at,s.facility_id,s.moved,s.cancelled,s.note,s.rule_id
  from private.course_sessions(p_course,p_from,p_to) s
  join public.classes c on c.id=p_course
  cross join lateral (select exists(select from private.past_sessions h where h.class_id=p_course and h.base_date=s.base_date and h.base_start=s.base_start) as past) kept
  cross join lateral (
    select e.child_id,false as added from public.child_instructor_relationships e
    left join public.class_slot_assignments a on a.class_id=e.class_id and a.child_id=e.child_id
      and a.day_of_week=extract(isodow from s.base_date)::int and a.slot_start_time=s.base_start
    where e.class_id=p_course and not kept.past and e.status in ('active','pending') and not e.dated_only
      and (p_child is null or e.child_id=p_child) and (c.slot_interval_minutes is null or a.id is not null)
      and not exists(select from public.session_places p where p.class_id=p_course and p.child_id=e.child_id
        and p.base_date=s.base_date and p.kind='removed' and p.ended_at is null)
    union all
    select p.child_id,true from public.session_places p
    join public.child_instructor_relationships e on e.class_id=p.class_id and e.child_id=p.child_id and e.status in ('active','pending')
    where p.class_id=p_course and p.base_date=s.base_date and p.base_start=s.base_start and p.kind='added' and p.ended_at is null
      and not kept.past and (p_child is null or p.child_id=p_child)
    union all
    select h.child_id,h.added from private.past_sessions h where h.class_id=p_course and h.base_date=s.base_date and h.base_start=s.base_start and (p_child is null or h.child_id=p_child)
  ) who
  group by who.child_id,s.base_date,s.base_start,s.session_date,s.start_time,s.end_time,s.starts_at,s.ends_at,s.facility_id,s.moved,s.cancelled,s.note,s.rule_id
$$;

create or replace function private.keep_past(p_course uuid) returns void language plpgsql security definer set search_path='' as $$
declare zone text; since timestamptz; first date;
begin
  select timezone into zone from public.classes where id=p_course;
  select through into since from private.kept_courses where class_id=p_course;
  if zone is null or since>=now() then return; end if;
  select coalesce((since at time zone zone)::date-1,min(effective_from)) into first from public.class_schedule_rules where class_id=p_course;
  if first is not null then
    insert into private.past_sessions select p_course,a.child_id,a.added,a.base_date,a.base_start,a.rule_id,a.session_date,a.start_time,a.end_time,a.starts_at,a.ends_at,a.facility_id,s.capacity,a.moved,a.cancelled,a.note
      from private.student_sessions(p_course,first,(now() at time zone zone)::date) a
      join private.course_sessions(p_course,first,(now() at time zone zone)::date) s on s.base_date=a.base_date and s.base_start=a.base_start
      join public.children ch on ch.id=a.child_id
      where a.starts_at<=now() on conflict do nothing;
  end if;
  insert into private.kept_courses values(p_course,now()) on conflict(class_id) do update set through=excluded.through;
end $$;
-- Runs before the change, so it still sees the schedule that was in force.
create or replace function private.keep_past_first() returns trigger language plpgsql security definer set search_path='' as $$
declare course uuid; was jsonb:=case when tg_op<>'INSERT' then to_jsonb(old) end; now_ jsonb:=case when tg_op<>'DELETE' then to_jsonb(new) end; key text;
begin
  course:=(coalesce(was,now_)->>case when tg_table_name='classes' then 'id' else 'class_id' end)::uuid;
  if course is null then return coalesce(new,old); end if;
  if tg_op='UPDATE' then
    foreach key in array case tg_table_name when 'classes' then array['slot_interval_minutes','timezone','facility_id','status']
      when 'class_slot_assignments' then array['day_of_week','slot_start_time'] when 'class_schedule_rules' then array['day_of_week','start_time','end_time','effective_from','effective_until','facility_id']
      else array['status','dated_only'] end loop
      if was->key is distinct from now_->key then perform private.keep_past(course); exit; end if;
    end loop;
  -- A first weekly time changes nothing that already happened. Neither does a new weekday until the course has students.
  elsif tg_op='DELETE' or (tg_table_name='class_slot_assignments' and exists(select from public.class_slot_assignments where class_id=course and child_id=(now_->>'child_id')::uuid))
    or (tg_table_name='class_schedule_rules' and exists(select from public.class_schedule_rules where class_id=course) and exists(select from public.child_instructor_relationships where class_id=course and status in ('active','pending'))) then
    perform private.keep_past(course);
  end if;
  return coalesce(new,old);
end $$;
do $$ declare t text; begin
  foreach t in array array['class_slot_assignments','class_schedule_rules','child_instructor_relationships'] loop
    execute format('drop trigger if exists a_keep_past on public.%I',t);
    execute format('create trigger a_keep_past before insert or update or delete on public.%I for each row execute function private.keep_past_first()',t);
  end loop;
  drop trigger if exists a_keep_past on public.classes;
  create trigger a_keep_past before update on public.classes for each row execute function private.keep_past_first();
end $$;

create or replace function private.find_session(p_course uuid, p_date date, p_start time)
returns table(base_date date, base_start time, rule_id uuid, session_date date, start_time time, end_time time,
  starts_at timestamptz, ends_at timestamptz, facility_id uuid, capacity integer, moved boolean, cancelled boolean,
  blocked boolean, note text)
language sql stable security definer set search_path='' as $$
  with day as (select coalesce((select new_date from public.session_moves
    where class_id=p_course and base_date=p_date and base_start=p_start),p_date) as d)
  select s.* from day cross join lateral private.course_sessions(p_course,day.d,day.d) s where s.base_date=p_date and s.base_start=p_start
$$;

-- Places left in one Session after weekly students, single bookings and live waitlist offers.
create or replace function private.session_open_places(p_course uuid, p_date date, p_start time, p_exclude uuid default null)
returns integer language sql stable security definer set search_path='' as $$
  select case when s.cancelled or s.blocked then 0 when s.capacity is null then 1000 else greatest(0,s.capacity
    -(select count(*) from private.student_sessions(p_course,s.session_date,s.session_date) b
      where b.base_date=p_date and b.base_start=p_start and b.child_id is distinct from p_exclude)
    -(select count(*) from public.course_waitlist_entries w left join public.booking_requests b on b.id=w.booking_id
      where w.class_id=p_course and w.status='offered' and w.offer_expires_at>now()
        and (c.slot_interval_minutes is null or (b.day_of_week=extract(isodow from p_date)::int and b.slot_start_time=p_start))))::integer end
  from private.find_session(p_course,p_date,p_start) s join public.classes c on c.id=p_course
$$;

-- How many places single bookings take beyond the weekly students, on the fullest remaining date.
-- An absence frees a place only while that student still holds the weekly time. Dates the asking student gave up do not count.
create or replace function private.guest_places(p_course uuid, p_day integer, p_start time, p_student uuid) returns integer
language sql stable security definer set search_path='' as $$
  select greatest(0,coalesce(max(extra),0))::integer from (
    select count(*) filter(where p.kind='added')-count(*) filter(where p.kind='removed' and not e.dated_only and (c.slot_interval_minutes is null
      or exists(select from public.class_slot_assignments a where a.class_id=p.class_id and a.child_id=p.child_id and a.day_of_week=extract(isodow from p.base_date)::int and a.slot_start_time=p.base_start))) as extra
    from public.session_places p join public.classes c on c.id=p.class_id
    join public.child_instructor_relationships e on e.class_id=p.class_id and e.child_id=p.child_id and e.status in ('active','pending')
    where p.class_id=p_course and p.ended_at is null and p.child_id is distinct from p_student and p.base_date>=(now() at time zone c.timezone)::date
      and (p_day is null or (extract(isodow from p.base_date)::int=p_day and p.base_start=p_start))
      and not exists(select from public.session_places away where away.class_id=p.class_id and away.child_id=p_student and away.base_date=p.base_date and away.kind='removed' and away.ended_at is null)
    group by p.base_date) dates
$$;
-- A new weekly place must fit every remaining date, so single bookings and moved Sessions reduce it too.
create or replace function public.booking_places(p_course uuid, p_day integer, p_start time without time zone, p_exclude uuid default null)
returns integer language sql stable security definer set search_path='' as $$
 select greatest(0,least(
  c.max_capacity - (select count(*) from public.child_instructor_relationships
    where class_id=c.id and status in ('active','pending') and not dated_only and child_id is distinct from p_exclude)
    - (select count(*) from public.course_waitlist_entries where class_id=c.id and status='offered' and offer_expires_at>now()),
  r.max_students - (select count(*) from public.class_slot_assignments a
    join public.child_instructor_relationships e using(class_id,child_id)
    where a.class_id=c.id and a.day_of_week=p_day and a.slot_start_time=p_start
      and a.child_id is distinct from p_exclude and e.status in ('active','pending'))
    - (select count(*) from public.course_waitlist_entries w join public.booking_requests b on b.id=w.booking_id
       where w.class_id=c.id and w.status='offered' and w.offer_expires_at>now()
       and b.day_of_week=p_day and b.slot_start_time=p_start)
    - private.guest_places(c.id,p_day,p_start,p_exclude),
  case when exists(select from public.session_moves m where m.class_id=c.id and c.slot_interval_minutes is not null
    and m.new_date>=(now() at time zone c.timezone)::date and extract(isodow from m.new_date)::int=p_day
    and (m.base_date,m.base_start)<>(m.new_date,m.new_start)
    and not exists(select from public.session_places gone where gone.class_id=c.id and gone.child_id=p_exclude and gone.base_date=m.new_date and gone.kind='removed' and gone.ended_at is null)
    and not exists(select from public.session_moves away where away.class_id=c.id and away.base_date=m.new_date and away.base_start=p_start)
    and m.new_start<p_start+make_interval(mins=>c.slot_interval_minutes)
    and p_start<m.new_start+make_interval(mins=>c.slot_interval_minutes)) then 0 end
 ))::integer
 from public.classes c join public.class_schedule_rules r on r.class_id=c.id and r.day_of_week=p_day
 where c.id=p_course and p_start>=r.start_time and p_start+make_interval(mins=>c.slot_interval_minutes)<=r.end_time
 limit 1
$$;

-- The other Session this student would be in at the same moment, in any course and time zone.
create or replace function private.student_overlap(p_child uuid, p_starts timestamptz, p_ends timestamptz, p_course uuid, p_date date, p_start time)
returns text language sql stable security definer set search_path='' as $$
  select c.name from public.child_instructor_relationships e
  join public.classes c on c.id=e.class_id
  cross join lateral private.student_sessions(c.id,(p_starts at time zone c.timezone)::date-1,(p_ends at time zone c.timezone)::date+1,p_child) s
  where e.child_id=p_child and e.status in ('active','pending') and not s.cancelled
    and s.starts_at<p_ends and p_starts<s.ends_at and (c.id,s.base_date,s.base_start)<>(p_course,p_date,p_start)
  limit 1
$$;

-- Weekly edits and date changes recheck the student's single bookings and moved Sessions.
create or replace function private.check_dated_sessions(p_child uuid) returns void
language plpgsql stable security definer set search_path='' as $$
declare s record; other text;
begin
  for s in
    select c.id as course,c.name,k.* from (
      select p.class_id,p.base_date,p.base_start from public.session_places p
        where p.child_id=p_child and p.kind='added' and p.ended_at is null and p.base_date>=current_date-1
      union select m.class_id,m.base_date,m.base_start from public.session_moves m
        join public.child_instructor_relationships e on e.class_id=m.class_id and e.child_id=p_child and e.status in ('active','pending')
        where m.new_date>=current_date-1
    ) d join public.classes c on c.id=d.class_id
    cross join lateral private.find_session(c.id,d.base_date,d.base_start) k
    where k.starts_at>now() and not k.cancelled and exists(select from private.student_sessions(c.id,k.session_date,k.session_date,p_child) a
      where a.base_date=k.base_date and a.base_start=k.base_start)
  loop
    other:=private.student_overlap(p_child,s.starts_at,s.ends_at,s.course,s.base_date,s.base_start);
    if other is not null then raise exception 'This overlaps a Session on % in %. No changes were saved.',to_char(s.session_date,'FMMonth FMDD'),other; end if;
  end loop;
end $$;
create or replace function private.recheck_weekly_dates() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform private.check_dated_sessions(new.child_id);
  return null;
end $$;
drop trigger if exists recheck_weekly_dates on public.class_slot_assignments;
create constraint trigger recheck_weekly_dates after insert or update on public.class_slot_assignments
  deferrable initially deferred for each row execute function private.recheck_weekly_dates();

-- ---------------------------------------------------------------- existing rules learn about single bookings
select private.patch_function('public.enforce_class_capacity()',
  $x$AND OLD.class_id=NEW.class_id) THEN RETURN NEW; END IF;$x$,
  $x$AND OLD.class_id=NEW.class_id AND OLD.dated_only=NEW.dated_only) OR NEW.dated_only THEN RETURN NEW; END IF;$x$);
select private.patch_function('public.enforce_class_capacity()',
  $x$WHERE class_id=NEW.class_id AND status IN ('active','pending') AND child_id IS DISTINCT FROM NEW.child_id;$x$,
  $x$WHERE class_id=NEW.class_id AND status IN ('active','pending') AND NOT dated_only AND child_id IS DISTINCT FROM NEW.child_id;$x$);
-- Without per-student times, a guest takes one of the course's own places on that date.
select private.patch_function('public.enforce_class_capacity()',
  $x$current_count+held>=c.max_capacity$x$,
  $x$current_count+held+(CASE WHEN c.slot_interval_minutes IS NULL THEN private.guest_places(c.id,NULL,NULL,NEW.child_id) ELSE 0 END)>=c.max_capacity$x$);
select private.patch_function('public.course_waitlist_offer_next(uuid)',
  $x$booked+reserved>=cap;$x$,$x$booked+reserved+CASE WHEN c.slot_interval_minutes IS NULL THEN private.guest_places(c.id,NULL,NULL,NULL) ELSE 0 END>=cap;$x$);
select private.patch_function('public.course_waitlist_offer_next(uuid)',
  $x$public.booking_places(c.id,b.day_of_week,b.slot_start_time)>0$x$,$x$public.booking_places(c.id,b.day_of_week,b.slot_start_time,e.child_id)>0$x$);
-- A date this student already holds never counts against their own weekly request.
select private.patch_function('public.request_course_booking(uuid,uuid,time without time zone,uuid,numeric,boolean)',
  $x$public.booking_places(c.id,r.day_of_week,p_time)$x$,$x$public.booking_places(c.id,r.day_of_week,p_time,p_student)$x$);
select private.patch_function('public.review_booking_request(uuid,text,text)',
  $x$public.booking_places(b.course_id,b.day_of_week,b.slot_start_time)$x$,$x$public.booking_places(b.course_id,b.day_of_week,b.slot_start_time,b.swimmer_id)$x$);
-- One family request is one alert, however many bookings it holds.
select private.patch_function('public.reserve_booking()',
  $x$ then
  insert into public.notifications(booking_request_id,user_id,role,type,title,body,metadata,dedupe) values
   (new.id,c.instructor_id,'instructor','request','Booking request',new.swimmer_name||' · '||c.name,jsonb_build_object('booking',new.id),new.id||':request') on conflict do nothing;$x$,
  $x$ then
  if coalesce(current_setting('app.schedule_request',true),'')='' then insert into public.notifications(booking_request_id,user_id,role,type,title,body,metadata,dedupe) values
   (new.id,c.instructor_id,'instructor','request','Booking request',new.swimmer_name||' · '||c.name,jsonb_build_object('booking',new.id),new.id||':request') on conflict do nothing; end if;$x$);
-- Checkout takes the course first, like every schedule change.
select private.patch_function('public.prepare_paypal(uuid,uuid,text)',
  $x$begin
 select * into strict b from$x$,$x$begin
 perform 1 from public.classes where id=(select course_id from public.booking_requests where id=p_booking) for update;
 select * into strict b from$x$);
-- A date change is news only for students who have that Session. Moved Sessions keep their own time when a day's hours change.
select private.patch_function('private.enqueue_schedule_change_notifications()',
  $x$WHERE cir.class_id = v_class_id AND cir.status IN ('active','pending');$x$,
  $x$WHERE cir.class_id = v_class_id AND cir.status IN ('active','pending') AND EXISTS(SELECT FROM private.student_sessions(v_class_id,v_date,v_date,cir.child_id) s
    WHERE v_cancelled OR NOT s.moved OR (TG_OP<>'INSERT' AND OLD.is_cancelled));$x$);
select private.patch_function('public.course_waitlist_offer_next(uuid)',
  $x$INTO booked FROM public.child_instructor_relationships WHERE class_id=p_class_id AND status IN ('active','pending');$x$,
  $x$INTO booked FROM public.child_instructor_relationships WHERE class_id=p_class_id AND status IN ('active','pending') AND NOT dated_only;$x$);
select private.patch_function('public.course_waitlist_offer_next(uuid)',
  $x$x.child_id=e.child_id and x.status in ('active','pending'))$x$, $x$x.child_id=e.child_id and x.status in ('active','pending') and not x.dated_only)$x$);
-- Requests made together are reviewed together, so one of them never joins the waitlist alone.
select private.patch_function('public.queue_full_booking(uuid)',
  $x$if b.status<>'pending_review' or b.payment_status<>'unpaid' then return; end if;$x$,
  $x$if b.status<>'pending_review' or b.payment_status<>'unpaid' or exists(select from public.session_request_items where booking_id=b.id) then return; end if;$x$);
select private.patch_function('public.queue_full_booking(uuid)',
  $x$child_id=b.swimmer_id and status in ('active','pending'))$x$, $x$child_id=b.swimmer_id and status in ('active','pending') and not dated_only)$x$);
select private.patch_function('public.join_course_waitlist(uuid,uuid,uuid)',
  $x$child_id=p_child_id AND status IN ('active','pending'))$x$, $x$child_id=p_child_id AND status IN ('active','pending') AND NOT dated_only)$x$);
select private.patch_function('public.join_course_waitlist(uuid,uuid,uuid)',
  $x$WHERE class_id=p_class_id AND status IN ('active','pending');$x$, $x$WHERE class_id=p_class_id AND status IN ('active','pending') AND NOT dated_only;$x$);
select private.patch_function('public.course_waitlist_protect_capacity_reduction()',
  $x$WHERE class_id=NEW.id AND status IN ('active','pending');$x$, $x$WHERE class_id=NEW.id AND status IN ('active','pending') AND NOT dated_only;$x$);
select private.patch_function('public.update_class_with_pricing(uuid,text,text,text,integer,jsonb,numeric,text,text)',
  $x$WHERE class_id=p_class_id AND status IN ('active','pending')) THEN$x$, $x$WHERE class_id=p_class_id AND status IN ('active','pending') AND NOT dated_only) THEN$x$);
select private.patch_function('public.accept_course_waitlist_offer(uuid)',
  $x$DO UPDATE SET status='active'$x$, $x$DO UPDATE SET dated_only=false,status='active'$x$);
select private.patch_function('public.enroll_with_slot(uuid,text,uuid,jsonb,time without time zone,integer[])',
  $x$DO UPDATE SET status='active'$x$, $x$DO UPDATE SET dated_only=false,status='active'$x$);
select private.patch_function('public.reserve_booking()',
  $x$do update set status='active'$x$, $x$do update set dated_only=false,status='active'$x$);
select private.patch_function('public.reserve_booking()',
  $x$class_id=c.id and status in ('pending','active'))$x$, $x$class_id=c.id and status in ('pending','active') and not dated_only)$x$);
select private.patch_function('public.get_public_instructor_page(uuid)',
  $x$WHERE cir.class_id = c.id AND cir.status IN ('active', 'pending')),$x$, $x$WHERE cir.class_id = c.id AND NOT cir.dated_only AND cir.status IN ('active', 'pending')),$x$);
select private.patch_function('public.family_today_openings()',
  $x$where e.child_id=ch.id and e.class_id=c.id and e.status in ('active','pending'))$x$, $x$where e.child_id=ch.id and e.class_id=c.id and not e.dated_only and e.status in ('active','pending'))$x$);
select private.patch_function('course_guard.class_slot_availability(text)',
  $x$greatest(0,r.max_students-(SELECT count(*) FROM public.class_slot_assignments a JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending') WHERE a.class_id=c.id AND a.day_of_week=r.day_of_week AND a.slot_start_time=tick::time))$x$,
  $x$coalesce(public.booking_places(c.id,r.day_of_week,tick::time),0)$x$);
select private.patch_function('course_guard.get_class_by_code(text)',
  $x$WHERE e.class_id=c.id AND e.status IN ('active','pending')$x$,$x$WHERE e.class_id=c.id AND NOT e.dated_only AND e.status IN ('active','pending')$x$);
-- A shortened date in the past no longer blocks today's weekly changes.
select private.patch_function('public.validate_session_assignment()',
  $x$WHERE x.class_id=c.id AND NOT x.is_cancelled AND extract$x$,
  $x$WHERE x.class_id=c.id AND NOT x.is_cancelled AND x.exception_date>=(now() AT TIME ZONE c.timezone)::date AND extract$x$);
select private.patch_function('public.validate_session_assignment()',
  $x$AND dates.exception_date>=greatest(r.effective_from,rr.effective_from)$x$,
  $x$AND dates.exception_date>=greatest(r.effective_from,rr.effective_from,(now() AT TIME ZONE c.timezone)::date)$x$);
-- Schedule edits may not strand a single booking or a moved Session.
create or replace function private.check_course_dates(p_course uuid) returns void
language plpgsql stable security definer set search_path='' as $$
declare lost date; student uuid; clock timestamp;
begin
  -- Only what has not started can still be stranded.
  select now() at time zone timezone into clock from public.classes where id=p_course;
  select d.base_date into lost from (
    select p.base_date,p.base_start from public.session_places p where p.class_id=p_course and p.kind='added' and p.ended_at is null and p.base_date+p.base_start>clock
    union select m.base_date,m.base_start from public.session_moves m where m.class_id=p_course and m.new_date+m.new_start>clock
  ) d where not exists(select from private.find_session(p_course,d.base_date,d.base_start)) order by 1 limit 1;
  if lost is not null then raise exception 'A single booking or moved Session on % no longer fits this schedule. Move it first.',to_char(lost,'FMMonth FMDD'); end if;
  select p.base_date into lost from public.session_places p
    cross join lateral private.find_session(p_course,p.base_date,p.base_start) s
    where p.class_id=p_course and p.kind='added' and p.ended_at is null and s.starts_at>now() and not s.cancelled
      and s.capacity<(select count(*) from private.student_sessions(p_course,s.session_date,s.session_date) b where b.base_date=s.base_date and b.base_start=s.base_start) limit 1;
  if lost is not null then raise exception 'Capacity is below the students booked on %.',to_char(lost,'FMMonth FMDD'); end if;
  select m.new_date into lost from public.session_moves m cross join lateral private.find_session(p_course,m.base_date,m.base_start) s
    cross join lateral private.course_sessions(p_course,s.session_date,s.session_date) o
    where m.class_id=p_course and m.new_date>=current_date and not s.cancelled and not o.cancelled and s.starts_at>now()
      and (o.base_date,o.base_start)<>(s.base_date,s.base_start) and o.starts_at<s.ends_at and s.starts_at<o.ends_at
      and exists(select from private.student_sessions(p_course,o.session_date,o.session_date) b where b.base_date=o.base_date and b.base_start=o.base_start) limit 1;
  if lost is not null then raise exception 'This overlaps a moved Session on %. Move it first.',to_char(lost,'FMMonth FMDD'); end if;
  for student in select distinct child_id from public.child_instructor_relationships where class_id=p_course and status in ('active','pending') loop
    perform private.check_dated_sessions(student);
  end loop;
end $$;
select private.patch_function('public.apply_class_schedule_rules(uuid,jsonb)',
  $x$UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=c.id;$x$,
  $x$UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=c.id;
  PERFORM private.check_course_dates(c.id);$x$);
select private.patch_function('public.recheck_session_date_change()',
  $x$UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=cid;$x$,
  $x$UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=cid;
 PERFORM private.check_course_dates(cid);$x$);

-- Families change places through reviewed requests only. These paths skipped capacity rules and approval.
drop policy if exists cir_insert_parent on public.child_instructor_relationships;
drop policy if exists cir_update_parent on public.child_instructor_relationships;
drop policy if exists cir_delete_parent on public.child_instructor_relationships;
revoke execute on function public.claim_class_slot(text,uuid,time without time zone) from public,anon,authenticated;
do $$ declare f regprocedure; begin
  for f in select oid from pg_proc where proname='create_booking_request' and pronamespace='public'::regnamespace loop
    execute format('revoke execute on function %s from public,anon,authenticated',f);
  end loop;
end $$;

-- ---------------------------------------------------------------- applying changes
create or replace function private.schedule_notice(p_child uuid, p_course uuid, p_kind text, p_occurrence text, p_extra jsonb default '{}', p_skip uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare family uuid;
begin
  for family in select distinct parent_id from public.parent_child_relationships where child_id=p_child and parent_id is distinct from p_skip loop
    perform private.inbox_notice(family,'parent',p_kind,p_occurrence||':'||p_child,p_course,p_child,p_extra);
  end loop;
end $$;

-- What a person sees for one Session, before and after a change.
create or replace function private.session_card(p_course uuid, p_date date, p_start time)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('class_id',c.id,'course',c.name,'base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),
    'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),
    'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,'moved',s.moved,'cancelled',s.cancelled,'note',s.note,
    'location',coalesce(f.name,c.location),'facility_id',s.facility_id)
  from public.classes c cross join lateral private.find_session(c.id,p_date,p_start) s
  left join public.instructor_locations f on f.id=s.facility_id where c.id=p_course
$$;

-- Why a student cannot take a Session, or null when they can. The only eligibility rule for dated bookings.
create or replace function private.place_problem(p_child uuid, p_course uuid, p_date date, p_start time, p_family boolean)
returns text language plpgsql stable security definer set search_path='' as $$
declare c public.classes; s record; e public.child_instructor_relationships; dob date; years integer;
begin
  select * into c from public.classes where id=p_course;
  select * into s from private.find_session(p_course,p_date,p_start);
  if c.id is null or s.base_date is null then return 'not_found'; end if;
  if s.starts_at<=now() then return 'past'; end if;
  if s.cancelled then return 'cancelled'; end if;
  select * into e from public.child_instructor_relationships where class_id=p_course and child_id=p_child and status in ('active','pending');
  if c.status not in ('open','full') then return 'closed'; end if;
  if e.id is null then
    -- Enrolled students keep rescheduling after enrollment closes. New students follow the booking window.
    if p_family and (now()<c.booking_opens_at or now()>=c.booking_closes_at) then return 'closed'; end if;
    select date_of_birth into dob from public.children where id=p_child;
    years:=date_part('year',age(s.session_date,dob));
    if years<c.age_min or years>c.age_max then return 'age'; end if;
  end if;
  if exists(select from private.student_sessions(p_course,s.session_date,s.session_date,p_child)) then return 'already_booked'; end if;
  if private.student_overlap(p_child,s.starts_at,s.ends_at,p_course,p_date,p_start) is not null then return 'overlap'; end if;
  if s.blocked then return 'full'; end if;
  if private.session_open_places(p_course,p_date,p_start)<1 then
    return case when s.capacity>(select count(*) from private.student_sessions(p_course,s.session_date,s.session_date) b
      where b.base_date=p_date and b.base_start=p_start) then 'reserved' else 'full' end;
  end if;
  return null;
end $$;

-- Dated rows follow the weekly time they belong to: a date booked singly joins the new weekly time,
-- an absence moves with a new time on the same day, and ends when the weekly time does.
create or replace function private.settle_dated_places() returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- A date already moved to the new time is attended, so its absence from the old time ends.
  if tg_op='UPDATE' and new.day_of_week=old.day_of_week and new.slot_start_time<>old.slot_start_time then
    update public.session_places p set ended_at=now() from public.classes c where c.id=p.class_id and p.class_id=old.class_id and p.child_id=old.child_id and p.kind='removed' and p.ended_at is null
      and p.base_start=old.slot_start_time and p.base_date+p.base_start>now() at time zone c.timezone
      and exists(select from public.session_places taken where taken.class_id=p.class_id and taken.child_id=p.child_id and taken.base_date=p.base_date and taken.base_start=new.slot_start_time and taken.kind='added' and taken.ended_at is null);
  end if;
  if tg_op<>'DELETE' then
    update public.session_places p set ended_at=now() from public.classes c where c.id=p.class_id and p.class_id=new.class_id and p.child_id=new.child_id and p.kind='added' and p.ended_at is null
      and p.base_start=new.slot_start_time and extract(isodow from p.base_date)::int=new.day_of_week and p.base_date+p.base_start>now() at time zone c.timezone;
  end if;
  if tg_op='UPDATE' and new.day_of_week=old.day_of_week and new.slot_start_time<>old.slot_start_time then
    update public.session_places p set base_start=new.slot_start_time from public.classes c where c.id=p.class_id and p.class_id=old.class_id and p.child_id=old.child_id and p.kind='removed' and p.ended_at is null
      and p.base_start=old.slot_start_time and extract(isodow from p.base_date)::int=old.day_of_week and p.base_date+p.base_start>now() at time zone c.timezone;
  elsif tg_op<>'INSERT' and (tg_op='DELETE' or new.day_of_week<>old.day_of_week) then
    update public.session_places p set ended_at=now() from public.classes c where c.id=p.class_id and p.class_id=old.class_id and p.child_id=old.child_id and p.kind='removed' and p.ended_at is null
      and p.base_start=old.slot_start_time and extract(isodow from p.base_date)::int=old.day_of_week and p.base_date+p.base_start>now() at time zone c.timezone;
  end if;
  return null;
end $$;
drop trigger if exists settle_dated_places on public.class_slot_assignments;
create trigger settle_dated_places after insert or update or delete on public.class_slot_assignments for each row execute function private.settle_dated_places();

create or replace function private.release_place(p_child uuid, p_course uuid, p_date date, p_start time, p_actor uuid, p_request uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare s record;
begin
  select a.* into s from private.find_session(p_course,p_date,p_start) f
    cross join lateral private.student_sessions(p_course,f.session_date,f.session_date,p_child) a
    where a.base_date=p_date and a.base_start=p_start;
  if not found or s.starts_at<=now() then return false; end if;
  update public.session_places set ended_at=now() where class_id=p_course and child_id=p_child
    and base_date=p_date and base_start=p_start and kind='added' and ended_at is null;
  if not s.added then
    insert into public.session_places(class_id,child_id,base_date,base_start,kind,request_id,actor_id)
    values(p_course,p_child,p_date,p_start,'removed',p_request,p_actor);
  end if;
  return true;
end $$;
create or replace function private.add_place(p_child uuid, p_course uuid, p_date date, p_start time, p_actor uuid, p_request uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  insert into public.child_instructor_relationships(class_id,child_id,instructor_id,status,dated_only)
  select id,p_child,instructor_id,'active',true from public.classes where id=p_course
  on conflict(child_id,class_id) where class_id is not null do update set status='active',dated_only=true
    where public.child_instructor_relationships.status='inactive';
  -- Returning to their own weekly time ends the absence instead of adding a second place.
  update public.session_places set ended_at=now() where class_id=p_course and child_id=p_child
    and base_date=p_date and base_start=p_start and kind='removed' and ended_at is null;
  if not exists(select from private.find_session(p_course,p_date,p_start) f
    cross join lateral private.student_sessions(p_course,f.session_date,f.session_date,p_child) a
    where a.base_date=p_date and a.base_start=p_start) then
    insert into public.session_places(class_id,child_id,base_date,base_start,kind,request_id,actor_id)
    values(p_course,p_child,p_date,p_start,'added',p_request,p_actor);
  end if;
end $$;
-- A guest with nothing booked and nothing attended leaves the course roster.
create or replace function private.close_guest(p_child uuid, p_course uuid) returns void
language sql security definer set search_path='' as $$
  update public.child_instructor_relationships e set status='inactive'
  where e.class_id=p_course and e.child_id=p_child and e.dated_only and e.status in ('active','pending')
    and not exists(select from public.session_places p where p.class_id=p_course and p.child_id=p_child and p.kind='added' and p.ended_at is null)
$$;

-- The weekly move used by both the instructor's own edit and an approved request.
create or replace function private.assign_weekly(p_course uuid, p_child uuid, p_day integer, p_start time)
returns json language plpgsql security definer set search_path='' as $$
declare c public.classes; previous time; rule uuid;
begin
  if p_day is null or p_day not between 1 and 7 or p_child is null then raise exception 'Student and valid weekday are required'; end if;
  select * into c from public.classes where id=p_course for update;
  if not exists(select from public.child_instructor_relationships where class_id=c.id and child_id=p_child and status in ('active','pending')) then
    raise exception 'Student is not enrolled in this Course'; end if;
  select slot_start_time into previous from public.class_slot_assignments where class_id=c.id and child_id=p_child and day_of_week=p_day;
  if p_start is null then
    delete from public.class_slot_assignments where class_id=c.id and child_id=p_child and day_of_week=p_day;
  else
    -- A guest who takes a weekly time becomes an enrolled student and needs a course place.
    update public.child_instructor_relationships set dated_only=false where class_id=c.id and child_id=p_child and dated_only;
    insert into public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time) values(c.id,p_child,p_day,p_start)
    on conflict(class_id,child_id,day_of_week) do update set slot_start_time=excluded.slot_start_time;
  end if;
  if auth.uid()=c.instructor_id then
    update public.child_instructor_relationships set slot_start_time=(select min(slot_start_time) from public.class_slot_assignments
      where class_id=c.id and child_id=p_child) where class_id=c.id and child_id=p_child;
  end if;
  if previous is distinct from p_start then
    -- A reviewed request sends its own notice with both times.
    if coalesce(current_setting('app.weekly_request',true),'')<>'' then return json_build_object('child_id',p_child,'class_id',c.id,'day_of_week',p_day,'slot_start_time',p_start); end if;
    if previous is not null and p_start is not null then
      select id into rule from public.class_schedule_rules where class_id=c.id and day_of_week=p_day order by created_at,id limit 1;
      update public.booking_requests set slot_start_time=p_start,slot_id=rule where course_id=c.id and swimmer_id=p_child
        and day_of_week=p_day and slot_start_time=previous and status in ('approved','enrolled') and payment_status<>'refunded';
    end if;
    insert into public.schedule_change_notifications(parent_id,child_id,class_id,day_of_week,event_type,is_cancelled,start_time,end_time)
    select distinct pcr.parent_id,p_child,c.id,p_day,case when p_start is null then 'student_time_unassigned' else 'student_time_changed' end,false,
      case when c.slot_interval_minutes is not null then p_start end,p_start+make_interval(mins=>c.slot_interval_minutes)
    from public.parent_child_relationships pcr where pcr.child_id=p_child;
  end if;
  return json_build_object('child_id',p_child,'class_id',c.id,'day_of_week',p_day,'slot_start_time',p_start);
end $$;
create or replace function public.assign_class_slot(p_class_id uuid, p_child_id uuid, p_day_of_week integer, p_slot_start time without time zone)
returns json language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if not exists(select from public.classes where id=p_class_id and instructor_id=auth.uid()) then raise exception 'Course not found'; end if;
  return private.assign_weekly(p_class_id,p_child_id,p_day_of_week,p_slot_start);
end $$;

-- Applies a set of changes, or raises DG001 with every problem in its detail. Originals are released first,
-- so students can trade places. Callers hold the course locks.
create or replace function private.apply_changes(p_items jsonb, p_actor uuid, p_family boolean, p_request uuid)
returns void language plpgsql security definer set search_path='' as $$
declare i jsonb; problems jsonb:='[]'; why text; child uuid; course uuid; n integer:=0; message text;
begin
  perform pg_advisory_xact_lock(hashtextextended(k,24)) from (select distinct value->>'child' k from jsonb_array_elements(p_items) order by 1) locks;
  perform set_config('app.weekly_request',coalesce(p_request::text,''),true);
  for i in select value from jsonb_array_elements(p_items) loop
    child:=(i->>'child')::uuid; why:=null;
    if i->>'from_date' is not null then
      if not private.release_place(child,(i->>'from_class')::uuid,(i->>'from_date')::date,(i->>'from_start')::time,p_actor,p_request) then why:='original_changed'; end if;
    elsif i->>'from_day' is not null then
      if not exists(select from public.class_slot_assignments where class_id=(i->>'from_class')::uuid and child_id=child
        and day_of_week=(i->>'from_day')::int and slot_start_time=(i->>'from_start')::time) then why:='original_changed';
      elsif (i->>'from_class',i->>'from_day') is distinct from (i->>'class',i->>'day') then
        perform private.assign_weekly((i->>'from_class')::uuid,child,(i->>'from_day')::int,null);
      end if;
    end if;
    if why is not null then problems:=problems||jsonb_build_object('item',n,'reason',why); end if;
    n:=n+1;
  end loop;
  n:=0;
  for i in select value from jsonb_array_elements(p_items) loop
    child:=(i->>'child')::uuid; course:=(i->>'class')::uuid; why:=null; message:=null;
    if i->>'date' is not null then
      why:=private.place_problem(child,course,(i->>'date')::date,(i->>'start')::time,p_family);
      if why is null then perform private.add_place(child,course,(i->>'date')::date,(i->>'start')::time,p_actor,p_request); end if;
    elsif i->>'booking' is null then
      begin
        if i->>'from_day' is null and exists(select from public.class_slot_assignments where class_id=course and child_id=child and day_of_week=(i->>'day')::int) then
          raise exception 'Student already has another Session that day'; end if;
        insert into public.child_instructor_relationships(class_id,child_id,instructor_id,status) select id,child,instructor_id,'active' from public.classes where id=course
        on conflict(child_id,class_id) where class_id is not null do update set status='active',dated_only=false where public.child_instructor_relationships.status='inactive';
        perform private.assign_weekly(course,child,(i->>'day')::int,(i->>'start')::time);
        -- An unpaid or paid booking follows the student, so checkout and refunds still find the place.
        update public.booking_requests b set day_of_week=r.day_of_week,slot_start_time=(i->>'start')::time,slot_id=r.id from public.class_schedule_rules r
          where r.class_id=course and r.day_of_week=(i->>'day')::int and b.course_id=course and (i->>'from_class')::uuid=course and b.swimmer_id=child
            and b.day_of_week=(i->>'from_day')::int and b.slot_start_time=(i->>'from_start')::time and b.status in ('approved','enrolled') and b.payment_status<>'refunded';
        perform private.check_dated_sessions(child);
      exception when raise_exception then
        get stacked diagnostics message=message_text;
        why:=case when message ~* 'full|reserved' then 'full' when message ~* 'conflict|overlap' then 'overlap'
          when message ~* 'age range' then 'age' when message ~* 'already has another' then 'already_booked'
          when message ~* 'not open|closed|not accepting' then 'closed' else 'unavailable' end;
      end;
    end if;
    if why is not null and not exists(select from jsonb_array_elements(problems) p where p->>'item'=n::text) then
      problems:=problems||jsonb_strip_nulls(jsonb_build_object('item',n,'reason',why,'message',message)); end if;
    n:=n+1;
  end loop;
  perform set_config('app.weekly_request','',true);
  if problems<>'[]' then raise exception 'These times are no longer available.' using errcode='DG001',detail=problems::text; end if;
  for child,course in select distinct (value->>'child')::uuid,(value->>'from_class')::uuid from jsonb_array_elements(p_items) where value->>'from_date' is not null loop
    perform private.close_guest(child,course);
  end loop;
end $$;

-- Turns what was asked for into exact changes. A block becomes one item per date; dates the family skipped stay out.
create or replace function private.expand_items(p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare i jsonb; result jsonb:='[]'; d date; finish date; first_date date; zone text;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'Choose at least one Session'; end if;
  for i in select value from jsonb_array_elements(p_items) loop
    if i->>'child' is null or i->>'class' is null or i->>'start' is null then raise exception 'Choose a student and time'; end if;
    if i->>'until' is not null then
      select timezone into zone from public.classes where id=(i->>'class')::uuid;
      finish:=(i->>'until')::date; first_date:=greatest(coalesce((i->>'from')::date,current_date),(now() at time zone zone)::date);
      if finish<first_date or finish>first_date+366 then raise exception 'Choose an end date within one year'; end if;
      d:=first_date+(((i->>'day')::int-extract(isodow from first_date)::int+7)%7);
      while d<=finish loop
        if not coalesce(i->'skip','[]') ? d::text then
          result:=result||jsonb_build_object('child',i->>'child','class',i->>'class','date',d,'start',i->>'start'); end if;
        d:=d+7;
      end loop;
    else result:=result||jsonb_strip_nulls(i-'skip'); end if;
  end loop;
  if jsonb_array_length(result) not between 1 and 120 then raise exception 'Choose between 1 and 120 Sessions'; end if;
  return result;
end $$;

create or replace function private.lock_courses(p_items jsonb) returns void language sql security definer set search_path='' as $$
  select from (select id from public.classes where id in (select (value->>k)::uuid from jsonb_array_elements(p_items) cross join unnest(array['class','from_class']) k)
    order by id for update) locked
$$;

-- Runs the real rules, then undoes everything. Returns [] when the change would succeed.
create or replace function private.rehearse(p_items jsonb, p_actor uuid, p_family boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare found text;
begin
  perform private.apply_changes(p_items,p_actor,p_family,null);
  raise exception using errcode='DG002';
exception when sqlstate 'DG002' then return '[]';
  when sqlstate 'DG001' then get stacked diagnostics found=pg_exception_detail; return found::jsonb;
end $$;

create or replace function private.can_family_book(p_child uuid, p_course uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.child_instructor_relationships e where e.class_id=p_course and e.status in ('active','pending')
      and public.auth_user_is_parent_of_child(e.child_id))
    or exists(select from public.classes c join public.public_course_listings l on l.class_id=c.id
      join public.instructor_public_pages g on g.instructor_id=c.instructor_id and g.published where c.id=p_course and c.is_public)
$$;

-- Checks who is asking, then returns the exact changes. Shared by preview and submit.
create or replace function private.prepare_request(p_kind text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare items jsonb; i jsonb; teacher uuid; owner uuid; family boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to continue'; end if;
  if p_kind is null or p_kind not in ('one_time','block','weekly','reschedule') then raise exception 'Choose what to schedule'; end if;
  items:=private.expand_items(p_items);
  for i in select value from jsonb_array_elements(items) loop
    select instructor_id into owner from public.classes where id=(i->>'class')::uuid;
    if owner is null then raise exception 'Course not found'; end if;
    if teacher is distinct from owner and teacher is not null then raise exception 'Schedule with one instructor at a time'; end if;
    teacher:=owner; family:=teacher<>auth.uid();
    if family then
      if not public.auth_user_is_parent_of_child((i->>'child')::uuid) or not private.can_family_book((i->>'child')::uuid,(i->>'class')::uuid) then
        raise exception 'Course or student not available'; end if;
      if i->>'from_class' is not null and i->>'from_class'<>i->>'class' then raise exception 'Choose another time in the same course'; end if;
    elsif not public.auth_user_is_active_instructor_for_child((i->>'child')::uuid) then raise exception 'Student not found or access denied';
    end if;
    if i->>'from_class' is not null and not exists(select from public.classes where id=(i->>'from_class')::uuid and instructor_id=teacher) then raise exception 'Course not found'; end if;
    if (i->>'from_class' is not null)<>(p_kind='reschedule') then raise exception 'Choose the Session to move'; end if;
    if i->>'from_class'=i->>'class' and (i->>'from_start')::time=(i->>'start')::time and ((i->>'from_date')::date=(i->>'date')::date or (i->>'from_day')::int=(i->>'day')::int) then raise exception 'Choose a different time'; end if;
    if (i->>'day' is null)=(i->>'date' is null) or (p_kind='weekly' and i->>'day' is null) or (p_kind in ('one_time','block') and i->>'date' is null)
      or (i->>'from_date' is not null and i->>'date' is null) or (i->>'from_day' is not null and i->>'day' is null) then raise exception 'Choose a date and time'; end if;
    if (i->>'child',i->>'class',coalesce(i->>'date',i->>'day'),i->>'start') in (select a->>'child',a->>'class',coalesce(a->>'date',a->>'day'),a->>'start'
      from jsonb_array_elements(items) a group by 1,2,3,4 having count(*)>1) then raise exception 'Choose each Session once'; end if;
  end loop;
  return jsonb_build_object('items',items,'instructor',teacher,'family',family);
end $$;

-- A location kept off public pages, and a note for the booked students, stay with families in the course.
create or replace function private.sees_place(p_child uuid, p_course uuid, p_facility uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.classes where id=p_course and instructor_id=auth.uid())
    or exists(select from public.child_instructor_relationships where class_id=p_course and child_id=p_child and status in ('active','pending'))
    or not exists(select from public.instructor_locations where id=p_facility and not is_public)
$$;
create or replace function private.describe_items(p_items jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(i.value||jsonb_build_object('student',ch.first_name,'student_name',concat_ws(' ',ch.first_name,ch.last_name),
    'course',c.name,'timezone',c.timezone,'minutes',c.slot_interval_minutes,'price',c.price,'currency',coalesce(c.currency,'USD'),
    'cutoff_hours',c.cancellation_cutoff_hours,
    'after',case when i.value->>'date' is not null then (select case when private.sees_place(ch.id,c.id,(card->>'facility_id')::uuid) then card else card-'location'-'facility_id' end
        -case when exists(select from public.classes where id=c.id and instructor_id=auth.uid()) or exists(select from public.child_instructor_relationships where class_id=c.id and child_id=ch.id and status in ('active','pending')) then '' else 'note' end
        from private.session_card(c.id,(i.value->>'date')::date,(i.value->>'start')::time) card)
      else (select jsonb_build_object('course',c.name,'day',r.day_of_week,'start',i.value->>'start','from',greatest(r.effective_from,(now() at time zone c.timezone)::date),'until',r.effective_until,
        'timezone',c.timezone,'location',coalesce(f.name,c.location)) from public.class_schedule_rules r left join public.instructor_locations f on f.id=coalesce(r.facility_id,c.facility_id)
        where r.class_id=c.id and r.day_of_week=(i.value->>'day')::int limit 1) end,
    'before',case when i.value->>'from_date' is not null then private.session_card((i.value->>'from_class')::uuid,(i.value->>'from_date')::date,(i.value->>'from_start')::time)
      when i.value->>'from_day' is not null then jsonb_build_object('course',b.name,'day',(i.value->>'from_day')::int,'start',i.value->>'from_start','timezone',b.timezone,'location',coalesce((select f.name from public.class_schedule_rules r join public.instructor_locations f on f.id=coalesce(r.facility_id,b.facility_id)
        where r.class_id=b.id and r.day_of_week=(i.value->>'from_day')::int limit 1),(select name from public.instructor_locations where id=b.facility_id),b.location)) end))
    order by i.ordinality),'[]')
  from jsonb_array_elements(p_items) with ordinality i join public.classes c on c.id=(i.value->>'class')::uuid
  join public.children ch on ch.id=(i.value->>'child')::uuid left join public.classes b on b.id=(i.value->>'from_class')::uuid
$$;

-- Past the cancellation deadline a family asks the instructor directly. Later migrations add outcomes.
create or replace function private.family_change_deadline(p_course uuid, p_child uuid, p_date date, p_start time, p_starts timestamptz) returns timestamptz
language sql stable security definer set search_path='' as $$ select p_starts-make_interval(hours=>cancellation_cutoff_hours) from public.classes where id=p_course $$;

create or replace function private.request_problems(p_items jsonb, p_family boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare problems jsonb:='[]'; i jsonb; n integer:=0; e boolean;
begin
  if p_family then
    for i in select value from jsonb_array_elements(p_items) loop
      if i->>'from_date' is not null and now()>(select private.family_change_deadline((i->>'from_class')::uuid,(i->>'child')::uuid,s.base_date,s.base_start,s.starts_at)
          from private.find_session((i->>'from_class')::uuid,(i->>'from_date')::date,(i->>'from_start')::time) s) then
        problems:=problems||jsonb_build_object('item',n,'reason','deadline');
      elsif exists(select from public.session_request_items q join public.session_requests r on r.id=q.request_id and r.status='pending'
          where q.child_id=(i->>'child')::uuid and ((q.class_id=(i->>'class')::uuid and q.base_start=(i->>'start')::time
            and (q.base_date=(i->>'date')::date or q.weekday=(i->>'day')::int))
            or (q.from_class_id=(i->>'from_class')::uuid and q.from_start=(i->>'from_start')::time
            and (q.from_date=(i->>'from_date')::date or q.from_weekday=(i->>'from_day')::int)))) then
        problems:=problems||jsonb_build_object('item',n,'reason','already_requested');
      elsif i->>'day' is not null then
        select exists(select from public.child_instructor_relationships where class_id=(i->>'class')::uuid and child_id=(i->>'child')::uuid and status in ('active','pending') and not dated_only) into e;
        if not e and not exists(select from public.class_schedule_rules r join public.classes c on c.id=r.class_id
            where c.id=(i->>'class')::uuid and c.is_public and r.is_public and r.day_of_week=(i->>'day')::int) then
          problems:=problems||jsonb_build_object('item',n,'reason','not_listed'); end if;
      end if;
      n:=n+1;
    end loop;
  end if;
  if problems='[]' then problems:=private.rehearse(p_items,auth.uid(),p_family); end if;
  return problems;
end $$;

create or replace function public.preview_schedule_change(p_kind text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare plan jsonb;
begin
  plan:=private.prepare_request(p_kind,p_items);
  perform private.lock_courses(plan->'items');
  return jsonb_build_object('items',private.describe_items(plan->'items'),'problems',private.request_problems(plan->'items',(plan->>'family')::boolean));
end $$;

-- Families get a request the instructor reviews. Instructors change their own schedule at once.
-- Sending the same key again returns the first result.
create or replace function public.submit_schedule_change(p_key uuid, p_kind text, p_items jsonb, p_note text default null, p_accepted boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare plan jsonb; items jsonb; r public.session_requests; problems jsonb; i jsonb; n integer:=0; booking jsonb; shown jsonb; family boolean; row_id uuid;
begin
  if p_key is null then raise exception 'Request id is required'; end if;
  plan:=private.prepare_request(p_kind,p_items); family:=(plan->>'family')::boolean; items:=plan->'items';
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_key::text,0));
  select * into r from public.session_requests where requested_by=auth.uid() and request_key=p_key;
  if found then
    if r.input<>p_items or r.kind<>p_kind then raise exception 'This request changed. Review it again.'; end if;
    return jsonb_build_object('id',r.id,'status',r.status);
  end if;
  if family and p_accepted is not true then raise exception 'Review and accept the booking policy to continue.'; end if;
  perform private.lock_courses(items);
  problems:=private.request_problems(items,family);
  if problems<>'[]' then return jsonb_build_object('status','conflict','items',private.describe_items(items),'problems',problems); end if;
  shown:=private.describe_items(items);
  perform set_config('app.schedule_request','new',true);
  insert into public.session_requests(instructor_id,requested_by,request_key,kind,status,input,note,decided_at,decided_by)
  values((plan->>'instructor')::uuid,auth.uid(),p_key,p_kind,case when family then 'pending' else 'approved' end,p_items,nullif(btrim(p_note),''),
    case when not family then now() end,case when not family then auth.uid() end) returning * into r;
  for i in select value from jsonb_array_elements(items) loop
    booking:=null;
    insert into public.session_request_items(request_id,position,child_id,class_id,base_date,base_start,weekday,from_class_id,from_date,from_start,from_weekday,snapshot)
    values(r.id,n,(i->>'child')::uuid,(i->>'class')::uuid,(i->>'date')::date,(i->>'start')::time,(i->>'day')::int,(i->>'from_class')::uuid,
      (i->>'from_date')::date,(i->>'from_start')::time,(i->>'from_day')::int,shown->n) returning id into row_id;
    if family and i->>'day' is not null and not exists(select from public.child_instructor_relationships
      where class_id=(i->>'class')::uuid and child_id=(i->>'child')::uuid and status in ('active','pending') and not dated_only) then
      select public.request_course_booking(c.id,(select id from public.class_schedule_rules where class_id=c.id and day_of_week=(i->>'day')::int order by created_at,id limit 1),
        (i->>'start')::time,(i->>'child')::uuid,(i->>'price')::numeric,true) into booking from public.classes c where c.id=(i->>'class')::uuid;
      if booking->>'status'<>'pending_review' or exists(select from public.session_request_items where booking_id=(booking->>'id')::uuid) then
        raise exception 'This time was already requested or just filled. Review the request again.'; end if;
      update public.session_request_items set booking_id=(booking->>'id')::uuid where id=row_id;
    end if;
    n:=n+1;
  end loop;
  perform set_config('app.schedule_request','',true);
  if family then
    perform private.inbox_notice(r.instructor_id,'instructor','schedule_requested',r.id::text,(items->0->>'class')::uuid,(items->0->>'child')::uuid,jsonb_build_object('request',r.id,'kind',r.kind));
  else
    perform private.apply_changes(items,auth.uid(),false,r.id);
    perform private.finish_request(r.id);
  end if;
  return jsonb_build_object('id',r.id,'status',r.status);
end $$;

-- History and family notices once a request has been applied.
create or replace function private.finish_request(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.session_requests; q public.session_request_items; child uuid; note jsonb;
begin
  select * into strict r from public.session_requests where id=p_id;
  for q in select * from public.session_request_items where request_id=p_id and base_date is not null loop
    insert into public.session_history(class_id,base_date,base_start,child_id,actor_id,action,before_value,after_value)
    values(q.class_id,q.base_date,q.base_start,q.child_id,auth.uid(),case when q.from_date is null then 'student_booked' else 'student_moved' end,q.snapshot->'before',q.snapshot->'after');
  end loop;
  for child in select distinct child_id from public.session_request_items where request_id=p_id and (base_date is not null) loop
    select jsonb_build_object('request',r.id,'kind',r.kind,'date',i.snapshot#>>'{after,date}','start',i.snapshot#>>'{after,start}','from',i.snapshot->'before','count',count(*) over()) into note
      from public.session_request_items i where i.request_id=p_id and i.child_id=child order by i.base_date limit 1;
    perform private.schedule_notice(child,(select class_id from public.session_request_items where request_id=p_id and child_id=child limit 1),
      case when r.kind='reschedule' then 'session_moved' else 'session_booked' end,r.id::text,note);
  end loop;
  -- One notice per weekly change, with both times. A first enrollment has its own booking notice.
  for q in select * from public.session_request_items where request_id=p_id and weekday is not null and booking_id is null order by position loop
    perform private.schedule_notice(q.child_id,q.class_id,'weekly_time_changed',r.id::text||':'||q.position,jsonb_build_object('request',r.id,'kind',r.kind,'day',q.weekday,'start',to_char(q.base_start,'HH24:MI'),
      'from',case when q.from_weekday is not null then jsonb_build_object('day',q.from_weekday,'start',to_char(q.from_start,'HH24:MI'),'course',q.snapshot#>>'{before,course}') end));
  end loop;
end $$;

create or replace function public.review_schedule_request(p_id uuid, p_action text, p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.session_requests; items jsonb; q public.session_request_items; found_problems text; outcome jsonb; message text; changed jsonb;
begin
  if p_action is null or p_action not in ('approve','decline') then raise exception 'Invalid booking decision.'; end if;
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('child',i.child_id,'class',i.class_id,'date',i.base_date,'start',i.base_start,'day',i.weekday,
    'from_class',i.from_class_id,'from_date',i.from_date,'from_start',i.from_start,'from_day',i.from_weekday,'booking',i.booking_id)) order by i.position) into items
  from public.session_request_items i join public.session_requests s on s.id=i.request_id where s.id=p_id and s.instructor_id=auth.uid();
  if items is null then raise exception 'Request not found'; end if;
  perform private.lock_courses(items);
  select * into r from public.session_requests where id=p_id for update;
  if r.status<>'pending' then
    -- A second tap on the same decision is not an error.
    if r.status=(case p_action when 'approve' then 'approved' else 'declined' end) then return jsonb_build_object('id',r.id,'status',r.status); end if;
    raise exception 'This request is no longer pending. Refresh to see its status.';
  end if;
  perform set_config('app.schedule_request',r.id::text,true);
  if p_action='decline' then
    for q in select * from public.session_request_items where request_id=r.id and booking_id is not null loop
      if exists(select from public.booking_requests where id=q.booking_id and status='pending_review') then
        perform public.review_booking_request(q.booking_id,'decline',p_note); end if;
    end loop;
    update public.session_requests set status='declined',instructor_note=nullif(btrim(p_note),''),decided_at=now(),decided_by=auth.uid() where id=r.id;
    for q in select distinct on (child_id) * from public.session_request_items where request_id=r.id and booking_id is null loop
      perform private.schedule_notice(q.child_id,q.class_id,'schedule_declined',r.id::text,jsonb_build_object('request',r.id,'kind',r.kind));
    end loop;
    perform set_config('app.schedule_request','',true);
    return jsonb_build_object('id',r.id,'status','declined');
  end if;
  -- The family agreed to a time and place. If either changed since, they choose again.
  select jsonb_agg(jsonb_build_object('item',i.position,'reason','session_changed') order by i.position) into changed from public.session_request_items i
    cross join lateral (values(i.snapshot->'after',private.session_card(i.class_id,i.base_date,i.base_start)),(i.snapshot->'before',private.session_card(i.from_class_id,i.from_date,i.from_start))) t(was,is_)
    where i.request_id=r.id and i.base_date is not null and t.was is not null and t.is_ is not null
      and ((t.was->>'starts_at')::timestamptz<>(t.is_->>'starts_at')::timestamptz or (t.was ? 'location' and t.was->>'facility_id' is distinct from t.is_->>'facility_id'));
  if changed is not null then
    update public.session_requests set conflict=changed where id=r.id;
    perform set_config('app.schedule_request','',true);
    return jsonb_build_object('id',r.id,'status','conflict','problems',changed);
  end if;
  begin
    perform private.apply_changes(items,r.requested_by,true,r.id);
    for q in select * from public.session_request_items where request_id=r.id and booking_id is not null order by position loop
      begin
        outcome:=public.review_booking_request(q.booking_id,'approve',p_note);
        message:=null;
      exception when raise_exception then get stacked diagnostics message=message_text; end;
      if message is not null or outcome->>'status'<>'approved' then
        raise exception 'These times are no longer available.' using errcode='DG001',
          detail=jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('item',q.position,'reason',case when message is null then 'full' else 'unavailable' end,'message',message)))::text; end if;
    end loop;
  exception when sqlstate 'DG001' then
    get stacked diagnostics found_problems=pg_exception_detail;
    -- Nothing above was kept. The family still has every original Session.
    update public.session_requests set conflict=found_problems::jsonb where id=r.id;
    perform set_config('app.schedule_request','',true);
    return jsonb_build_object('id',r.id,'status','conflict','problems',found_problems::jsonb);
  end;
  perform set_config('app.schedule_request','',true);
  update public.session_requests set status='approved',conflict=null,instructor_note=nullif(btrim(p_note),''),decided_at=now(),decided_by=auth.uid() where id=r.id;
  perform private.finish_request(r.id);
  return jsonb_build_object('id',r.id,'status','approved');
end $$;
-- Part of a group cannot be decided alone.
select private.patch_function('public.review_booking_request(uuid,text,text)',
  $x$  -- Lock the course before either competing request, matching the booking$x$,
  $x$  if exists(select from public.session_request_items i where i.booking_id=p_request_id
    and i.request_id::text is distinct from current_setting('app.schedule_request',true)) then
    raise exception 'Review this family''s whole request together.';
  end if;
  -- Lock the course before either competing request, matching the booking$x$);

create or replace function public.withdraw_schedule_request(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.session_requests;
begin
  perform private.lock_courses((select jsonb_agg(jsonb_build_object('class',i.class_id)) from public.session_request_items i
    join public.session_requests s on s.id=i.request_id where s.id=p_id and s.requested_by=auth.uid()));
  select * into r from public.session_requests where id=p_id and requested_by=auth.uid() for update;
  if not found then raise exception 'Request not found'; end if;
  if r.status='pending' then
    update public.session_requests set status='withdrawn',decided_at=now(),decided_by=auth.uid() where id=r.id;
    update public.booking_requests set status='declined',updated_at=now(),instructor_note='Withdrawn by the family.'
      where id in (select booking_id from public.session_request_items where request_id=r.id) and status='pending_review';
  elsif r.status<>'withdrawn' then raise exception 'The instructor already answered this request. Refresh to see it.';
  end if;
  return jsonb_build_object('id',r.id,'status','withdrawn');
end $$;

-- ---------------------------------------------------------------- moving a whole Session
create or replace function public.move_session(p_class_id uuid, p_date date, p_start time, p_new_date date, p_new_start time,
  p_location_id uuid default null, p_note text default null, p_preview boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.classes; s record; after_card jsonb; before_card jsonb; problems jsonb:='[]'; warnings jsonb:='[]'; students jsonb; child record; t record; other text; found_text text; place uuid;
begin
  select * into c from public.classes where id=p_class_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Course not found'; end if;
  if p_new_date is null or p_new_start is null then raise exception 'Choose a date and time'; end if;
  if p_location_id is not null and not exists(select from public.instructor_locations where id=p_location_id and instructor_id=auth.uid()) then raise exception 'Choose one of your saved locations'; end if;
  select * into s from private.find_session(c.id,p_date,p_start);
  if not found then raise exception 'This Session changed. Refresh your calendar.'; end if;
  before_card:=private.session_card(c.id,p_date,p_start);
  select coalesce(jsonb_agg(jsonb_build_object('id',ch.id,'name',concat_ws(' ',ch.first_name,ch.last_name)) order by ch.first_name),'[]') into students
    from private.student_sessions(c.id,s.session_date,s.session_date) a join public.children ch on ch.id=a.child_id where a.base_date=p_date and a.base_start=p_start;
  perform pg_advisory_xact_lock(hashtextextended(k,24)) from (select value->>'id' k from jsonb_array_elements(students) order by 1) locks;
  if s.starts_at<=now() then problems:=problems||jsonb_build_object('reason','past'); end if;
  if s.cancelled then problems:=problems||jsonb_build_object('reason','cancelled'); end if;
  begin
    -- An untouched location keeps following the course.
    place:=nullif(p_location_id,(select coalesce(r.facility_id,c.facility_id) from public.class_schedule_rules r where r.id=s.rule_id));
    if p_location_id is null then select facility_id into place from public.session_moves where class_id=c.id and base_date=p_date and base_start=p_start; end if;
    if (p_new_date,p_new_start)=(p_date,p_start) and place is null then
      delete from public.session_moves where class_id=c.id and base_date=p_date and base_start=p_start;
    else
      insert into public.session_moves(class_id,base_date,base_start,new_date,new_start,facility_id,note,moved_by)
      values(c.id,p_date,p_start,p_new_date,p_new_start,place,nullif(btrim(p_note),''),auth.uid())
      on conflict(class_id,base_date,base_start) do update set new_date=excluded.new_date,new_start=excluded.new_start,
        facility_id=excluded.facility_id,note=excluded.note,moved_by=excluded.moved_by,updated_at=now();
    end if;
    select * into t from private.find_session(c.id,p_date,p_start);
    after_card:=private.session_card(c.id,p_date,p_start);
    if t.starts_at<=now() then problems:=problems||jsonb_build_object('reason','past'); end if;
    if (t.ends_at at time zone c.timezone)::date<>t.session_date then problems:=problems||jsonb_build_object('reason','midnight'); end if;
    if t.cancelled and not s.cancelled then problems:=problems||jsonb_build_object('reason','cancelled'); end if;
    if t.blocked or exists(select from private.course_sessions(c.id,t.session_date,t.session_date) o where (o.base_date,o.base_start)<>(p_date,p_start)
      and not o.cancelled and o.starts_at<t.ends_at and t.starts_at<o.ends_at
      and (o.moved or exists(select from private.student_sessions(c.id,o.session_date,o.session_date) b where b.base_date=o.base_date and b.base_start=o.base_start)
        or private.session_open_places(c.id,o.base_date,o.base_start) is distinct from o.capacity and not o.blocked)) then
      problems:=problems||jsonb_build_object('reason','occupied'); end if;
    for child in select (value->>'id')::uuid id,value->>'name' as name from jsonb_array_elements(students) loop
      if (select count(*) from private.student_sessions(c.id,t.session_date,t.session_date,child.id))>1 then
        problems:=problems||jsonb_build_object('reason','already_booked','student',child.name);
      else other:=private.student_overlap(child.id,t.starts_at,t.ends_at,c.id,p_date,p_start);
        if other is not null then problems:=problems||jsonb_build_object('reason','overlap','student',child.name,'course',other); end if;
      end if;
    end loop;
    select coalesce(jsonb_agg(distinct jsonb_build_object('reason','teaching','course',o.name)),'[]') into warnings from public.classes o
      where o.instructor_id=c.instructor_id and o.id<>c.id and o.status in ('open','full') and exists(
        select from private.student_sessions(o.id,(t.starts_at at time zone o.timezone)::date-1,(t.ends_at at time zone o.timezone)::date+1) b
        where not b.cancelled and b.starts_at<t.ends_at and t.starts_at<b.ends_at);
    if problems<>'[]' then raise exception using errcode='DG001'; end if;
    if p_preview then raise exception using errcode='DG002'; end if;
  exception when sqlstate 'DG002' or sqlstate 'DG001' then null; end;
  if problems='[]' and not p_preview and before_card is distinct from after_card then
    insert into public.session_history(class_id,base_date,base_start,actor_id,action,before_value,after_value) values(c.id,p_date,p_start,auth.uid(),'session_moved',before_card,after_card);
    for child in select (value->>'id')::uuid id from jsonb_array_elements(students) loop
      perform private.schedule_notice(child.id,c.id,'session_moved',gen_random_uuid()::text,jsonb_build_object('date',after_card->>'date','start',after_card->>'start','from',before_card));
    end loop;
  end if;
  return jsonb_build_object('status',case when problems<>'[]' then 'conflict' when p_preview then 'preview' else 'moved' end,
    'before',before_card,'after',after_card,'students',students,'capacity',s.capacity,'problems',problems,'warnings',warnings);
end $$;

-- ---------------------------------------------------------------- reading the schedule
create or replace function private.request_json(r public.session_requests) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',r.id,'kind',r.kind,'status',r.status,'note',r.note,'instructor_note',r.instructor_note,'conflict',r.conflict,'created_at',r.created_at,'decided_at',r.decided_at,
    'parent_id',r.requested_by,'family',(select full_name from public.profiles where id=r.requested_by),'instructor',(select full_name from public.profiles where id=r.instructor_id),
    'items',(select jsonb_agg(i.snapshot||jsonb_build_object('id',i.id,'booking_id',i.booking_id) order by i.position) from public.session_request_items i where i.request_id=r.id))
$$;
create or replace function public.get_my_schedule_requests() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(private.request_json(r) order by r.created_at desc),'[]') from (select * from public.session_requests
    where requested_by=auth.uid() and instructor_id<>requested_by order by created_at desc limit 100) r
$$;
create or replace function public.get_instructor_schedule_requests(p_pending boolean default true) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(private.request_json(r) order by r.created_at),'[]') from (select * from public.session_requests
    where instructor_id=auth.uid() and requested_by<>instructor_id and (not p_pending or status='pending') order by created_at desc limit 200) r
$$;

-- Every Session for the signed-in parent's students, in all courses.
create or replace function public.get_family_sessions(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or p_from is null or p_to is null or p_to<p_from or p_to>p_from+200 then raise exception 'Choose a shorter date range'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('child_id',ch.id,'student',ch.first_name,'class_id',c.id,'course',c.name,'instructor_id',c.instructor_id,'instructor',p.full_name,
      'base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),
      'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,'one_time',s.added,'moved',s.moved,'cancelled',s.cancelled,'note',s.note,
      'place',coalesce(f.name,c.location),'location',private.location_card(s.facility_id,true),
      'change_by',private.family_change_deadline(c.id,ch.id,s.base_date,s.base_start,s.starts_at),
      'pending_request',(select r.id from public.session_request_items i join public.session_requests r on r.id=i.request_id and r.status='pending'
        where i.child_id=ch.id and i.from_class_id=c.id and i.from_start=s.base_start and (i.from_date=s.base_date or i.from_weekday=extract(isodow from s.base_date)::int) limit 1)
    ) order by s.starts_at,ch.first_name),'[]')
    from public.parent_child_relationships link join public.children ch on ch.id=link.child_id
    join public.child_instructor_relationships e on e.child_id=ch.id and e.status in ('active','pending')
    join public.classes c on c.id=e.class_id join public.profiles p on p.id=c.instructor_id
    cross join lateral private.student_sessions(c.id,p_from,p_to,ch.id) s
    left join public.instructor_locations f on f.id=s.facility_id
    where link.parent_id=auth.uid() and (s.ends_at>now() or s.starts_at>=e.created_at));
end $$;

-- Dated openings a family can ask for in one course.
create or replace function public.get_session_openings(p_class_id uuid, p_child_id uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.classes; teacher boolean;
begin
  select * into c from public.classes where id=p_class_id; teacher:=c.instructor_id=auth.uid();
  if c.id is null or not (teacher or (public.auth_user_is_parent_of_child(p_child_id) and private.can_family_book(p_child_id,c.id))) then raise exception 'Course or student not available'; end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+62 then raise exception 'Choose a shorter date range'; end if;
  if teacher and p_child_id is not null and not public.auth_user_is_active_instructor_for_child(p_child_id) then raise exception 'Student not found or access denied'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),
      'end',to_char(s.end_time,'HH24:MI'),'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,'place',case when seen.ok then coalesce(f.name,c.location) end,'location',case when seen.ok then private.location_card(s.facility_id,false) end,
      'open',seats.n,'problem',case when p_child_id is not null then private.place_problem(p_child_id,c.id,s.base_date,s.base_start,not teacher) end) order by s.starts_at),'[]')
    from private.course_sessions(c.id,p_from,p_to) s
    cross join lateral (select private.session_open_places(c.id,s.base_date,s.base_start) n) seats
    cross join lateral (select private.sees_place(p_child_id,c.id,s.facility_id) ok) seen
    left join public.instructor_locations f on f.id=s.facility_id
    where s.starts_at>now() and seats.n>0);
end $$;

-- The instructor's schedule across courses and locations, with rosters and open places.
create or replace function public.get_instructor_sessions(p_from date, p_to date, p_class_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.profiles where id=auth.uid() and role='instructor') then raise exception 'Sign in with your instructor account'; end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+62 then raise exception 'Choose a shorter date range'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('class_id',c.id,'course',c.name,'rule_id',s.rule_id,'base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),
      'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,
      'facility_id',s.facility_id,'place',coalesce(f.name,c.location),'capacity',s.capacity,'open',case when s.capacity is null then null when c.status in ('cancelled','completed') then 0
        else greatest(0,s.capacity-cardinality(coalesce(who.ids,'{}'))-held.n)*(not s.blocked and not s.cancelled)::int end,
      'held',held.n,'moved',s.moved,'cancelled',s.cancelled,'blocked',s.blocked,'note',s.note,'students',coalesce(who.list,'[]')) order by s.starts_at,c.name),'[]')
    from public.classes c
    cross join lateral private.course_sessions(c.id,p_from,p_to) s
    left join public.instructor_locations f on f.id=s.facility_id
    left join lateral (select array_agg(a.child_id) ids,jsonb_agg(jsonb_build_object('id',a.child_id,'first_name',ch.first_name,'last_name',ch.last_name,'one_time',a.added,
        'parent_id',(select l.parent_id from public.parent_child_relationships l where l.child_id=ch.id order by l.parent_id limit 1),
        'parent_name',(select p.full_name from public.parent_child_relationships l join public.profiles p on p.id=l.parent_id where l.child_id=ch.id order by l.parent_id limit 1)) order by ch.first_name) list
      from (select distinct b.* from private.student_sessions(c.id,s.session_date,s.session_date) b) a join public.children ch on ch.id=a.child_id
      where a.base_date=s.base_date and a.base_start=s.base_start) who on true
    cross join lateral (select count(*)::int n from public.course_waitlist_entries w left join public.booking_requests b on b.id=w.booking_id
      where w.class_id=c.id and w.status='offered' and w.offer_expires_at>now()
        and (c.slot_interval_minutes is null or (b.day_of_week=extract(isodow from s.base_date)::int and b.slot_start_time=s.base_start))) held
    where c.instructor_id=auth.uid() and (p_class_id is null or c.id=p_class_id) and (c.status not in ('cancelled','completed') or who.ids is not null)
      and (not s.blocked or who.ids is not null));
end $$;

-- Entry instructions for one booked Session, only inside the release window. Checked every time it is opened.
create or replace function public.get_session_access(p_class_id uuid, p_child_id uuid, p_date date, p_start time) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s record; a private.location_access; opens timestamptz;
begin
  if not public.auth_user_is_parent_of_child(p_child_id) then raise exception 'Session not found'; end if;
  select b.* into s from private.find_session(p_class_id,p_date,p_start) f cross join lateral private.student_sessions(p_class_id,f.session_date,f.session_date,p_child_id) b
    where b.base_date=p_date and b.base_start=p_start and not b.cancelled
      and exists(select from public.child_instructor_relationships e where e.class_id=p_class_id and e.child_id=p_child_id and e.status='active');
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select x.* into a from private.location_access x join public.instructor_locations l on l.id=x.location_id join public.classes c on c.id=p_class_id and c.instructor_id=l.instructor_id where x.location_id=s.facility_id;
  if not found or coalesce(a.gate_code,a.entry_instructions) is null then return jsonb_build_object('status','none'); end if;
  opens:=s.starts_at-make_interval(hours=>a.release_hours);
  if now()>=s.ends_at then return jsonb_build_object('status','ended'); end if;
  if now()<opens then return jsonb_build_object('status','locked','opens_at',opens); end if;
  return jsonb_build_object('status','open','gate_code',a.gate_code,'entry_instructions',a.entry_instructions,'closes_at',s.ends_at);
end $$;

-- The next Session follows moves and single bookings. Students without a weekly time see the course's next one.
create or replace function private.student_next_session(p_class_id uuid, p_child_id uuid) returns timestamptz
language sql stable security definer set search_path='' as $$
  with c as (select id,(now() at time zone timezone)::date as today,slot_interval_minutes from public.classes where id=p_class_id)
  select coalesce((select min(s.starts_at) from c cross join lateral private.student_sessions(c.id,c.today,c.today+60,p_child_id) s where not s.cancelled and s.starts_at>now()),
    (select min(s.starts_at) from c cross join lateral private.course_sessions(c.id,c.today,c.today+60) s where not s.cancelled and s.starts_at>now()
      and exists(select from public.child_instructor_relationships e where e.class_id=c.id and e.child_id=p_child_id and not e.dated_only and e.status in ('active','pending'))
      and c.slot_interval_minutes is not null and not exists(select from public.class_slot_assignments a where a.class_id=c.id and a.child_id=p_child_id)))
$$;

-- ---------------------------------------------------------------- Today's agenda, with moved Sessions and single bookings
create or replace function private.agenda_student(p_enrollment public.child_instructor_relationships, p_course public.classes, p_date date, p_start time, p_added boolean)
returns json language sql stable security definer set search_path='' as $$
  select json_build_object('child_id',ch.id,'first_name',ch.first_name,'last_name',ch.last_name,
    'has_medical_flag',ch.notes is not null and btrim(ch.notes)<>'',
    'has_form_alert',exists(
      select from public.class_forms cf join public.form_templates ft on ft.id=cf.template_id and ft.is_active
      cross join lateral (select exists(select from public.form_template_questions tq join public.question_bank qb on qb.id=tq.question_id
        where tq.template_id=cf.template_id and qb.category='isr_buds') as daily) k
      where cf.class_id=(p_course).id and (cf.is_mandatory_for_enrollment or k.daily) and not exists(
        select from public.form_submissions fs where fs.class_id=(p_course).id and fs.child_id=ch.id and fs.template_id=cf.template_id
          and case when k.daily then coalesce(fs.session_date,(fs.signed_at at time zone (p_course).timezone)::date)=p_date else fs.session_date is null end)),
    'enrollment_status',(p_enrollment).status,'one_time',p_added,
    'slot_start_time',to_char(p_start,'HH24:MI:SS'),'slot_day_of_week',case when p_start is not null then extract(isodow from p_date)::int end)
  from public.children ch where ch.id=(p_enrollment).child_id
$$;
create or replace function public.get_instructor_agenda(p_date date) returns json
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists(select from public.profiles where id=auth.uid() and role='instructor') then raise exception 'Sign in with your instructor account'; end if;
  if p_date is null then raise exception 'Agenda date is required'; end if;
  return (
    with blocks as (
      -- The usual window for the day, holding every Session that was not moved.
      select r.id as rule,c.id as course,false as moved,null::date as base_date,null::time as base_start,
        coalesce(x.override_start_time,r.start_time) as starts,coalesce(x.override_end_time,r.end_time) as ends,coalesce(r.facility_id,c.facility_id) as place
      from public.classes c join public.class_schedule_rules r on r.class_id=c.id and r.day_of_week=extract(isodow from p_date)::int
        and r.effective_from<=p_date and (r.effective_until is null or r.effective_until>=p_date)
      left join public.class_schedule_exceptions x on x.class_id=c.id and x.exception_date=p_date
      where c.instructor_id=auth.uid() and not (x.id is not null and x.is_cancelled and x.override_start_time is null)
        and not (c.slot_interval_minutes is null and exists(select from public.session_moves m where m.class_id=c.id and m.base_date=p_date))
      union all
      -- Each Session moved to this day stands alone.
      select s.rule_id,c.id,true,s.base_date,s.base_start,s.start_time,s.end_time,s.facility_id
      from public.classes c cross join lateral private.course_sessions(c.id,p_date,p_date) s
      where c.instructor_id=auth.uid() and s.moved and not s.cancelled
    )
    select json_build_object('date',p_date,'sessions',coalesce(json_agg(json_build_object(
      'schedule_rule_id',b.rule,'class_id',c.id,'class_name',c.name,'class_code',c.class_code,'timezone',c.timezone,
      'location',coalesce(f.name,c.location),'location_detail',r.location_detail,'moved',b.moved,'base_date',b.base_date,
      'start_time',to_char(b.starts,'HH24:MI:SS'),'end_time',to_char(b.ends,'HH24:MI:SS'),'slot_interval_minutes',c.slot_interval_minutes,
      'sort_key',to_char(b.starts,'HH24:MI:SS'),'season_start',r.effective_from,'season_end',r.effective_until,
      'recurring_days_label',(select string_agg((array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[rr.day_of_week],' · ' order by rr.day_of_week)
        from public.class_schedule_rules rr where rr.class_id=c.id and rr.effective_from<=p_date and (rr.effective_until is null or rr.effective_until>=p_date)),
      'duration_minutes',(extract(epoch from b.ends-b.starts)/60)::int,
      'swimmers',coalesce((select json_agg(private.agenda_student(e,c,p_date,case when c.slot_interval_minutes is not null then at.start_time end,coalesce(at.added,false))
          order by at.start_time nulls last,ch.last_name,ch.first_name)
        from public.child_instructor_relationships e join public.children ch on ch.id=e.child_id
        left join lateral (select s.start_time,s.added from private.student_sessions(c.id,p_date,p_date,e.child_id) s
          where s.moved=b.moved and s.rule_id=b.rule and (not b.moved or (s.base_date,s.base_start)=(b.base_date,b.base_start)) limit 1) at on true
        where e.class_id=c.id and e.status in ('active','pending') and (at.start_time is not null
          or (not b.moved and c.slot_interval_minutes is not null and not e.dated_only
            and not exists(select from public.class_slot_assignments a where a.class_id=c.id and a.child_id=e.child_id)))),'[]'::json)
    ) order by b.starts,c.name),'[]'::json))
    from blocks b join public.classes c on c.id=b.course join public.class_schedule_rules r on r.id=b.rule
    left join public.instructor_locations f on f.id=b.place
  );
end $$;

-- An instructor adds a student they already teach to another of their courses. Guests become enrolled.
create or replace function public.enroll_linked_student(p_class_id uuid, p_child_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.classes where id=p_class_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Course not found'; end if;
  if not public.auth_user_is_instructor_for_child(p_child_id) then raise exception 'Student not found or access denied'; end if;
  insert into public.child_instructor_relationships(class_id,child_id,instructor_id,status) values(p_class_id,p_child_id,auth.uid(),'active')
  on conflict(child_id,class_id) where class_id is not null do update set status='active',dated_only=false;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where (n.nspname='private' and p.proname in ('normalize_date_change','keep_past','keep_past_first','guest_places','settle_dated_places','sees_place','course_sessions','student_sessions','find_session','session_open_places','student_overlap','check_dated_sessions','recheck_weekly_dates',
        'check_course_dates','schedule_notice','session_card','place_problem','release_place','add_place','close_guest','assign_weekly','apply_changes','expand_items','lock_courses','rehearse','can_family_book',
        'prepare_request','describe_items','family_change_deadline','request_problems','finish_request','request_json','student_next_session','agenda_student'))
      or (n.nspname='public' and p.proname in ('booking_places','preview_schedule_change','submit_schedule_change','review_schedule_request','withdraw_schedule_request','move_session','get_my_schedule_requests',
        'get_instructor_schedule_requests','get_family_sessions','get_session_openings','get_instructor_sessions','get_session_access','enroll_linked_student','assign_class_slot','get_instructor_agenda')) loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' and f.sig::text not like '%booking_places%' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
commit;
