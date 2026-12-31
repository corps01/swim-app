-- Requires 64. One family's records for one instructor, built from the existing Session, request, billing and notice records.
-- Every function starts from auth.uid(): another instructor's courses, billing and messages are never included.
-- Former families keep this instructor's own history, without new contact or personal details.
-- Safe to replay. Works with or without 65.
begin;

-- Renaming a saved location renames it on the courses that use it.
create or replace function private.rename_course_location() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.classes set location=new.name where facility_id=new.id and location is distinct from new.name;
  return null;
end $$;
drop trigger if exists rename_course_location on public.instructor_locations;
create trigger rename_course_location after update of name on public.instructor_locations
  for each row when (old.name is distinct from new.name) execute function private.rename_course_location();

-- The Requests screen can link to the family.
select private.patch_function('public.get_instructor_booking_requests()',
  $x$'parent_phone',br.parent_phone,$x$, $x$'parent_phone',br.parent_phone,'parent_id',br.parent_user_id,$x$);

-- This family's students who have ever enrolled with, or asked to book with, the signed-in instructor.
create or replace function private.family_students(p_parent uuid) returns table(child_id uuid, linked boolean)
language sql stable security definer set search_path='' as $$
  select k.child_id,bool_or(k.linked) from (
    select e.child_id,e.status in ('active','pending') as linked from public.parent_child_relationships p
      join public.child_instructor_relationships e on e.child_id=p.child_id where p.parent_id=p_parent and e.instructor_id=auth.uid()
    union all select b.swimmer_id,false from public.booking_requests b
      where b.parent_user_id=p_parent and b.instructor_id=auth.uid() and b.swimmer_id is not null
    union all select i.child_id,false from public.session_requests r join public.session_request_items i on i.request_id=r.id
      where r.requested_by=p_parent and r.instructor_id=auth.uid()
  ) k where public.auth_user_is_instructor() group by k.child_id
$$;
create or replace function private.check_family(p_parent uuid) returns void language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from private.family_students(p_parent)) then raise exception 'Family not found'; end if;
end $$;

-- Which families the instructor's current students belong to.
create or replace function public.get_student_families(p_child_ids uuid[] default null) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('child_id',l.child_id,'parent_id',l.parent_id,'name',p.full_name) order by l.child_id,l.created_at,l.id),'[]')
  from public.parent_child_relationships l join public.profiles p on p.id=l.parent_id
  where (p_child_ids is null or l.child_id=any(p_child_ids)) and exists(select from public.child_instructor_relationships e
    where e.child_id=l.child_id and e.instructor_id=auth.uid() and e.status in ('active','pending'))
$$;

create or replace function public.get_family_record(p_parent_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare current_family boolean; asked public.booking_requests;
begin
  perform private.check_family(p_parent_id);
  select bool_or(linked) into current_family from private.family_students(p_parent_id);
  -- What the family wrote on its last request stays with that request.
  select * into asked from public.booking_requests where parent_user_id=p_parent_id and instructor_id=auth.uid() order by created_at desc,id limit 1;
  return jsonb_build_object('id',p_parent_id,'name',coalesce((select full_name from public.profiles where id=p_parent_id),asked.parent_name),'linked',current_family,
    'contacts',case when current_family then (
        select jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name,'phone',nullif(btrim(p.phone),''),'email',u.email,'given_on',null) order by p.id<>p_parent_id,p.full_name)
        from public.profiles p left join auth.users u on u.id=p.id where p.id=p_parent_id or p.id in (select l.parent_id
          from private.family_students(p_parent_id) k join public.parent_child_relationships l on l.child_id=k.child_id where k.linked))
      when asked.id is not null then jsonb_build_array(jsonb_build_object('id',p_parent_id,'name',asked.parent_name,'phone',nullif(btrim(asked.parent_phone),''),'email',asked.parent_email,'given_on',asked.created_at))
      else '[]' end,
    'students',(select jsonb_agg(jsonb_build_object('id',ch.id,'first_name',ch.first_name,'last_name',ch.last_name,'linked',k.linked,
        'date_of_birth',case when k.linked then ch.date_of_birth end,'avatar_path',case when k.linked then ch.avatar_path end,
        'courses',(select coalesce(jsonb_agg(jsonb_build_object('enrollment_id',e.id,'class_id',c.id,'name',c.name,'status',e.status,'one_time',e.dated_only,'enrolled_at',e.created_at,'timezone',c.timezone,
            'weekly',(select coalesce(jsonb_agg(jsonb_build_object('day',a.day_of_week,'start',to_char(a.slot_start_time,'HH24:MI')) order by a.day_of_week),'[]')
              from public.class_slot_assignments a where a.class_id=c.id and a.child_id=ch.id and e.status<>'inactive')) order by e.status='inactive',c.name),'[]')
          from public.child_instructor_relationships e join public.classes c on c.id=e.class_id where e.child_id=ch.id and e.instructor_id=auth.uid())) order by not k.linked,ch.first_name)
      from private.family_students(p_parent_id) k join public.children ch on ch.id=k.child_id),
    'since',(select min(d) from (
        select e.created_at::date d from private.family_students(p_parent_id) k join public.child_instructor_relationships e on e.child_id=k.child_id and e.instructor_id=auth.uid()
        union all select min(a.session_date) from private.family_students(p_parent_id) k join public.attendance_logs a on a.child_id=k.child_id join public.classes c on c.id=a.class_id and c.instructor_id=auth.uid()) x),
    'pending',(select count(*) from public.session_requests r where r.instructor_id=auth.uid() and r.requested_by=p_parent_id and r.status='pending')
      +(select count(*) from public.booking_requests b where b.instructor_id=auth.uid() and b.parent_user_id=p_parent_id and b.status='pending_review'
        and not exists(select from public.session_request_items i where i.booking_id=b.id)));
end $$;

-- Sessions, cancellations and attendance in one list, up to 62 days at a time.
create or replace function public.get_family_schedule(p_parent_id uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.check_family(p_parent_id);
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+62 then raise exception 'Choose a shorter date range'; end if;
  return (with kids as materialized (select k.child_id from private.family_students(p_parent_id) k),
    booked as materialized (
      select s.child_id,c.id as course,s.base_date,s.base_start,s.session_date,s.start_time,s.end_time,s.starts_at,s.added,s.moved,s.cancelled,s.note,s.facility_id,
        (select o.id from public.session_outcomes o where o.class_id=c.id and o.child_id=s.child_id and o.base_date=s.base_date and o.base_start=s.base_start
          and o.kind='no_show' order by o.created_at desc limit 1) as outcome
      from kids k join public.child_instructor_relationships e on e.child_id=k.child_id and e.instructor_id=auth.uid() and e.status in ('active','pending')
      join public.classes c on c.id=e.class_id cross join lateral private.student_sessions(c.id,p_from,p_to,k.child_id) s
      -- Weekly times are not projected to before the student joined.
      where s.ends_at>now() or s.starts_at>=e.created_at
    ), called_off as materialized (
      select o.child_id,c.id as course,o.base_date,o.base_start,o.session_date,(o.starts_at at time zone c.timezone)::time as start_time,f.end_time,o.starts_at,
        false,false,true,null::text,f.facility_id,o.id
      from kids k join public.session_outcomes o on o.child_id=k.child_id and o.kind='cancelled' and o.corrected_at is null and o.rebooked_at is null and o.session_date between p_from and p_to
      join public.classes c on c.id=o.class_id and c.instructor_id=auth.uid() left join lateral private.find_session(c.id,o.base_date,o.base_start) f on true
    ), marked as (
      -- Attendance outlives the enrollment and the weekly time it was taken at.
      select a.child_id,c.id,null::date,null::time,a.session_date,null::time,null::time,(a.session_date+time '12:00') at time zone c.timezone,false,false,false,null::text,null::uuid,
        (select o.id from public.session_outcomes o where o.class_id=c.id and o.child_id=a.child_id and o.session_date=a.session_date and o.kind='no_show' order by o.created_at desc limit 1)
      from kids k join public.attendance_logs a on a.child_id=k.child_id and a.session_date between p_from and p_to join public.classes c on c.id=a.class_id and c.instructor_id=auth.uid()
      where not exists(select from booked b where b.child_id=a.child_id and b.course=c.id and b.session_date=a.session_date)
    ), entries as (select * from booked union all select * from called_off union all select * from marked)
    select coalesce(jsonb_agg(jsonb_build_object('child_id',ch.id,'student',ch.first_name,'class_id',c.id,'course',c.name,'timezone',c.timezone,'base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),
      'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),'starts_at',s.starts_at,'one_time',s.added,'moved',s.moved,'cancelled',s.cancelled,'note',s.note,
      'place',coalesce(f.name,c.location),'attendance',(select a.mark from public.attendance_logs a where a.class_id=c.id and a.child_id=ch.id and a.session_date=s.session_date and not s.cancelled),
      'outcome',case when s.outcome is not null then private.outcome_json(s.outcome) end) order by s.starts_at,ch.first_name),'[]')
    from entries s join public.children ch on ch.id=s.child_id join public.classes c on c.id=s.course left join public.instructor_locations f on f.id=s.facility_id);
end $$;

-- The latest 100 schedule requests and 100 weekly booking requests.
create or replace function public.get_family_requests(p_parent_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.check_family(p_parent_id);
  return jsonb_build_object(
    'changes',(select coalesce(jsonb_agg(private.request_json(r) order by r.created_at desc),'[]') from (select * from public.session_requests
      where instructor_id=auth.uid() and requested_by=p_parent_id order by created_at desc limit 100) r),
    'bookings',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'status',b.status,'student',b.swimmer_name,'course',coalesce(b.details->>'course',c.name),'day',b.day_of_week,'start',to_char(b.slot_start_time,'HH24:MI'),
        'created_at',b.created_at,'note',b.parent_note,'instructor_note',b.instructor_note) order by b.created_at desc),'[]')
      from (select * from public.booking_requests q where q.instructor_id=auth.uid() and q.parent_user_id=p_parent_id
        and not exists(select from public.session_request_items i where i.booking_id=q.id) order by q.created_at desc limit 100) b left join public.classes c on c.id=b.course_id));
end $$;

-- The same rows the billing screens read, limited to this family. Totals are added up in src/lib/billingTotals.ts.
create or replace function private.family_bookings(p_parent uuid, p_instructor uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'bookings',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'status',b.status,'payment_status',b.payment_status,'parent_name',b.parent_name,'swimmer_name',b.swimmer_name,'day_of_week',b.day_of_week,
        'slot_start_time',b.slot_start_time,'details',b.details,'course_id',b.course_id,'waivers_acknowledged',b.waivers_acknowledged,'instructor_note',b.instructor_note) order by b.created_at desc,b.id),'[]')
      from public.booking_requests b where b.instructor_id=p_instructor and b.parent_user_id=p_parent),
    'payments',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'provider',p.provider,'booking_request_id',p.booking_request_id,'receipt_number',p.receipt_number,'status',p.status,'gross_amount',p.gross_amount,
        'paypal_fee',null,'net_amount',null,'refunded_amount',p.refunded_amount,'currency',p.currency,'paid_at',p.paid_at,'created_at',p.created_at,'paypal_order_id',p.paypal_order_id,'paypal_capture_id',p.paypal_capture_id,
        'webhook_verified',p.webhook_verified,'snapshot',p.snapshot) order by p.created_at desc,p.id),'[]')
      from public.payments p where p.instructor_id=p_instructor and p.parent_user_id=p_parent))
$$;
create or replace function public.get_family_billing(p_parent_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.check_family(p_parent_id);
  return private.family_bookings(p_parent_id,auth.uid())||jsonb_build_object(
    'plans',(select coalesce(jsonb_agg(w||'{"history":[]}' order by w->>'studentName',w->>'courseName'),'[]') from private.family_students(p_parent_id) k
      join public.child_instructor_relationships e on e.child_id=k.child_id and e.instructor_id=auth.uid()
      cross join lateral jsonb_array_elements(public.get_billing_workspace(e.id)) w),
    'outcomes',(select coalesce(jsonb_agg(private.outcome_json(o.id) order by o.created_at desc),'[]') from (select o.* from private.family_students(p_parent_id) k
      join public.session_outcomes o on o.child_id=k.child_id join public.classes c on c.id=o.class_id and c.instructor_id=auth.uid()
      where exists(select from public.billing_adjustments a where a.outcome_id=o.id) order by o.created_at desc limit 200) o));
end $$;

-- Notices about this instructor's courses, bookings, payments and messages, newest first, with what each channel reports.
create or replace function public.get_family_messages(p_parent_id uuid, p_before timestamptz default null, p_before_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.check_family(p_parent_id);
  return (with page as materialized (select n.* from public.notifications n where n.user_id=p_parent_id and n.role='parent'
      and (p_before is null or (n.created_at,n.id)<(p_before,p_before_id))
      and case when n.metadata->>'instructor_id' is not null then n.metadata->>'instructor_id'=auth.uid()::text
        else exists(select from public.classes c where c.id::text=n.metadata->>'class_id' and c.instructor_id=auth.uid())
          or exists(select from public.booking_requests b where b.id=n.booking_request_id and b.instructor_id=auth.uid())
          or exists(select from public.payments p where p.id=n.payment_id and p.instructor_id=auth.uid())
          or exists(select from public.session_requests r where r.id::text=n.metadata->>'request' and r.instructor_id=auth.uid()) end
      order by n.created_at desc,n.id desc limit 31)
    select jsonb_build_object('more',(select count(*)>30 from page),'rows',coalesce(jsonb_agg(jsonb_build_object('id',n.id,'type',n.type,'title',n.title,'body',n.body,'metadata',n.metadata,'created_at',n.created_at,
        'deliveries',(select coalesce(jsonb_agg(jsonb_build_object('channel',d.channel,'status',d.status,'updated_at',d.updated_at) order by array_position(array['in_app','push','email','sms'],d.channel)),'[]')
          from public.notification_deliveries d where d.notification_id=n.id)) order by n.created_at desc,n.id desc),'[]'))
    from (select * from page order by created_at desc,id desc limit 30) n);
end $$;

-- What the family sees, asked through the family's own functions, then limited to this instructor.
-- The account is switched only for these reads and switched back before returning. Nothing here writes.
create or replace function public.get_family_preview(p_parent_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); signed_in text:=current_setting('request.jwt.claim.sub',true); today date:=(now() at time zone 'UTC')::date;
  sessions jsonb; requests jsonb; outcomes jsonb; plans jsonb; courses jsonb;
begin
  perform private.check_family(p_parent_id);
  perform set_config('request.jwt.claim.sub',p_parent_id::text,true);
  sessions:=public.get_family_sessions(today-1,today+28);
  requests:=public.get_my_schedule_requests();
  outcomes:=public.get_session_outcomes();
  plans:=public.get_billing_workspace();
  select coalesce(jsonb_agg(to_jsonb(b)),'[]') into courses from public.get_my_course_bookings() b;
  perform set_config('request.jwt.claim.sub',coalesce(signed_in,''),true);
  return private.family_bookings(p_parent_id,me)||jsonb_build_object(
    'sessions',(select coalesce(jsonb_agg(v order by v->>'starts_at'),'[]') from jsonb_array_elements(sessions) v where v->>'instructor_id'=me::text and (v->>'ends_at')::timestamptz>now()),
    'requests',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements(requests) v join public.session_requests r on r.id=(v->>'id')::uuid and r.instructor_id=me),
    'outcomes',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements(outcomes) v join public.classes c on c.id=(v->>'class_id')::uuid and c.instructor_id=me),
    'plans',(select coalesce(jsonb_agg(v||'{"history":[]}'),'[]') from jsonb_array_elements(plans) v where v->>'instructorId'=me::text),
    'courses',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements(courses) v join public.classes c on c.id=(v->>'class_id')::uuid and c.instructor_id=me));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname in
      ('rename_course_location','family_students','check_family','family_bookings','get_student_families','get_family_record','get_family_schedule','get_family_requests','get_family_billing','get_family_messages','get_family_preview') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
commit;
