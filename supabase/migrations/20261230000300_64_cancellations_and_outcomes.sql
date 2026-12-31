-- Requires 63. Versioned course policies, dated cancellations, no-shows and one billing outcome for each.
-- Existing courses start with their current deadline and no billing outcome.
-- Nothing here moves money: a refund is only marked ready, then the payment-refund function asks the provider.
-- Safe to replay.
begin;

create table if not exists public.course_policies(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  version integer not null,
  cutoff_hours integer not null check (cutoff_hours between 0 and 8760),
  on_time text not null default 'none' check (on_time in ('none','credit','refund','review')),
  on_time_amount numeric(10,2),
  late text not null default 'none' check (late in ('none','credit','fee','refund','review')),
  late_amount numeric(10,2),
  no_show text not null default 'none' check (no_show in ('none','credit','fee','refund','review')),
  no_show_amount numeric(10,2),
  created_by uuid references public.profiles(id), created_at timestamptz not null default now(),
  unique(class_id,version),
  -- An amount is part of every billing outcome, because course prices can cover one Session or a whole booking.
  check ((on_time in ('credit','refund'))=(on_time_amount is not null) and coalesce(on_time_amount,1)>0),
  check ((late in ('credit','fee','refund'))=(late_amount is not null) and coalesce(late_amount,1)>0),
  check ((no_show in ('credit','fee','refund'))=(no_show_amount is not null) and coalesce(no_show_amount,1)>0)
);
insert into public.course_policies(class_id,version,cutoff_hours) select id,1,cancellation_cutoff_hours from public.classes on conflict do nothing;

create or replace function private.current_policy(p_course uuid) returns uuid language sql stable security definer set search_path='' as $$
  select id from public.course_policies where class_id=p_course order by version desc limit 1
$$;
-- The older deadline setting stays in step and also creates a new version.
create or replace function private.version_course_deadline() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.course_policies;
begin
  select * into p from public.course_policies where class_id=new.id order by version desc limit 1;
  if p.id is null then insert into public.course_policies(class_id,version,cutoff_hours,created_by) values(new.id,1,new.cancellation_cutoff_hours,auth.uid());
  elsif p.cutoff_hours<>new.cancellation_cutoff_hours then
    insert into public.course_policies(class_id,version,cutoff_hours,on_time,on_time_amount,late,late_amount,no_show,no_show_amount,created_by)
    values(new.id,p.version+1,new.cancellation_cutoff_hours,p.on_time,p.on_time_amount,p.late,p.late_amount,p.no_show,p.no_show_amount,auth.uid());
  end if;
  return null;
end $$;
drop trigger if exists version_course_deadline on public.classes;
create trigger version_course_deadline after insert or update of cancellation_cutoff_hours on public.classes for each row execute function private.version_course_deadline();

-- Each booking keeps the version the family accepted.
alter table public.child_instructor_relationships add column if not exists policy_id uuid references public.course_policies(id);
alter table public.booking_requests add column if not exists policy_id uuid references public.course_policies(id);
alter table public.session_request_items add column if not exists policy_id uuid references public.course_policies(id);
alter table public.session_places add column if not exists policy_id uuid references public.course_policies(id);
alter table public.child_instructor_relationships disable trigger user;
update public.child_instructor_relationships e set policy_id=p.id from public.course_policies p where p.class_id=e.class_id and p.version=1 and e.policy_id is null;
alter table public.child_instructor_relationships enable trigger user;
alter table public.booking_requests disable trigger user;
update public.booking_requests b set policy_id=p.id from public.course_policies p where p.class_id=b.course_id and p.version=1 and b.policy_id is null;
alter table public.booking_requests enable trigger user;
update public.session_request_items i set policy_id=p.id from public.course_policies p where p.class_id=i.class_id and p.version=1 and i.policy_id is null;
update public.session_places i set policy_id=p.id from public.course_policies p where p.class_id=i.class_id and p.version=1 and i.policy_id is null;

create or replace function private.pin_policy() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='booking_requests' then
    new.policy_id:=case when tg_op='UPDATE' then old.policy_id else private.current_policy(new.course_id) end;
  elsif tg_table_name='session_request_items' then new.policy_id:=private.current_policy(new.class_id);
  elsif tg_table_name='session_places' then
    -- Families accepted the version on their request. An instructor's move keeps the version the student already had.
    new.policy_id:=coalesce((select i.policy_id from public.session_request_items i join public.session_requests r on r.id=i.request_id
        where i.request_id=new.request_id and i.child_id=new.child_id and i.class_id=new.class_id and i.base_date=new.base_date and i.base_start=new.base_start and r.requested_by<>r.instructor_id limit 1),
      (select e.policy_id from public.child_instructor_relationships e where e.class_id=new.class_id and e.child_id=new.child_id),private.current_policy(new.class_id));
  elsif new.class_id is null then return new;
  elsif tg_op='INSERT' or (old.status='inactive' and new.status<>'inactive') or (old.dated_only and not new.dated_only) then
    new.policy_id:=coalesce((select policy_id from public.booking_requests where course_id=new.class_id and swimmer_id=new.child_id and status in ('pending_review','approved')
      order by created_at desc limit 1),private.current_policy(new.class_id));
  else new.policy_id:=old.policy_id;
  end if;
  return new;
end $$;
-- A weekly time added later keeps the version accepted on its own request. Null follows the enrollment.
alter table public.class_slot_assignments add column if not exists policy_id uuid references public.course_policies(id);
do $$ declare t text; begin
  foreach t in array array['child_instructor_relationships','booking_requests','session_request_items','session_places'] loop
    execute format('drop trigger if exists pin_policy on public.%I',t);
    execute format('create trigger pin_policy before insert or update on public.%I for each row execute function private.pin_policy()',t);
  end loop;
end $$;

-- One row for each cancellation or no-show. A correction closes the row and keeps it.
create table if not exists public.session_outcomes(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  base_date date not null, base_start time not null,
  session_date date not null, starts_at timestamptz not null,
  kind text not null check (kind in ('cancelled','no_show')),
  timing text check (timing in ('on_time','late')),
  reason text check (char_length(reason)<=500),
  actor_id uuid not null references public.profiles(id), actor_role text not null check (actor_role in ('parent','instructor')),
  policy_id uuid not null references public.course_policies(id),
  outcome text not null, amount numeric(10,2), currency text not null default 'USD',
  previous_mark text,
  created_at timestamptz not null default now(),
  corrected_at timestamptz, corrected_by uuid references public.profiles(id), correction_note text check (char_length(correction_note)<=500),
  -- The student took the same Session again. The first cancellation stays in history.
  rebooked_at timestamptz
);
create unique index if not exists session_outcomes_one on public.session_outcomes(class_id,child_id,base_date,base_start) where corrected_at is null and rebooked_at is null;
create index if not exists session_outcomes_child on public.session_outcomes(child_id,class_id);

-- A cancelled Session the student is booked in again. The first cancellation stays in history and its billing is undone.
-- Checks the schedule itself, because a student can return singly, by weekly time or by joining the course again.
create or replace function private.close_retaken(p_course uuid, p_child uuid) returns void language plpgsql security definer set search_path='' as $$
declare o record;
begin
  for o in select x.id,x.reason,x.outcome from public.session_outcomes x where x.class_id=p_course and x.child_id=p_child and x.kind='cancelled' and x.corrected_at is null and x.rebooked_at is null and x.starts_at>now()
    and exists(select from private.find_session(p_course,x.base_date,x.base_start) f cross join lateral private.student_sessions(p_course,f.session_date,f.session_date,p_child) b
      where b.base_date=x.base_date and b.base_start=x.base_start) loop
    update public.session_outcomes set rebooked_at=now() where id=o.id;
    -- Money paid for the course they left is still the instructor's to decide.
    if (o.reason,o.outcome) is distinct from ('Left the course','review') then perform private.unbill_outcome(o.id); end if;
  end loop;
end $$;
create or replace function private.note_rebooking() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='child_instructor_relationships' then
    if new.class_id is not null and new.status in ('active','pending') then perform private.close_retaken(new.class_id,new.child_id); end if;
  elsif tg_table_name='class_slot_assignments' then perform private.close_retaken(new.class_id,new.child_id);
  elsif (new.kind='added' and tg_op='INSERT') or (new.kind='removed' and tg_op='UPDATE' and new.ended_at is not null) then
    perform private.close_retaken(new.class_id,new.child_id); end if;
  return null;
end $$;
drop trigger if exists note_rebooking on public.session_places;
create trigger note_rebooking after insert or update on public.session_places for each row execute function private.note_rebooking();
drop trigger if exists z_note_rebooking on public.class_slot_assignments;
create trigger z_note_rebooking after insert or update of day_of_week,slot_start_time on public.class_slot_assignments for each row execute function private.note_rebooking();
drop trigger if exists z_note_rebooking on public.child_instructor_relationships;
create trigger z_note_rebooking after update of status,dated_only on public.child_instructor_relationships for each row execute function private.note_rebooking();

create table if not exists public.billing_adjustments(
  id uuid primary key default gen_random_uuid(),
  outcome_id uuid not null unique references public.session_outcomes(id) on delete cascade,
  instructor_id uuid not null references public.profiles(id), enrollment_id uuid not null references public.child_instructor_relationships(id),
  kind text not null check (kind in ('credit','fee','refund','review')),
  amount numeric(10,2), currency text not null,
  -- recorded: in the billing records. needs_review: the instructor decides. ready: waiting for the instructor to send the refund.
  -- sending: asked the provider. refunded: the provider confirmed it. voided: corrected. settled: closed by the instructor.
  state text not null check (state in ('recorded','needs_review','ready','sending','refunded','failed','voided','settled')),
  payment_id uuid references public.payments(id), obligation_id uuid references public.payment_obligations(id),
  provider_refund_id text, note text check (char_length(note)<=500), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Where a review came from, so the same Session is not billed twice, and when a refund last went to the provider.
alter table public.billing_adjustments add column if not exists before_review text, add column if not exists asked_at timestamptz;
create index if not exists billing_adjustments_instructor on public.billing_adjustments(instructor_id,state);
do $$ declare t text; begin
  foreach t in array array['course_policies','session_outcomes','billing_adjustments'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to service_role',t);
  end loop;
end $$;
grant update on public.billing_adjustments to service_role;

create or replace function private.policy_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'version',p.version,'cutoff_hours',p.cutoff_hours,'on_time',p.on_time,'on_time_amount',p.on_time_amount,
    'late',p.late,'late_amount',p.late_amount,'no_show',p.no_show,'no_show_amount',p.no_show_amount,'currency',coalesce(c.currency,'USD'))
  from public.course_policies p join public.classes c on c.id=p.class_id where p.id=p_id
$$;
create or replace function private.session_policy(p_course uuid, p_child uuid, p_date date, p_start time) returns uuid language sql stable security definer set search_path='' as $$
  select coalesce((select policy_id from public.session_places where class_id=p_course and child_id=p_child and base_date=p_date and base_start=p_start and kind='added' and ended_at is null),
    (select policy_id from public.class_slot_assignments where class_id=p_course and child_id=p_child and day_of_week=extract(isodow from p_date)::int and slot_start_time=p_start),
    (select policy_id from public.child_instructor_relationships where class_id=p_course and child_id=p_child),private.current_policy(p_course))
$$;

create or replace function public.get_course_policy(p_class_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to continue'; end if;
  if not exists(select from public.classes c where c.id=p_class_id and (c.instructor_id=auth.uid() or c.is_public
    or exists(select from public.child_instructor_relationships e where e.class_id=c.id and public.auth_user_is_parent_of_child(e.child_id))
    or exists(select from public.course_waitlist_entries w where w.class_id=c.id and w.parent_id=auth.uid() and w.status='offered'))) then raise exception 'Course not found'; end if;
  return private.policy_json(private.current_policy(p_class_id));
end $$;
create or replace function public.set_course_policy(p_class_id uuid, p_cutoff_hours integer, p_on_time text, p_on_time_amount numeric, p_late text, p_late_amount numeric, p_no_show text, p_no_show_amount numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.course_policies;
begin
  perform 1 from public.classes where id=p_class_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Course not found'; end if;
  if p_cutoff_hours is null or p_cutoff_hours not between 0 and 8760 then raise exception 'Enter a deadline from 0 to 8760 hours'; end if;
  if (p_on_time in ('credit','refund') and coalesce(p_on_time_amount,0)<=0) or (p_late in ('credit','fee','refund') and coalesce(p_late_amount,0)<=0)
    or (p_no_show in ('credit','fee','refund') and coalesce(p_no_show_amount,0)<=0) then raise exception 'Enter an amount for each credit, fee or refund'; end if;
  select * into p from public.course_policies where id=private.current_policy(p_class_id);
  if (p.cutoff_hours,p.on_time,p.on_time_amount,p.late,p.late_amount,p.no_show,p.no_show_amount) is distinct from
    (p_cutoff_hours,p_on_time,case when p_on_time in ('credit','refund') then p_on_time_amount end,p_late,case when p_late in ('credit','fee','refund') then p_late_amount end,
      p_no_show,case when p_no_show in ('credit','fee','refund') then p_no_show_amount end) then
    insert into public.course_policies(class_id,version,cutoff_hours,on_time,on_time_amount,late,late_amount,no_show,no_show_amount,created_by)
    values(p_class_id,p.version+1,p_cutoff_hours,p_on_time,case when p_on_time in ('credit','refund') then p_on_time_amount end,p_late,case when p_late in ('credit','fee','refund') then p_late_amount end,
      p_no_show,case when p_no_show in ('credit','fee','refund') then p_no_show_amount end,auth.uid());
    update public.classes set cancellation_cutoff_hours=p_cutoff_hours where id=p_class_id and cancellation_cutoff_hours<>p_cutoff_hours;
  end if;
  return private.policy_json(private.current_policy(p_class_id));
end $$;

create or replace function private.family_change_deadline(p_course uuid, p_child uuid, p_date date, p_start time, p_starts timestamptz) returns timestamptz language sql stable security definer set search_path='' as $$
  select p_starts-make_interval(hours=>cutoff_hours) from public.course_policies where id=private.session_policy(p_course,p_child,p_date,p_start)
$$;
select private.patch_function('private.describe_items(jsonb)',$x$'cutoff_hours',c.cancellation_cutoff_hours,$x$,$x$'policy',private.policy_json(private.current_policy(c.id)),$x$);
select private.patch_function('public.submit_schedule_change(uuid,text,jsonb,text,boolean)',
  $x$  problems:=private.request_problems(items,family);$x$,
  $x$  if exists(select from jsonb_array_elements(items) p where p->>'policy' is not null and (p->>'policy')::uuid<>private.current_policy((p->>'class')::uuid)) then
    raise exception 'The cancellation policy changed. Review it again before sending.'; end if;
  problems:=private.request_problems(items,family);$x$);
select private.patch_function('public.get_family_sessions(date,date)',
  $x$'change_by',private.family_change_deadline(c.id,ch.id,s.base_date,s.base_start,s.starts_at),$x$,
  $x$'change_by',private.family_change_deadline(c.id,ch.id,s.base_date,s.base_start,s.starts_at),'policy',private.policy_json(private.session_policy(c.id,ch.id,s.base_date,s.base_start)),$x$);
select private.patch_function('public.parent_cancel_course_booking(uuid,uuid)',$x$if c.cancellation_cutoff_hours>0 then$x$,
  $x$c.cancellation_cutoff_hours:=coalesce((select cutoff_hours from public.course_policies where id=e.policy_id),c.cancellation_cutoff_hours);
  if c.cancellation_cutoff_hours>0 then$x$);
select private.patch_function('private.apply_changes(jsonb,uuid,boolean,uuid)',
  $x$        perform private.assign_weekly(course,child,(i->>'day')::int,(i->>'start')::time);$x$,
  $x$        perform private.assign_weekly(course,child,(i->>'day')::int,(i->>'start')::time);
        if p_family and p_request is not null then update public.class_slot_assignments set policy_id=(select q.policy_id from public.session_request_items q where q.request_id=p_request and q.child_id=child and q.class_id=course and q.weekday=(i->>'day')::int limit 1)
          where class_id=course and child_id=child and day_of_week=(i->>'day')::int; end if;$x$);
-- The code or invite screen shows the policy before the family confirms.
select private.patch_function('course_guard.get_class_by_code(text)',$x$'waitlist_enabled',c.waitlist_enabled)$x$,$x$'waitlist_enabled',c.waitlist_enabled,'policy',private.policy_json(private.current_policy(c.id)))$x$);
-- Leaving the whole course has no per-Session policy. If the family paid online, the instructor decides what to return.
select private.patch_function('public.parent_cancel_course_booking(uuid,uuid)',$x$  delete from public.class_slot_assignments where class_id=p_class_id and child_id=p_child_id;$x$,
  $x$  perform private.review_paid_leave(p_class_id,p_child_id);
  delete from public.class_slot_assignments where class_id=p_class_id and child_id=p_child_id;$x$);
-- Dated places end with the enrollment, so they cannot come back with a later one. Past Sessions stay in history.
create or replace function private.end_dated_places() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.class_id is not null and new.status='inactive' and old.status<>'inactive' then
    update public.session_places p set ended_at=now() from public.classes c
      where c.id=p.class_id and p.class_id=new.class_id and p.child_id=new.child_id and p.ended_at is null
        and (select s.starts_at from private.find_session(p.class_id,p.base_date,p.base_start) s)>now();
  end if;
  return null;
end $$;
drop trigger if exists end_dated_places on public.child_instructor_relationships;
create trigger end_dated_places after update of status on public.child_instructor_relationships for each row execute function private.end_dated_places();

-- ---------------------------------------------------------------- billing
-- Puts an accepted outcome into the existing records, or leaves it for the instructor when that is not safe.
create or replace function private.bill_outcome(p_outcome uuid) returns void language plpgsql security definer set search_path='' as $$
declare o public.session_outcomes; c public.classes; e uuid; plan uuid; due uuid; pay uuid; next_position integer; plan_revision integer; final_state text;
begin
  select * into strict o from public.session_outcomes where id=p_outcome;
  if o.outcome='none' then return; end if;
  -- Cancelled or missed again: a refund sent or on its way, credit already used or fee already paid for this Session still stands.
  update public.billing_adjustments a set outcome_id=o.id,state=coalesce(a.before_review,a.state),before_review=null,note='This Session was cancelled or missed again, so the first record stands.',updated_at=now()
    where a.id=(select x.id from public.billing_adjustments x join public.session_outcomes p on p.id=x.outcome_id
      where (p.class_id,p.child_id,p.base_date,p.base_start,p.kind)=(o.class_id,o.child_id,o.base_date,o.base_start,o.kind) and coalesce(p.rebooked_at,p.corrected_at) is not null
        and ((x.state='needs_review' and x.before_review is not null) or x.state='sending') and x.kind=o.outcome and x.amount=o.amount and x.currency=o.currency
      order by x.created_at desc,x.id desc limit 1);
  if found then return; end if;
  select * into strict c from public.classes where id=o.class_id;
  select id into strict e from public.child_instructor_relationships where class_id=o.class_id and child_id=o.child_id;
  final_state:=case o.outcome when 'credit' then 'recorded' else 'needs_review' end;
  if o.outcome='fee' and o.currency in ('USD','EUR','GBP') then
    -- A fee is one more amount due on that Session. No payment is started.
    insert into public.billing_plans(enrollment_id,session_date,stages,currency) values(e,o.session_date,'[]',o.currency) on conflict(enrollment_id,session_date) do nothing;
    select id,revision into plan,plan_revision from public.billing_plans where enrollment_id=e and session_date=o.session_date;
    if (select coalesce(currency,o.currency) from public.billing_plans where id=plan)=o.currency then
      select coalesce(max(position),0)+1 into next_position from public.payment_obligations where plan_id=plan and revision=plan_revision;
      insert into public.payment_obligations(plan_id,position,name,amount,currency,due_date,revision)
      values(plan,next_position,case o.kind when 'no_show' then 'No-show fee' else 'Late cancellation fee' end,o.amount,o.currency,(now() at time zone c.timezone)::date,plan_revision) returning id into due;
      final_state:='recorded';
    end if;
  elsif o.outcome='refund' then
    select p.id into pay from public.payments p where p.course_id=o.class_id and p.swimmer_id=o.child_id and p.status='completed' and p.paypal_capture_id is not null
      and p.currency=o.currency and p.gross_amount-p.refunded_amount-coalesce((select sum(a.amount) from public.billing_adjustments a where a.payment_id=p.id and a.state in ('ready','sending')),0)>=o.amount
      order by p.paid_at desc limit 1 for update;
    if pay is not null then final_state:='ready'; end if;
  end if;
  insert into public.billing_adjustments(outcome_id,instructor_id,enrollment_id,kind,amount,currency,state,payment_id,obligation_id)
  values(o.id,c.instructor_id,e,o.outcome,o.amount,o.currency,final_state,pay,due);
  insert into public.billing_history(enrollment_id,instructor_id,actor_id,action,after_value) values(e,c.instructor_id,o.actor_id,'session_outcome',
    jsonb_build_object('kind',o.kind,'outcome',o.outcome,'amount',o.amount,'currency',o.currency,'session_date',o.session_date));
  if final_state in ('needs_review','ready') then
    perform private.inbox_notice(c.instructor_id,'instructor','billing_review',o.id::text,o.class_id,o.child_id,jsonb_build_object('outcome',o.id)); end if;
end $$;
create or replace function private.review_paid_leave(p_course uuid, p_child uuid) returns void language plpgsql security definer set search_path='' as $$
declare s record; saved uuid; zone text; money text; first date; last date;
begin
  select timezone,coalesce(currency,'USD') into zone,money from public.classes where id=p_course;
  if not exists(select from public.payments where course_id=p_course and swimmer_id=p_child and status='completed' and gross_amount>refunded_amount) then return; end if;
  -- The first Session they give up, however far away the course starts.
  first:=(now() at time zone zone)::date;
  select null::date as base_date,null::time as base_start,null::date as session_date,null::timestamptz as starts_at into s;
  select greatest(first,min(effective_from)),max(effective_until) into first,last from public.class_schedule_rules where class_id=p_course;
  while first<=least(coalesce(last,first+62),(now() at time zone zone)::date+730) loop
    select a.* into s from private.student_sessions(p_course,first,first+62,p_child) a where not a.cancelled and a.starts_at>now() order by a.starts_at limit 1;
    exit when found; first:=first+63;
  end loop;
  if s.base_date is null then
    -- No Session left or no weekly time yet. The review still names the paid booking's time.
    select x.day as base_date,x.slot_start_time as base_start,x.day as session_date,(x.day+x.slot_start_time) at time zone zone as starts_at into s
      from (select greatest((now() at time zone zone)::date,coalesce((select min(effective_from) from public.class_schedule_rules where class_id=p_course),(now() at time zone zone)::date)) as day,b.slot_start_time
        from public.payments p join public.booking_requests b on b.id=p.booking_request_id where p.course_id=p_course and p.swimmer_id=p_child and p.status='completed' order by p.paid_at desc limit 1) x;
    if s.base_date is null or exists(select from public.session_outcomes where class_id=p_course and child_id=p_child and base_date=s.base_date and base_start=s.base_start and corrected_at is null and rebooked_at is null) then return; end if;
  end if;
  insert into public.session_outcomes(class_id,child_id,base_date,base_start,session_date,starts_at,kind,timing,reason,actor_id,actor_role,policy_id,outcome,currency)
    values(p_course,p_child,s.base_date,s.base_start,s.session_date,s.starts_at,'cancelled','on_time','Left the course',auth.uid(),'parent',private.session_policy(p_course,p_child,s.base_date,s.base_start),'review',money) returning id into saved;
  -- One open question per payment, also when the student left, came back and left again.
  update public.billing_adjustments a set outcome_id=saved,updated_at=now() where a.id=(select x.id from public.billing_adjustments x join public.session_outcomes o on o.id=x.outcome_id
    where o.class_id=p_course and o.child_id=p_child and o.id<>saved and o.reason='Left the course' and x.kind='review' and x.state='needs_review' order by x.created_at desc limit 1);
  if found then return; end if;
  perform private.bill_outcome(saved);
end $$;
create or replace function private.unbill_outcome(p_outcome uuid) returns void language plpgsql security definer set search_path='' as $$
declare a public.billing_adjustments; why text;
begin
  select * into a from public.billing_adjustments where outcome_id=p_outcome for update;
  if not found then return; end if;
  why:=case when exists(select from public.session_outcomes where id=p_outcome and corrected_at is not null) then 'This no-show was corrected' else 'The student took this Session again' end;
  if a.kind='refund' and a.state='refunded' then why:=why||' after the refund was sent. Decide whether to collect it back.';
  elsif a.kind='credit' and a.state='settled' then why:=why||' after the credit was used. Decide whether to add it back to a bill.';
  elsif a.obligation_id is not null and (exists(select from public.payment_receipts where obligation_id=a.obligation_id)
    -- Only money received counts. A payment still awaited, or one that failed, leaves with the fee.
    or (select status from public.payment_records where obligation_id=a.obligation_id order by created_at desc,id desc limit 1)='recorded'
    or exists(select from public.payment_provider_events where obligation_id=a.obligation_id and status='confirmed' and verified_at is not null)) then why:=why||' after a payment was recorded. Decide how to return it.';
  else
    if a.obligation_id is not null then update public.payment_obligations set superseded=true where id=a.obligation_id; end if;
    -- A refund on its way keeps its state until the provider answers. A closed item keeps how it was handled.
    update public.billing_adjustments set state=case when state in ('sending','settled') then state else 'voided' end,note=case when state='sending' then why||' while the refund was being sent.' else note end,updated_at=now() where id=a.id;
    return;
  end if;
  update public.billing_adjustments set before_review=state,state='needs_review',note=why,updated_at=now() where id=a.id;
end $$;
-- A refund that arrives for a corrected or retaken Session needs a decision, whoever reported it.
create or replace function private.review_late_refund() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.state='sending' and old.state<>'sending' then new.asked_at:=now(); end if;
  if new.state='refunded' and old.state in ('sending','failed') and exists(select from public.session_outcomes where id=new.outcome_id and coalesce(corrected_at,rebooked_at) is not null) then
    new.before_review:='refunded'; new.state:='needs_review'; new.note:='This Session changed while the refund was being sent. Decide whether to collect it back.'; end if;
  return new;
end $$;
drop trigger if exists review_late_refund on public.billing_adjustments;
create trigger review_late_refund before update on public.billing_adjustments for each row execute function private.review_late_refund();

-- ---------------------------------------------------------------- cancelling and no-shows
create or replace function private.outcome_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',o.id,'class_id',o.class_id,'course',c.name,'child_id',o.child_id,'student',concat_ws(' ',ch.first_name,ch.last_name),'base_date',o.base_date,'base_start',to_char(o.base_start,'HH24:MI'),
    'date',o.session_date,'starts_at',o.starts_at,'timezone',c.timezone,'kind',o.kind,'timing',o.timing,'reason',o.reason,'by',o.actor_role,'created_at',o.created_at,'outcome',o.outcome,'amount',o.amount,'currency',o.currency,
    'corrected_at',o.corrected_at,'rebooked_at',o.rebooked_at,'correction_note',o.correction_note,'policy',private.policy_json(o.policy_id),
    'billing',(select jsonb_build_object('id',a.id,'kind',a.kind,'state',a.state,'amount',a.amount,'currency',a.currency,'note',a.note,'before_review',a.before_review,'payment_id',a.payment_id,'enrollment_id',a.enrollment_id) from public.billing_adjustments a where a.outcome_id=o.id))
  from public.session_outcomes o join public.classes c on c.id=o.class_id join public.children ch on ch.id=o.child_id where o.id=p_id
$$;

-- Cancel one student's Session. Repeating it returns the same record. Preview shows what would happen.
create or replace function public.cancel_session_booking(p_class_id uuid, p_child_id uuid, p_date date, p_start time, p_reason text default null, p_preview boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.classes; s record; p public.course_policies; existing uuid; family boolean; when_ text; result text; cost numeric; r record;
begin
  select * into c from public.classes where id=p_class_id for update;
  family:=c.instructor_id is distinct from auth.uid();
  if c.id is null or (family and not public.auth_user_is_parent_of_child(p_child_id)) then raise exception 'Session not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_child_id::text,24));
  select id into existing from public.session_outcomes where class_id=c.id and child_id=p_child_id and base_date=p_date and base_start=p_start and kind='cancelled' and corrected_at is null and rebooked_at is null;
  if existing is not null then return private.outcome_json(existing)||jsonb_build_object('status','cancelled'); end if;
  select a.* into s from private.find_session(c.id,p_date,p_start) f cross join lateral private.student_sessions(c.id,f.session_date,f.session_date,p_child_id) a where a.base_date=p_date and a.base_start=p_start;
  if not found then raise exception 'This Session changed. Refresh and try again.'; end if;
  if s.cancelled then raise exception 'The instructor already cancelled this Session.'; end if;
  if s.starts_at<=now() then raise exception 'This Session already started. Contact the instructor.'; end if;
  select * into p from public.course_policies where id=private.session_policy(c.id,p_child_id,p_date,p_start);
  when_:=case when now()<=s.starts_at-make_interval(hours=>p.cutoff_hours) then 'on_time' else 'late' end;
  -- An instructor who cancels does not charge the family for it.
  result:=case when not family then case when p.on_time in ('credit','refund') then p.on_time else 'none' end when when_='on_time' then p.on_time else p.late end;
  cost:=case when not family or when_='on_time' then p.on_time_amount else p.late_amount end;
  if result in ('none','review') then cost:=null; end if;
  if p_preview then return jsonb_build_object('status','preview','timing',case when family then when_ end,'outcome',result,'amount',cost,'currency',coalesce(c.currency,'USD'),
    'deadline',s.starts_at-make_interval(hours=>p.cutoff_hours),'policy',private.policy_json(p.id),'session',private.session_card(c.id,p_date,p_start)); end if;
  -- A pending reschedule of this Session no longer has an original to move.
  for r in select distinct q.id,q.requested_by from public.session_requests q join public.session_request_items i on i.request_id=q.id where q.status='pending' and i.child_id=p_child_id and i.from_class_id=c.id
    and i.from_date=p_date and i.from_start=p_start loop
    update public.session_requests set status='withdrawn',decided_at=now(),decided_by=auth.uid(),instructor_note=case when not family then 'The original Session was cancelled.' end where id=r.id and status='pending';
  end loop;
  insert into public.session_outcomes(class_id,child_id,base_date,base_start,session_date,starts_at,kind,timing,reason,actor_id,actor_role,policy_id,outcome,amount,currency)
  values(c.id,p_child_id,p_date,p_start,s.session_date,s.starts_at,'cancelled',case when family then when_ end,nullif(btrim(p_reason),''),auth.uid(),case when family then 'parent' else 'instructor' end,p.id,result,cost,coalesce(c.currency,'USD')) returning id into existing;
  perform private.release_place(p_child_id,c.id,p_date,p_start,auth.uid(),null);
  perform private.bill_outcome(existing);
  perform private.close_guest(p_child_id,c.id);
  perform public.course_waitlist_offer_next(c.id);
  insert into public.session_history(class_id,base_date,base_start,child_id,actor_id,action,after_value) values(c.id,p_date,p_start,p_child_id,auth.uid(),'student_cancelled',jsonb_build_object('timing',when_,'outcome',result));
  perform private.schedule_notice(p_child_id,c.id,'booking_session_cancelled',existing::text,jsonb_build_object('date',s.session_date,'start',to_char(s.start_time,'HH24:MI')),case when family then auth.uid() end);
  if family then
    perform private.inbox_notice(c.instructor_id,'instructor','booking_session_cancelled',existing::text,c.id,p_child_id,jsonb_build_object('date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'timing',when_)); end if;
  return private.outcome_json(existing)||jsonb_build_object('status','cancelled');
end $$;

-- An explicit instructor decision after the Session ends. Unmarked attendance never becomes a no-show by itself.
create or replace function public.mark_no_show(p_class_id uuid, p_child_id uuid, p_date date, p_start time, p_reason text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c public.classes; s record; p public.course_policies; existing uuid; previous text; result text;
begin
  select * into c from public.classes where id=p_class_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Session not found'; end if;
  select id into existing from public.session_outcomes where class_id=c.id and child_id=p_child_id and base_date=p_date and base_start=p_start and corrected_at is null and rebooked_at is null;
  if existing is not null then
    if (select kind from public.session_outcomes where id=existing)='cancelled' then raise exception 'This student cancelled before the Session.'; end if;
    return private.outcome_json(existing); end if;
  select a.* into s from private.find_session(c.id,p_date,p_start) f cross join lateral private.student_sessions(c.id,f.session_date,f.session_date,p_child_id) a where a.base_date=p_date and a.base_start=p_start;
  if not found or s.cancelled then raise exception 'This student is not booked in this Session.'; end if;
  if s.ends_at>now() then raise exception 'Mark a no-show after the Session ends.'; end if;
  select mark into previous from public.attendance_logs where class_id=c.id and child_id=p_child_id and session_date=s.session_date;
  if previous='present' then raise exception 'This student is marked present. Change attendance first.'; end if;
  select * into p from public.course_policies where id=private.session_policy(c.id,p_child_id,p_date,p_start); result:=p.no_show;
  insert into public.session_outcomes(class_id,child_id,base_date,base_start,session_date,starts_at,kind,reason,actor_id,actor_role,policy_id,outcome,amount,currency,previous_mark)
  values(c.id,p_child_id,p_date,p_start,s.session_date,s.starts_at,'no_show',nullif(btrim(p_reason),''),auth.uid(),'instructor',p.id,result,p.no_show_amount,coalesce(c.currency,'USD'),previous) returning id into existing;
  insert into public.attendance_logs(class_id,child_id,session_date,mark,marked_by) values(c.id,p_child_id,s.session_date,'absent',auth.uid()) on conflict(class_id,child_id,session_date) do nothing;
  perform private.bill_outcome(existing);
  perform private.schedule_notice(p_child_id,c.id,'no_show',existing::text,jsonb_build_object('date',s.session_date,'start',to_char(s.start_time,'HH24:MI')));
  return private.outcome_json(existing);
end $$;
create or replace function public.correct_no_show(p_outcome_id uuid, p_note text, p_mark text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.session_outcomes;
begin
  if p_mark is not null and p_mark not in ('present','absent') then raise exception 'Choose present or absent'; end if;
  perform 1 from public.classes c join public.session_outcomes x on x.class_id=c.id where x.id=p_outcome_id and c.instructor_id=auth.uid() for update of c;
  if not found then raise exception 'Record not found'; end if;
  select * into o from public.session_outcomes where id=p_outcome_id for update;
  if o.kind<>'no_show' then raise exception 'Only a no-show can be corrected here.'; end if;
  if o.corrected_at is null then
    update public.session_outcomes set corrected_at=now(),corrected_by=auth.uid(),correction_note=nullif(btrim(p_note),'') where id=o.id;
    if coalesce(p_mark,o.previous_mark) is null then delete from public.attendance_logs where class_id=o.class_id and child_id=o.child_id and session_date=o.session_date and mark='absent';
    else insert into public.attendance_logs(class_id,child_id,session_date,mark,marked_by) values(o.class_id,o.child_id,o.session_date,coalesce(p_mark,o.previous_mark),auth.uid())
      on conflict(class_id,child_id,session_date) do update set mark=excluded.mark,marked_by=excluded.marked_by,updated_at=now(); end if;
    perform private.unbill_outcome(o.id);
    perform private.schedule_notice(o.child_id,o.class_id,'no_show_corrected',o.id::text,jsonb_build_object('date',o.session_date));
  end if;
  return private.outcome_json(o.id);
end $$;

-- Cancellations, no-shows and their billing for a date range. Families see their own students.
create or replace function public.get_session_outcomes(p_from date default null, p_to date default null, p_child_id uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(private.outcome_json(o.id) order by o.starts_at desc),'[]') from public.session_outcomes o join public.classes c on c.id=o.class_id
  where (c.instructor_id=auth.uid() or public.auth_user_is_parent_of_child(o.child_id)) and (p_from is null or o.session_date>=p_from) and (p_to is null or o.session_date<=p_to)
    and (p_child_id is null or o.child_id=p_child_id)
$$;
create or replace function public.get_billing_reviews() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(private.outcome_json(a.outcome_id) order by a.created_at),'[]') from public.billing_adjustments a where a.instructor_id=auth.uid() and a.state in ('needs_review','ready','sending','failed')
$$;
-- The instructor closes a review item they handled themselves, or decides against a waiting refund.
create or replace function public.settle_billing_review(p_id uuid, p_note text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.billing_adjustments;
begin
  select * into a from public.billing_adjustments where id=p_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Review item not found'; end if;
  if a.state='sending' then raise exception 'The refund was sent to the provider. Check its result first.'; end if;
  -- A recorded credit is closed here once the instructor has taken it off a bill.
  if a.state in ('needs_review','ready','failed') or (a.kind='credit' and a.state='recorded') then
    if nullif(btrim(p_note),'') is null then raise exception 'Add a short note about how this was handled'; end if;
    update public.billing_adjustments set state='settled',note=btrim(p_note),updated_at=now() where id=a.id;
    insert into public.billing_history(enrollment_id,instructor_id,actor_id,action,after_value) values(a.enrollment_id,a.instructor_id,auth.uid(),'review_settled',jsonb_build_object('kind',a.kind,'amount',a.amount,'currency',a.currency));
  end if;
  return private.outcome_json(a.outcome_id);
end $$;

-- ---------------------------------------------------------------- refund handoff (payment-refund function only)
-- Claims one refund for sending. A second click gets the same row and the same provider key.
create or replace function public.claim_session_refund(p_user uuid, p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.billing_adjustments; pay public.payments; closed boolean;
begin
  select * into a from public.billing_adjustments where id=p_id and instructor_id=p_user and kind='refund' for update;
  if not found then raise exception 'Refund not found'; end if;
  if a.state not in ('ready','sending','failed','refunded') or a.payment_id is null then raise exception 'This refund needs your review in the provider account.'; end if;
  select * into strict pay from public.payments where id=a.payment_id and instructor_id=p_user;
  -- The no-show was corrected or the Session taken again. Nothing new is sent; a request already out is only looked up.
  closed:=exists(select from public.session_outcomes where id=a.outcome_id and coalesce(corrected_at,rebooked_at) is not null);
  if closed and a.state in ('ready','failed') then
    update public.billing_adjustments set state='voided',updated_at=now() where id=a.id;
    return jsonb_build_object('state','voided'); end if;
  if a.state in ('ready','failed') then
    if pay.status<>'completed' or pay.gross_amount-pay.refunded_amount<a.amount then
      update public.billing_adjustments set state='needs_review',note='The payment no longer covers this refund.',updated_at=now() where id=a.id;
      return jsonb_build_object('state','needs_review'); end if;
    update public.billing_adjustments set state='sending',updated_at=now() where id=a.id;
  end if;
  return jsonb_build_object('state',case when a.state='refunded' then 'refunded' else 'sending' end,'closed',closed,'stale',coalesce(a.asked_at<now()-interval '10 minutes',false),'id',a.id,'amount',a.amount,'currency',a.currency,'payment',to_jsonb(pay));
end $$;
-- Records only what the provider reported.
create or replace function public.finish_session_refund(p_id uuid, p_state text, p_refund_id text default null, p_note text default null) returns void language plpgsql security definer set search_path='' as $$
begin
  if p_state not in ('sending','refunded','failed','needs_review','voided') or (p_state='refunded' and p_refund_id is null) then raise exception 'Invalid refund result'; end if;
  update public.billing_adjustments set state=p_state,provider_refund_id=coalesce(p_refund_id,provider_refund_id),note=coalesce(p_note,note),updated_at=now() where id=p_id and state in ('sending','failed');
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname in ('current_policy','version_course_deadline','pin_policy','note_rebooking','close_retaken','review_late_refund','end_dated_places','review_paid_leave','policy_json','session_policy','family_change_deadline',
      'bill_outcome','unbill_outcome','outcome_json','get_course_policy','set_course_policy','cancel_session_booking','mark_no_show','correct_no_show','get_session_outcomes','get_billing_reviews','settle_billing_review','claim_session_refund','finish_session_refund') and n.nspname in ('public','private') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.proname in ('claim_session_refund','finish_session_refund') then execute format('grant execute on function %s to service_role',f.sig);
    elsif f.nspname='public' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
commit;
