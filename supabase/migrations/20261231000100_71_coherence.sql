-- Requires 70. Clearer booking answers, course cancellation that finishes its requests and weekly times, booking dates
-- that apply to families only, and public pages that offer only what can be booked. Safe to replay.
-- Replaying any of 62 to 70 restores narrower functions, so replay this file after them.
begin;

-- ---------------------------------------------------------------- booking answers
-- "Beginners · Tuesdays at 9:30 AM", from what the family booked.
create or replace function private.booking_time(b public.booking_requests) returns text language sql stable security definer set search_path='' as $$
  select concat_ws(' · ',coalesce(b.details->>'course',(select name from public.classes where id=b.course_id)),
    (array['Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays','Sundays'])[b.day_of_week]||' at '||to_char(date '2000-01-01'+b.slot_start_time,'FMHH12:MI AM'))
$$;
-- A family is not told about its own change. When a course is cancelled, families with a place or a waitlist entry already get that notice.
select private.patch_function('public.reserve_booking()',$x$if new.status='declined' and new.parent_user_id is not null then$x$,
  $x$if new.status='declined' and new.parent_user_id is not null and auth.uid() is distinct from new.parent_user_id
   and not (new.instructor_note is not distinct from 'This course was cancelled.' and old.status<>'pending_review') then$x$);
select private.patch_function('public.reserve_booking()',$x$'Booking closed',new.swimmer_name,$x$,$x$'Booking closed',concat_ws(' · ',new.swimmer_name,private.booking_time(new)),$x$);
select private.patch_function('public.reserve_booking()',$x$'accepted','Enrollment accepted',new.swimmer_name||' · '||c.name,$x$,
  $x$'accepted',case when c.price>0 then 'Booking approved: payment due' else 'Enrollment accepted' end,new.swimmer_name||' · '||c.name||case when c.price>0 then ' · $'||to_char(c.price,'FM99,999,990.00')||' to pay' else '' end,$x$);
-- The booking window limits new requests. One sent in time can still be approved, and each refusal says what to change.
select private.patch_function('public.reserve_booking()',$x$or now()<c.booking_opens_at or now()>=c.booking_closes_at$x$,
  $x$or (tg_op='INSERT' and (now()<c.booking_opens_at or now()>=c.booking_closes_at))$x$);
select private.patch_function('public.reserve_booking()',$x$then raise exception 'This course is no longer available'; end if;$x$,
  $x$then raise exception '%',case when tg_op='INSERT' then 'This course is no longer available' when public.booking_has_session(r,new.slot_start_time,c.timezone)
  then 'Add this course to your public page to approve this request.' else 'This weekly time has no Sessions left.' end; end if;$x$);
select private.patch_function('public.reserve_booking()',
  $x$select * into strict c from public.classes where id=new.course_id and instructor_id=new.instructor_id and is_public and status='open' for update;$x$,
  $x$select * into c from public.classes where id=new.course_id and instructor_id=new.instructor_id and is_public and status='open' for update;
 if not found then raise exception '%',case when tg_op='INSERT' then 'This course is no longer available' else coalesce((select case when status='cancelled' then 'This course is cancelled.'
  when status<>'open' then 'Open this course for booking to approve this request.' else 'Add this course to your public page to approve this request.' end from public.classes where id=new.course_id),'Course not found') end; end if;$x$);
select private.patch_function('public.reserve_booking()',$x$select * into strict r from public.class_schedule_rules$x$,$x$select * into r from public.class_schedule_rules$x$);
select private.patch_function('public.reserve_booking()',$x$ if new.booking_permission_granted is not true then$x$,
  $x$ if r.id is null then raise exception 'This weekly time is no longer offered.'; end if;
 if new.booking_permission_granted is not true then$x$);
select private.patch_function('public.reserve_booking()',
  $x$select * into strict f from public.instructor_locations where id=new.facility_id and instructor_id=c.instructor_id and is_public;$x$,
  $x$select * into f from public.instructor_locations where id=new.facility_id and instructor_id=c.instructor_id and is_public;
  if not found then raise exception '%',case when tg_op='INSERT' then 'This time is no longer available' else 'Show this location on your public pages to approve this request.' end; end if;$x$);

-- Why a booking ended. These fixed notes are not the instructor's words. src/ shows them without "Instructor's note".
select private.patch_function('public.end_booking()',$x$set status='declined',updated_at=now() where$x$,
  $x$set status='declined',updated_at=now(),instructor_note=case when parent_user_id=auth.uid() then 'You left this course.'
    when exists(select from public.classes where id=new.class_id and status='cancelled') then 'This course was cancelled.' else 'This enrollment ended.' end where$x$);
select private.patch_function('public.close_waitlist_booking()',$x$set status='declined',updated_at=now()
    where$x$,$x$set status='declined',updated_at=now(),instructor_note=case when parent_user_id=auth.uid() then 'Withdrawn by the family.'
     when exists(select from public.classes where id=new.class_id and status='cancelled') then 'This course was cancelled.' else instructor_note end
    where$x$);

-- Bookings that ended before this file have no note. approved_at says they were once accepted, so they were not refused.
update public.booking_requests set instructor_note='This enrollment ended.' where status='declined' and approved_at is not null
  and coalesce(instructor_note,'') not in ('You left this course.','This enrollment ended.','This course was cancelled.');

-- A family takes back its own weekly request while it waits for an answer.
create or replace function public.withdraw_booking_request(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.booking_requests; asked uuid;
begin
  perform 1 from public.classes c join public.booking_requests r on r.course_id=c.id where r.id=p_id and r.parent_user_id=auth.uid() for update of c;
  select * into b from public.booking_requests where id=p_id and parent_user_id=auth.uid() for update;
  if not found then raise exception 'Request not found'; end if;
  -- A second tap is not an error.
  if b.status='declined' and b.instructor_note='Withdrawn by the family.' then return; end if;
  if b.status<>'pending_review' or b.payment_status<>'unpaid' then raise exception 'The instructor already answered this request. Refresh to see it.'; end if;
  select i.request_id into asked from public.session_request_items i where i.booking_id=b.id;
  if asked is not null then
    if (select count(*) from public.session_request_items where request_id=asked)>1 then raise exception 'This is part of a larger request. Withdraw it from Requests in My bookings.'; end if;
    perform public.withdraw_schedule_request(asked);
    return;
  end if;
  update public.booking_requests set status='declined',instructor_note='Withdrawn by the family.',updated_at=now() where id=b.id;
  update public.course_waitlist_entries set status='declined',updated_at=now() where booking_id=b.id and status='offered';
  perform public.course_waitlist_offer_next(b.course_id);
end $$;

-- Everything the Requests screen lists under To review. A booking inside a schedule request counts once.
create or replace function public.count_instructor_requests() returns integer language sql stable security definer set search_path='' as $$
  select ((select count(*) from public.session_requests where instructor_id=auth.uid() and status='pending')
    +(select count(*) from public.booking_requests b where b.instructor_id=auth.uid() and b.status='pending_review' and not exists(select from public.session_request_items i
      join public.session_requests r on r.id=i.request_id and r.status='pending' where i.booking_id=b.id)))::integer
$$;

-- ---------------------------------------------------------------- push, email and text wording
select private.patch_function('private.message_placeholders()',$x$'entry_note','more']$x$,$x$'entry_note','more','amount_due']$x$);
select private.patch_function('private.message_values(jsonb,boolean)',$x$    'more',case when day is not null$x$,
  $x$    'amount_due',case when (b.details->>'price')::numeric>0 and b.payment_status not in ('paid','refunded') then '$'||to_char((b.details->>'price')::numeric,'FM99,999,990.00') end,
    'more',case when day is not null$x$);
update private.message_kinds set body=E'{student} has a place in {course}.\nTo pay: {amount_due}\nWhere: {location}\nParking: {parking}\nBring: {what_to_bring}',
  body_es=E'{student} tiene un lugar en {course}.\nPor pagar: {amount_due}\nLugar: {location}\nEstacionamiento: {parking}\nLlevar: {what_to_bring}' where kind='accepted';
-- Kinds without a template name the student as well as the course.
select private.patch_function('public.prepare_notification_delivery(uuid,uuid,text,text)',$x$prefix:=private.message_values(n.metadata)->>'course';$x$,
  $x$select concat_ws(' · ',v->>'student',v->>'course') into prefix from (select private.message_values(n.metadata) v) facts;$x$);

-- ---------------------------------------------------------------- who may enroll, and when
create or replace function private.age_range(p_min integer, p_max integer) returns text language sql immutable set search_path='' as $$
  select case when p_min=p_max then 'age '||p_min when p_min is null then 'ages '||p_max||' and under' when p_max is null then 'ages '||p_min||' and up' else 'ages '||p_min||' to '||p_max end
$$;
-- Opening and closing dates are for families. The instructor can add a student at any time.
select private.patch_function('public.enforce_class_capacity()',$x$IF c.booking_opens_at IS NOT NULL AND now()<c.booking_opens_at THEN RAISE EXCEPTION 'Booking is not open yet'; END IF;$x$,
  $x$IF auth.uid() IS DISTINCT FROM c.instructor_id AND now()<c.booking_opens_at THEN RAISE EXCEPTION 'Booking for this course opens %.',to_char(c.booking_opens_at AT TIME ZONE c.timezone,'FMMonth FMDD, YYYY "at" FMHH12:MI AM'); END IF;$x$);
select private.patch_function('public.enforce_class_capacity()',$x$IF c.booking_closes_at IS NOT NULL AND now()>=c.booking_closes_at THEN RAISE EXCEPTION 'Booking is closed'; END IF;$x$,
  $x$IF auth.uid() IS DISTINCT FROM c.instructor_id AND now()>=c.booking_closes_at THEN RAISE EXCEPTION 'Booking for this course closed %.',to_char(c.booking_closes_at AT TIME ZONE c.timezone,'FMMonth FMDD, YYYY "at" FMHH12:MI AM'); END IF;$x$);
select private.patch_function('public.enforce_class_capacity()',$x$RAISE EXCEPTION 'Student does not meet the Course age range';$x$,$x$RAISE EXCEPTION 'This course is for %.',private.age_range(c.age_min,c.age_max);$x$);
select private.patch_function('public.accept_course_waitlist_offer(uuid)',$x$RAISE EXCEPTION 'Booking is closed';$x$,
  $x$RAISE EXCEPTION 'Booking for this course closed %.',to_char(c.booking_closes_at AT TIME ZONE c.timezone,'FMMonth FMDD, YYYY "at" FMHH12:MI AM');$x$);
select private.patch_function('public.validate_session_assignment()',$x$'Student has a conflicting Session or a Course in another timezone. Ask the instructor to review the schedule.'$x$,
  $x$'This student has another Session at that time, or a course in another time zone.'$x$);

-- The review screen names the cause from these messages.
select private.patch_function('private.apply_changes(jsonb,uuid,boolean,uuid)',$x$message ~* 'conflict|overlap'$x$,$x$message ~* 'conflict|overlap|another Session at that time'$x$);
select private.patch_function('private.apply_changes(jsonb,uuid,boolean,uuid)',$x$message ~* 'age range'$x$,$x$message ~* 'age range|is for age'$x$);
select private.patch_function('private.apply_changes(jsonb,uuid,boolean,uuid)',$x$message ~* 'not open|closed|not accepting'$x$,$x$message ~* 'not open|closed|not accepting|this course opens'$x$);

-- ---------------------------------------------------------------- a credit needs something paid or billed
-- Cash and outside payments are not visible here, so the instructor decides instead of the app promising money.
select private.patch_function('private.bill_outcome(uuid)',$x$final_state:=case o.outcome when 'credit' then 'recorded' else 'needs_review' end;$x$,
  $x$final_state:=case when o.outcome='credit' and (exists(select from public.payments p where p.course_id=o.class_id and p.swimmer_id=o.child_id and p.status='completed' and p.gross_amount>p.refunded_amount)
    or exists(select from public.billing_plans b where b.enrollment_id=e and b.stages<>'[]')) then 'recorded' else 'needs_review' end;$x$);
select private.patch_function('private.bill_outcome(uuid)',$x$insert into public.billing_adjustments(outcome_id,instructor_id,enrollment_id,kind,amount,currency,state,payment_id,obligation_id)
  values(o.id,c.instructor_id,e,o.outcome,o.amount,o.currency,final_state,pay,due);$x$,
  $x$insert into public.billing_adjustments(outcome_id,instructor_id,enrollment_id,kind,amount,currency,state,payment_id,obligation_id,note)
  values(o.id,c.instructor_id,e,o.outcome,o.amount,o.currency,final_state,pay,due,case when o.outcome='credit' and final_state='needs_review' then 'No payment found for this course.' end);$x$);

-- ---------------------------------------------------------------- a shorter season
-- One notice per family per save, however many weekdays the course has. Upcoming Sessions are what a family loses.
create or replace function private.notice_shorter_season(p_course uuid, p_from date, p_until date) returns void language plpgsql security definer set search_path='' as $$
declare today date; starts date; ends date;
begin
  select (now() at time zone c.timezone)::date,min(r.effective_from),max(coalesce(r.effective_until,'infinity')) into today,starts,ends
    from public.classes c join public.class_schedule_rules r on r.class_id=c.id where c.id=p_course group by c.id;
  if not ((starts>p_from and starts>today) or (ends<p_until and p_until>=today)) then return; end if;
  insert into public.course_booking_outbox(recipient_id,class_id,event_type,locale,payload)
    select distinct l.parent_id,c.id,'course_changed',coalesce(p.preferred_locale,'en'),jsonb_build_object('course_name',c.name)
    from public.classes c join public.child_instructor_relationships e on e.class_id=c.id and e.status in ('active','pending')
    join public.parent_child_relationships l on l.child_id=e.child_id join public.profiles p on p.id=l.parent_id where c.id=p_course;
  perform private.drop_obsolete_reminders(p_course);
end $$;
select private.patch_function('public.apply_class_schedule_rules(uuid,jsonb)',$x$c public.classes%ROWTYPE; kept uuid;$x$,$x$c public.classes%ROWTYPE; kept uuid; was_from date; was_until date;$x$);
select private.patch_function('public.apply_class_schedule_rules(uuid,jsonb)',$x$IF c.instructor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Course not found'; END IF;$x$,
  $x$IF c.instructor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Course not found'; END IF;
  SELECT min(effective_from),max(coalesce(effective_until,'infinity')) INTO was_from,was_until FROM public.class_schedule_rules WHERE class_id=c.id;$x$);
select private.patch_function('public.apply_class_schedule_rules(uuid,jsonb)',$x$PERFORM private.check_course_dates(c.id);$x$,$x$PERFORM private.check_course_dates(c.id);
  PERFORM private.notice_shorter_season(c.id,was_from,was_until);$x$);

-- ---------------------------------------------------------------- a cancelled course
-- Answers every waiting request and removes the weekly times. Past Sessions were saved when the status changed.
create or replace function private.close_cancelled_course(p_course uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.session_requests; q public.session_request_items; said constant text:='This course was cancelled.'; other constant text:='Another course in this request was cancelled.';
begin
  -- Weekly times say who was coming. Keep each family's next start on its notice, so quiet hours do not hold it past that Session.
  update public.notifications n set metadata=n.metadata||jsonb_build_object('from',jsonb_build_object('starts_at',next_.at)) from (
    select l.parent_id,min(s.starts_at) as at from public.classes c
      cross join lateral private.course_sessions(c.id,(now() at time zone c.timezone)::date,(now() at time zone c.timezone)::date+2) s
      join public.class_slot_assignments a on a.class_id=c.id and a.day_of_week=extract(isodow from s.base_date) and a.slot_start_time=s.base_start
      join public.parent_child_relationships l on l.child_id=a.child_id where c.id=p_course and s.starts_at>now() group by l.parent_id) next_
    where n.user_id=next_.parent_id and n.type='course_cancelled' and n.metadata->>'class_id'=p_course::text and n.created_at=now();
  for r in select * from public.session_requests x where x.status='pending'
    and exists(select from public.session_request_items i where i.request_id=x.id and p_course in (i.class_id,i.from_class_id)) order by x.id for update loop
    update public.session_requests set status='declined',conflict=null,instructor_note=said,decided_at=now(),decided_by=auth.uid() where id=r.id;
    update public.booking_requests set status='declined',updated_at=now(),instructor_note=case when course_id=p_course then said else other end
      where status='pending_review' and id in (select booking_id from public.session_request_items where request_id=r.id);
    -- Enrolled and waitlisted families already have a notice about this course. Families who only asked for a Session need one too.
    insert into public.course_booking_outbox(recipient_id,class_id,event_type,locale,payload)
      select distinct l.parent_id,c.id,'course_cancelled',coalesce(p.preferred_locale,'en'),jsonb_build_object('course_name',c.name)
      from public.session_request_items i join public.classes c on c.id=p_course join public.parent_child_relationships l on l.child_id=i.child_id join public.profiles p on p.id=l.parent_id
      where i.request_id=r.id and i.booking_id is null and p_course in (i.class_id,i.from_class_id)
        and not exists(select from public.notifications n where n.user_id=l.parent_id and n.type='course_cancelled' and n.metadata->>'class_id'=p_course::text and n.created_at>=r.created_at);
    for q in select distinct on (child_id) * from public.session_request_items where request_id=r.id and booking_id is null
      and class_id<>p_course and from_class_id is distinct from p_course order by child_id,position loop
      perform private.schedule_notice(q.child_id,q.class_id,'schedule_declined',r.id::text,jsonb_build_object('request',r.id,'kind',r.kind));
    end loop;
  end loop;
  update public.booking_requests set status='declined',updated_at=now(),instructor_note=said where course_id=p_course and status in ('pending_review','waitlisted');
  delete from public.class_slot_assignments where class_id=p_course;
end $$;
create or replace function private.course_cancelled() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform private.close_cancelled_course(new.id);
  return null;
end $$;
-- Named to run after course_waitlist_after_capacity, which ends the enrollments and waitlist entries.
drop trigger if exists z_close_cancelled_course on public.classes;
create trigger z_close_cancelled_course after update of status on public.classes for each row
  when (new.status='cancelled' and old.status is distinct from new.status) execute function private.course_cancelled();
-- Courses cancelled before this file. Nothing is left to do when it runs again.
select private.close_cancelled_course(c.id) from public.classes c where c.status='cancelled' and (exists(select from public.class_slot_assignments where class_id=c.id)
  or exists(select from public.booking_requests where course_id=c.id and status in ('pending_review','waitlisted'))
  or exists(select from public.session_requests r join public.session_request_items i on i.request_id=r.id where r.status='pending' and c.id in (i.class_id,i.from_class_id)));

-- ---------------------------------------------------------------- the public page
select private.patch_function('public.get_public_instructor_page(uuid)',$x$'name', p.full_name, 'headline'$x$,
  $x$'name', p.full_name, 'business_name', (SELECT nullif(btrim(b.business_name),'') FROM public.instructor_branding b WHERE b.instructor_id=p.id), 'headline'$x$);
select private.patch_function('public.get_public_instructor_page(uuid)',$x$'slot_minutes', c.slot_interval_minutes,$x$,$x$'slot_minutes', c.slot_interval_minutes, 'waitlist_enabled', c.waitlist_enabled,$x$);
-- Times only where Find a course would also offer them: inside the booking window and at a location families can see.
select private.patch_function('public.get_public_instructor_offerings(uuid)',$x$'facility_id', c.facility_id, 'location', c.location,$x$,
  $x$'facility_id', c.facility_id, 'location', c.location, 'booking_opens_at', c.booking_opens_at, 'booking_closes_at', c.booking_closes_at,$x$);
select private.patch_function('public.get_public_instructor_offerings(uuid)',$x$WHERE r.class_id=c.id AND r.is_public AND c.slot_interval_minutes IS NOT NULL$x$,
  $x$WHERE r.class_id=c.id AND r.is_public AND c.slot_interval_minutes IS NOT NULL
            AND (c.booking_opens_at IS NULL OR now()>=c.booking_opens_at) AND (c.booking_closes_at IS NULL OR now()<c.booking_closes_at)
            AND (coalesce(r.facility_id,c.facility_id) IS NULL OR EXISTS (SELECT 1 FROM public.instructor_locations f
              WHERE f.id=coalesce(r.facility_id,c.facility_id) AND f.instructor_id=c.instructor_id AND f.is_public))$x$);

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname,p.proname) in (
      ('private','booking_time'),('private','age_range'),('private','notice_shorter_season'),('private','close_cancelled_course'),('private','course_cancelled'),
      ('public','withdraw_booking_request'),('public','count_instructor_requests')) loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- the family page and the course code
-- Without a Session length, everyone attends the course's own times, so those are the student's weekly times.
select private.patch_function('public.get_family_record(uuid)',$x$'weekly',(select coalesce(jsonb_agg(jsonb_build_object('day',a.day_of_week,'start',to_char(a.slot_start_time,'HH24:MI')) order by a.day_of_week),'[]')
              from public.class_slot_assignments a where a.class_id=c.id and a.child_id=ch.id and e.status<>'inactive'))$x$,$x$'weekly',case when c.slot_interval_minutes is null and not e.dated_only and e.status<>'inactive' then (select coalesce(jsonb_agg(jsonb_build_object('day',w.day_of_week,'start',to_char(w.start_time,'HH24:MI')) order by w.day_of_week,w.start_time),'[]')
              from public.class_schedule_rules w where w.class_id=c.id) else (select coalesce(jsonb_agg(jsonb_build_object('day',a.day_of_week,'start',to_char(a.slot_start_time,'HH24:MI')) order by a.day_of_week),'[]')
              from public.class_slot_assignments a where a.class_id=c.id and a.child_id=ch.id and e.status<>'inactive') end)$x$);
-- Booking dates are shown to families in the course's time zone.
select private.patch_function('course_guard.get_class_by_code(text)',$x$'booking_opens_at',c.booking_opens_at$x$,$x$'timezone',c.timezone,'booking_opens_at',c.booking_opens_at$x$);

-- ---------------------------------------------------------------- open times
-- The same answers as private.session_open_places and private.place_problem, which still decide a booking. Those read a
-- whole day again for each time, which took over 20 seconds for two months of a course with long days. This reads each schedule once.
create or replace function public.get_session_openings(p_class_id uuid, p_child_id uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.classes; teacher boolean; enrolled boolean; dob date;
begin
  select * into c from public.classes where id=p_class_id; teacher:=c.instructor_id=auth.uid();
  if c.id is null or not (teacher or (public.auth_user_is_parent_of_child(p_child_id) and private.can_family_book(p_child_id,c.id))) then raise exception 'Course or student not available'; end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+62 then raise exception 'Choose a shorter date range'; end if;
  if teacher and p_child_id is not null and not public.auth_user_is_active_instructor_for_child(p_child_id) then raise exception 'Student not found or access denied'; end if;
  enrolled:=exists(select from public.child_instructor_relationships where class_id=c.id and child_id=p_child_id and status in ('active','pending'));
  select date_of_birth into dob from public.children where id=p_child_id;
  return (with sessions as materialized (select * from private.course_sessions(c.id,p_from,p_to)),
    taken as materialized (select b.base_date,b.base_start,count(*) n from private.student_sessions(c.id,p_from,p_to) b group by 1,2),
    held as materialized (select b.day_of_week,b.slot_start_time,count(*) n from public.course_waitlist_entries w left join public.booking_requests b on b.id=w.booking_id
      where w.class_id=c.id and w.status='offered' and w.offer_expires_at>now() group by 1,2),
    -- Two days either side covers courses in other time zones.
    busy as materialized (select e.class_id,b.base_date,b.base_start,b.session_date,b.starts_at,b.ends_at,b.cancelled from public.child_instructor_relationships e
      cross join lateral private.student_sessions(e.class_id,p_from-2,p_to+2,p_child_id) b where e.child_id=p_child_id and e.status in ('active','pending')),
    open as (select s.*,case when s.capacity is null then 1000 else greatest(0,s.capacity-coalesce(t.n,0)-coalesce((select sum(h.n) from held h
        where c.slot_interval_minutes is null or (h.day_of_week=extract(isodow from s.base_date)::int and h.slot_start_time=s.base_start)),0))::integer end as places
      from sessions s left join taken t on t.base_date=s.base_date and t.base_start=s.base_start where s.starts_at>now() and not s.cancelled and not s.blocked)
    select coalesce(jsonb_agg(jsonb_build_object('base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),
      'end',to_char(s.end_time,'HH24:MI'),'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,'place',case when seen.ok then coalesce(f.name,c.location) end,'location',case when seen.ok then private.location_card(s.facility_id,false) end,
      'open',s.places,'problem',case when p_child_id is null then null when c.status not in ('open','full') then 'closed'
        when not enrolled and not teacher and (now()<c.booking_opens_at or now()>=c.booking_closes_at) then 'closed'
        when not enrolled and (date_part('year',age(s.session_date,dob))<c.age_min or date_part('year',age(s.session_date,dob))>c.age_max) then 'age'
        when exists(select from busy b where b.class_id=c.id and b.session_date=s.session_date) then 'already_booked'
        when exists(select from busy b where not b.cancelled and b.starts_at<s.ends_at and s.starts_at<b.ends_at and (b.class_id,b.base_date,b.base_start)<>(c.id,s.base_date,s.base_start)) then 'overlap' end) order by s.starts_at),'[]')
    from open s cross join lateral (select private.sees_place(p_child_id,c.id,s.facility_id) ok) seen
    left join public.instructor_locations f on f.id=s.facility_id where s.places>0);
end $$;

-- The calendar read each course's students again for every time, which took seven seconds for two months.
create or replace function public.get_instructor_sessions(p_from date, p_to date, p_class_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.profiles where id=auth.uid() and role='instructor') then raise exception 'Sign in with your instructor account'; end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+62 then raise exception 'Choose a shorter date range'; end if;
  return (with mine as materialized (select * from public.classes where instructor_id=auth.uid() and (p_class_id is null or id=p_class_id)),
    booked as materialized (select m.id as class_id,b.session_date,b.base_date,b.base_start,array_agg(ch.id) ids,jsonb_agg(jsonb_build_object('id',ch.id,'first_name',ch.first_name,'last_name',ch.last_name,'one_time',b.added,
        'parent_id',(select l.parent_id from public.parent_child_relationships l where l.child_id=ch.id order by l.parent_id limit 1),
        'parent_name',(select p.full_name from public.parent_child_relationships l join public.profiles p on p.id=l.parent_id where l.child_id=ch.id order by l.parent_id limit 1)) order by ch.first_name,ch.id) list
      from mine m cross join lateral private.student_sessions(m.id,p_from,p_to) b join public.children ch on ch.id=b.child_id group by 1,2,3,4)
    select coalesce(jsonb_agg(jsonb_build_object('class_id',c.id,'course',c.name,'rule_id',s.rule_id,'base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),
      'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,
      'facility_id',s.facility_id,'place',coalesce(f.name,c.location),'capacity',s.capacity,'open',case when s.capacity is null then null when c.status in ('cancelled','completed') then 0
        else greatest(0,s.capacity-cardinality(coalesce(who.ids,'{}'))-held.n)*(not s.blocked and not s.cancelled)::int end,
      'held',held.n,'moved',s.moved,'cancelled',s.cancelled,'blocked',s.blocked,'note',s.note,'students',coalesce(who.list,'[]')) order by s.starts_at,c.name),'[]')
    from mine c
    cross join lateral private.course_sessions(c.id,p_from,p_to) s
    left join public.instructor_locations f on f.id=s.facility_id
    left join booked who on who.class_id=c.id and who.session_date=s.session_date and who.base_date=s.base_date and who.base_start=s.base_start
    cross join lateral (select count(*)::int n from public.course_waitlist_entries w left join public.booking_requests b on b.id=w.booking_id
      where w.class_id=c.id and w.status='offered' and w.offer_expires_at>now()
        and (c.slot_interval_minutes is null or (b.day_of_week=extract(isodow from s.base_date)::int and b.slot_start_time=s.base_start))) held
    where (c.status not in ('cancelled','completed') or who.ids is not null)
      and (not s.blocked or who.ids is not null));
end $$;

notify pgrst, 'reload schema';
commit;
