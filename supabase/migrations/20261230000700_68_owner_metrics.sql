-- Requires 64. Read-only business figures for one instructor. Adds no tables and changes no records. Safe to replay.
-- Two payment systems stay apart, and currencies are never added together:
--   Session plans (payment_obligations): confirmed means the latest matching provider event says so, as on Payment reports.
--   Booking payments (payments, USD): collected means completed or refunded, as on Payments.
-- Money and enrollment follow the course's own saved location. Upcoming Sessions follow the place each one happens.
-- Dates use the course time zone.
begin;

create or replace function private.owner_courses(p_location text, p_class uuid) returns setof public.classes
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.profiles where id=auth.uid() and role='instructor') then raise exception 'Sign in with your instructor account'; end if;
  if p_class is not null and not exists(select from public.classes where id=p_class and instructor_id=auth.uid()) then raise exception 'Course not found'; end if;
  if p_location is not null and p_location<>'none' and not exists(select from public.instructor_locations where id::text=p_location and instructor_id=auth.uid()) then raise exception 'Location not found'; end if;
  return query select c.* from public.classes c where c.instructor_id=auth.uid() and (p_class is null or c.id=p_class)
    and (p_location is null or coalesce(c.facility_id::text,'none')=p_location);
end $$;

-- Every row behind the money figures. line: session_due, booking_due, credit, session_paid, booking_paid, session_recorded.
create or replace function private.owner_money(p_from date, p_through date, p_location text, p_class uuid)
returns table(line text, id uuid, enrollment_id uuid, plan_id uuid, class_id uuid, child_id uuid, student text, currency text,
  amount numeric, refunded numeric, fee numeric, day date, session_date date, label text, recorded boolean)
language sql stable security definer set search_path='' as $$
  with c as (select * from private.owner_courses(p_location,p_class)), due as (
    select o.*,e.id as eid,e.class_id,e.child_id,c.timezone,b.session_date,
      (select v from public.payment_provider_events v where v.obligation_id=o.id and v.amount=o.amount and v.currency=o.currency and v.verified_at is not null
        order by v.created_at desc,v.id desc limit 1) as event,
      (select r from public.payment_records r where r.obligation_id=o.id order by r.created_at desc,r.id desc limit 1) as record
    from public.payment_obligations o join public.billing_plans b on b.id=o.plan_id
    join public.child_instructor_relationships e on e.id=b.enrollment_id join c on c.id=e.class_id where not o.superseded
  ), rows as (
    select 'session_due' as line,d.id,d.eid,d.plan_id,d.class_id,d.child_id,d.currency,d.amount,0::numeric as refunded,null::numeric as fee,d.due_date as day,d.session_date,d.name as label,
      coalesce((d.record).status='recorded',false) as recorded from due d where (d.event).status is distinct from 'confirmed' and d.amount>0
    union all
    select 'session_paid',d.id,d.eid,d.plan_id,d.class_id,d.child_id,d.currency,d.amount,case when (d.event).status='refunded' then d.amount else 0 end,null,
      ((d.event).verified_at at time zone d.timezone)::date,d.session_date,d.name,false from due d where (d.event).status in ('confirmed','refunded') and d.amount>0
    union all
    select 'session_recorded',d.id,d.eid,d.plan_id,d.class_id,d.child_id,d.currency,d.amount,0,null,((d.record).created_at at time zone d.timezone)::date,d.session_date,d.name,true
      from due d where (d.record).status='recorded' and (d.event).status is distinct from 'confirmed' and d.amount>0
    union all
    select 'booking_due',b.id,null,null,b.course_id,b.swimmer_id,'USD',(b.details->>'price')::numeric,0,null,(coalesce(b.approved_at,b.updated_at) at time zone c.timezone)::date,null,null,false
      from public.booking_requests b join c on c.id=b.course_id
      where b.status in ('approved','enrolled') and b.payment_status not in ('paid','refunded') and (b.details->>'price')::numeric>0
        -- The provider already has this money and is still confirming it.
        and not exists(select from public.payments p where p.booking_request_id=b.id and p.status='pending' and p.paypal_capture_id is not null)
    union all
    select 'booking_paid',p.id,null,null,p.course_id,p.swimmer_id,p.currency,p.gross_amount,p.refunded_amount,p.paypal_fee,(p.paid_at at time zone c.timezone)::date,null,p.receipt_number,false
      from public.payments p join c on c.id=p.course_id where p.instructor_id=auth.uid() and p.status in ('completed','refunded') and p.receipt_number is not null
    union all
    select 'credit',a.id,a.enrollment_id,null,o.class_id,o.child_id,a.currency,a.amount,0,null,(a.created_at at time zone c.timezone)::date,o.session_date,null,false
      from public.billing_adjustments a join public.session_outcomes o on o.id=a.outcome_id join c on c.id=o.class_id where a.kind='credit' and a.state='recorded'
  )
  select r.line,r.id,r.eid,r.plan_id,r.class_id,r.child_id,concat_ws(' ',ch.first_name,ch.last_name),r.currency,r.amount,r.refunded,r.fee,r.day,r.session_date,r.label,r.recorded
  from rows r join public.children ch on ch.id=r.child_id
  -- What is owed includes anything overdue from before the period.
  where r.day<=p_through and (r.day>=p_from or r.line in ('session_due','booking_due','credit'))
$$;

-- Sessions that have not started, from the same schedule the calendar uses. At most 62 days ahead.
create or replace function private.owner_sessions(p_from date, p_through date, p_location text, p_class uuid) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare first_day date:=greatest(p_from,(now() at time zone 'UTC')::date-1);
begin
  perform private.owner_courses(p_location,p_class);
  if p_through<first_day then return; end if;
  return query select v from jsonb_array_elements(public.get_instructor_sessions(first_day,least(p_through,first_day+62),p_class)) v
    where not (v->>'cancelled')::boolean and (v->>'starts_at')::timestamptz>now() and (p_location is null or coalesce(v->>'facility_id','none')=p_location);
end $$;

create or replace function private.check_period(p_from date, p_through date) returns void language plpgsql immutable set search_path='' as $$
begin
  if p_from is null or p_through is null or p_through<p_from then raise exception 'Enter an end date on or after the start date.'; end if;
end $$;

create or replace function public.get_owner_metrics(p_from date, p_through date, p_location text default null, p_class_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare last_day date:=greatest(p_from,(now() at time zone 'UTC')::date-1)+62;
begin
  perform private.check_period(p_from,p_through);
  return (with c as (select * from private.owner_courses(p_location,p_class_id)), m as materialized (select * from private.owner_money(p_from,p_through,p_location,p_class_id)),
    s as materialized (select * from private.owner_sessions(p_from,p_through,p_location,p_class_id) v)
  select jsonb_build_object(
    'enrollment',(select jsonb_build_object('students',count(distinct e.child_id) filter(where not e.dated_only),'places',count(*) filter(where not e.dated_only),
        'one_time',count(distinct e.child_id) filter(where e.dated_only))
      from public.child_instructor_relationships e join c on c.id=e.class_id where e.status in ('active','pending') and c.status not in ('cancelled','completed')),
    'outstanding',coalesce((select jsonb_agg(x order by x->>'line' desc,x->>'currency') from (select jsonb_build_object('line',m.line,'currency',m.currency,'count',count(*),'amount',sum(m.amount),
        'recorded',coalesce(sum(m.amount) filter(where m.recorded),0),'overdue',coalesce(sum(m.amount) filter(where m.line='session_due' and m.day<(now() at time zone k.timezone)::date),0)) x
      from m join public.classes k on k.id=m.class_id where m.line in ('session_due','booking_due','credit') group by m.line,m.currency) t),'[]'),
    'revenue',coalesce((select jsonb_agg(x order by x->>'line',x->>'currency') from (select jsonb_build_object('line',line,'currency',currency,'count',count(*),'collected',sum(amount),
        'refunded',sum(refunded),'net',sum(amount-refunded),'fees',case when count(*)=count(fee) then sum(fee) end) x
      from m where line in ('session_paid','booking_paid','session_recorded') group by line,currency) t),'[]'),
    'workload',(select jsonb_build_object('sessions',count(*),'with_students',count(*) filter(where jsonb_array_length(v->'students')>0),'booked',coalesce(sum(jsonb_array_length(v->'students')),0),
        'open',coalesce(sum((v->>'open')::int),0),'held',coalesce(sum((v->>'held')::int),0),'unlimited',count(*) filter(where v->'capacity'='null'::jsonb),
        'through',case when p_through>last_day then last_day end) from s),
    'courses',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name),'[]') from public.classes where instructor_id=auth.uid()),
    'locations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name),'[]') from public.instructor_locations where instructor_id=auth.uid()),
    'unplaced',exists(select from public.classes where instructor_id=auth.uid() and facility_id is null)));
end $$;

-- The records behind one figure, with the same filters. Returns at most 200 with the full count.
create or replace function public.get_owner_metric_rows(p_figure text, p_from date, p_through date, p_location text default null, p_class_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.check_period(p_from,p_through);
  if p_figure in ('outstanding','revenue') then
    return (with m as materialized (select m.*,c.name as course from private.owner_money(p_from,p_through,p_location,p_class_id) m join public.classes c on c.id=m.class_id
        where (p_figure='outstanding')=(m.line in ('session_due','booking_due','credit')))
      select jsonb_build_object('total',(select count(*) from m),'rows',coalesce(jsonb_agg(to_jsonb(t) order by case when p_figure='outstanding' then t.day end,t.day desc,t.id,t.line),'[]'))
      from (select * from m order by case when p_figure='outstanding' then day end,day desc,id,line limit 200) t);
  elsif p_figure='enrollment' then
    return (with e as materialized (select e.id,e.child_id,concat_ws(' ',ch.first_name,ch.last_name) as student,c.id as class_id,c.name as course,e.dated_only as one_time
        from private.owner_courses(p_location,p_class_id) c join public.child_instructor_relationships e on e.class_id=c.id join public.children ch on ch.id=e.child_id
        where e.status in ('active','pending') and c.status not in ('cancelled','completed'))
      select jsonb_build_object('total',(select count(*) from e),'rows',coalesce(jsonb_agg(to_jsonb(t) order by t.student,t.course),'[]')) from (select * from e order by student,course limit 200) t);
  elsif p_figure='workload' then
    return (with s as materialized (select v from private.owner_sessions(p_from,p_through,p_location,p_class_id) v)
      select jsonb_build_object('total',(select count(*) from s),'rows',coalesce(jsonb_agg(t.v order by t.v->>'starts_at',t.v->>'course'),'[]')) from (select v from s order by v->>'starts_at',v->>'course' limit 200) t);
  end if;
  raise exception 'Choose a figure';
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')
    and p.proname in ('owner_courses','owner_money','owner_sessions','check_period','get_owner_metrics','get_owner_metric_rows') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
commit;
