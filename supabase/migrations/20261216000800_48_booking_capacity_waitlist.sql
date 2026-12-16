-- A request is not a seat. All claims serialize on classes before counting.
alter table public.booking_requests drop constraint booking_requests_status_check,
 add constraint booking_requests_status_check check(status in ('pending_review','approved','declined','enrolled','waitlisted'));
alter table public.course_waitlist_entries add column booking_id uuid unique
 references public.booking_requests(id) on delete cascade;
create index booking_requests_pending_course on public.booking_requests(course_id,created_at)
 where status='pending_review';

-- Include live offers in both budgets. Legacy course-code offers hold only a course place.
create function public.booking_places(p_course uuid,p_day integer,p_start time,p_exclude uuid default null)
returns integer language sql stable security definer set search_path='' as $$
 select greatest(0,least(
  c.max_capacity - (select count(*) from public.child_instructor_relationships
    where class_id=c.id and status in ('active','pending') and child_id is distinct from p_exclude)
    - (select count(*) from public.course_waitlist_entries where class_id=c.id and status='offered' and offer_expires_at>now()),
  r.max_students - (select count(*) from public.class_slot_assignments a
    join public.child_instructor_relationships e using(class_id,child_id)
    where a.class_id=c.id and a.day_of_week=p_day and a.slot_start_time=p_start
      and a.child_id is distinct from p_exclude and e.status in ('active','pending'))
    - (select count(*) from public.course_waitlist_entries w join public.booking_requests b on b.id=w.booking_id
       where w.class_id=c.id and w.status='offered' and w.offer_expires_at>now()
       and b.day_of_week=p_day and b.slot_start_time=p_start)
 ))::integer
 from public.classes c join public.class_schedule_rules r on r.class_id=c.id and r.day_of_week=p_day
 where c.id=p_course and p_start>=r.start_time and p_start+make_interval(mins=>c.slot_interval_minutes)<=r.end_time
 limit 1
$$;
revoke all on function public.booking_places(uuid,integer,time,uuid) from public,anon,authenticated;

-- Preserve the assignment validator (conflicts, exceptions and full intervals).
create function public.protect_offered_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.classes where id=new.class_id for update;
 if coalesce(public.booking_places(new.class_id,new.day_of_week,new.slot_start_time,new.child_id),0)<1 then
  raise exception 'This Session is full or reserved for a waitlist offer.';
 end if;
 return new;
end $$;
revoke all on function public.protect_offered_session() from public,anon,authenticated;
create trigger protect_offered_session before insert or update on public.class_slot_assignments
 for each row execute function public.protect_offered_session();

CREATE OR REPLACE FUNCTION public.enforce_class_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; current_count integer; held integer; accepted_offer boolean:=false; dob date;
BEGIN
 IF NEW.class_id IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO c FROM public.classes WHERE id=NEW.class_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 IF TG_OP='UPDATE' AND NEW.class_id IS DISTINCT FROM OLD.class_id AND OLD.status IN ('active','pending') THEN RAISE EXCEPTION 'Move enrollments through the booking flow'; END IF;
 IF NEW.instructor_id IS DISTINCT FROM c.instructor_id THEN RAISE EXCEPTION 'Course instructor does not match'; END IF;
 IF NEW.status NOT IN ('active','pending') OR (TG_OP='UPDATE' AND OLD.status IN ('active','pending') AND OLD.class_id=NEW.class_id) THEN RETURN NEW; END IF;
 IF c.status NOT IN ('open','full') THEN RAISE EXCEPTION 'Course is not accepting bookings'; END IF;
 IF c.booking_opens_at IS NOT NULL AND now()<c.booking_opens_at THEN RAISE EXCEPTION 'Booking is not open yet'; END IF;
 IF c.booking_closes_at IS NOT NULL AND now()>=c.booking_closes_at THEN RAISE EXCEPTION 'Booking is closed'; END IF;
 SELECT date_of_birth INTO dob FROM public.children WHERE id=NEW.child_id;
 IF c.age_min IS NOT NULL AND date_part('year',age((now() AT TIME ZONE c.timezone)::date,dob))<c.age_min THEN RAISE EXCEPTION 'Student does not meet the Course age range'; END IF;
 IF c.age_max IS NOT NULL AND date_part('year',age((now() AT TIME ZONE c.timezone)::date,dob))>c.age_max THEN RAISE EXCEPTION 'Student does not meet the Course age range'; END IF;
 SELECT count(*) INTO current_count FROM public.child_instructor_relationships WHERE class_id=NEW.class_id AND status IN ('active','pending') AND child_id IS DISTINCT FROM NEW.child_id;
 SELECT count(*) INTO held FROM public.course_waitlist_entries WHERE class_id=NEW.class_id AND status='offered' AND offer_expires_at>now();
 SELECT EXISTS(SELECT 1 FROM public.course_waitlist_entries WHERE class_id=NEW.class_id AND child_id=NEW.child_id AND status='accepted' AND parent_id=auth.uid() AND updated_at=now() AND booking_id IS NULL) INTO accepted_offer;
 IF c.status='full' AND NOT accepted_offer THEN RAISE EXCEPTION 'CLASS_FULL'; END IF;
 IF c.max_capacity IS NOT NULL AND current_count+held>=c.max_capacity THEN RAISE EXCEPTION 'CLASS_FULL'; END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.course_waitlist_offer_next(p_class_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; candidate public.course_waitlist_entries%ROWTYPE;
 cap integer; booked integer; reserved integer; next_session timestamptz; expiry timestamptz;
BEGIN
 SELECT * INTO c FROM public.classes WHERE id=p_class_id FOR UPDATE;
 IF NOT FOUND OR NOT c.waitlist_enabled OR c.status IN ('draft','cancelled','completed')
  OR now()<c.booking_opens_at OR now()>=c.booking_closes_at THEN RETURN; END IF;
 cap:=c.max_capacity;

 LOOP
  SELECT count(*) INTO booked FROM public.child_instructor_relationships WHERE class_id=p_class_id AND status IN ('active','pending');
  SELECT count(*) INTO reserved FROM public.course_waitlist_entries WHERE class_id=p_class_id AND status='offered' AND offer_expires_at>now();
  EXIT WHEN cap is not null and booked+reserved>=cap;
  SELECT e.* INTO candidate FROM public.course_waitlist_entries e WHERE e.class_id=p_class_id AND e.status='waiting'
   AND NOT EXISTS(select from public.child_instructor_relationships x where x.class_id=e.class_id and x.child_id=e.child_id and x.status in ('active','pending'))
   AND ((e.booking_id is null and cap is not null) OR (c.status='open' and c.is_public and exists(
    select from public.booking_requests b join public.class_schedule_rules rule on rule.id=b.slot_id and rule.class_id=c.id
    where b.id=e.booking_id and b.status='waitlisted' and rule.is_public and b.day_of_week=rule.day_of_week
      and (b.details->>'price')::numeric=c.price and (b.details->>'minutes')::int=c.slot_interval_minutes
      and public.booking_has_session(rule,b.slot_start_time,c.timezone)
      and public.booking_places(c.id,b.day_of_week,b.slot_start_time)>0)))
   ORDER BY e.position NULLS LAST,e.created_at,e.id FOR UPDATE LIMIT 1;
  EXIT WHEN NOT FOUND;
  SELECT min(((d.day::date+r.start_time) AT TIME ZONE c.timezone)) INTO next_session
  FROM public.class_schedule_rules r
  CROSS JOIN LATERAL generate_series((now() AT TIME ZONE c.timezone)::date, (now() AT TIME ZONE c.timezone)::date+13, interval '1 day') d(day)
  WHERE r.class_id=p_class_id AND extract(isodow FROM d.day)=r.day_of_week AND (d.day::date+r.start_time) AT TIME ZONE c.timezone>now()
   AND d.day::date>=r.effective_from AND (r.effective_until IS NULL OR d.day::date<=r.effective_until)
   AND NOT EXISTS(SELECT 1 FROM public.class_schedule_exceptions x WHERE x.class_id=p_class_id AND x.exception_date=d.day::date AND x.is_cancelled);
  expiry:=least(now()+interval '24 hours',c.booking_closes_at,coalesce(next_session,now()+interval '24 hours'));
  UPDATE public.course_waitlist_entries SET status='offered',position=null,offered_at=now(),offer_expires_at=expiry,updated_at=now() WHERE id=candidate.id;
  PERFORM public.course_waitlist_reindex(p_class_id);
  INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
   SELECT candidate.parent_id,p_class_id,candidate.id,'spot_offered',coalesce(p.preferred_locale,'en'),jsonb_build_object('course_name',c.name,'expires_at',expiry,'child_id',candidate.child_id)
   FROM public.profiles p WHERE p.id=candidate.parent_id;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.course_waitlist_expire_offers() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE row record; expired_count integer:=0; changed integer:=0;
BEGIN
 FOR row IN SELECT DISTINCT class_id FROM public.course_waitlist_entries WHERE status='offered' AND offer_expires_at<=now() ORDER BY class_id LOOP
  PERFORM 1 FROM public.classes WHERE id=row.class_id FOR UPDATE;
  WITH expired AS (
   UPDATE public.course_waitlist_entries SET status='expired',updated_at=now() WHERE class_id=row.class_id AND status='offered' AND offer_expires_at<=now()
   RETURNING id,parent_id,class_id,child_id
  ) INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
    SELECT expired.parent_id,expired.class_id,expired.id,'offer_expired',coalesce(p.preferred_locale,'en'),jsonb_build_object('child_id',expired.child_id,'course_name',c.name)
    FROM expired JOIN public.profiles p ON p.id=expired.parent_id JOIN public.classes c ON c.id=expired.class_id;
  GET DIAGNOSTICS changed=ROW_COUNT;
  expired_count:=expired_count+changed;
  PERFORM public.course_waitlist_reindex(row.class_id);
  PERFORM public.course_waitlist_offer_next(row.class_id);
 END LOOP;
 RETURN expired_count;
END $$;

CREATE OR REPLACE FUNCTION public.leave_course_waitlist(p_entry_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE;
BEGIN
 PERFORM 1 FROM public.classes locked_course JOIN public.course_waitlist_entries w ON w.class_id=locked_course.id
 WHERE w.id=p_entry_id AND w.parent_id=auth.uid() FOR UPDATE OF locked_course;
 IF NOT FOUND THEN RAISE EXCEPTION 'Waitlist entry unavailable'; END IF;
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id AND parent_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR e.status NOT IN ('waiting','offered') THEN RETURN; END IF;
 UPDATE public.course_waitlist_entries SET status='removed',updated_at=now() WHERE id=e.id;
 PERFORM public.course_waitlist_reindex(e.class_id);
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'parent_removed',to_jsonb(e),jsonb_build_object('status','removed'));
 PERFORM public.course_waitlist_offer_next(e.class_id);
END $$;

CREATE OR REPLACE FUNCTION public.decline_course_waitlist_offer(p_entry_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE;
BEGIN
 PERFORM 1 FROM public.classes locked_course JOIN public.course_waitlist_entries w ON w.class_id=locked_course.id
 WHERE w.id=p_entry_id AND w.parent_id=auth.uid() FOR UPDATE OF locked_course;
 IF NOT FOUND THEN RAISE EXCEPTION 'Waitlist entry unavailable'; END IF;
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id AND parent_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR e.status<>'offered' THEN RETURN; END IF;
 UPDATE public.course_waitlist_entries SET status='declined',updated_at=now() WHERE id=e.id;
 PERFORM public.course_waitlist_reindex(e.class_id);
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'offer_declined',to_jsonb(e),jsonb_build_object('status','declined'));
 PERFORM public.course_waitlist_offer_next(e.class_id);
END $$;

CREATE OR REPLACE FUNCTION public.manage_course_waitlist(p_entry_id uuid,p_action text,p_position integer DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE; old_entry jsonb; current_position integer;
BEGIN
 PERFORM 1 FROM public.classes locked_course JOIN public.course_waitlist_entries w ON w.class_id=locked_course.id
 WHERE w.id=p_entry_id AND locked_course.instructor_id=auth.uid() FOR UPDATE OF locked_course;
 IF NOT FOUND THEN RAISE EXCEPTION 'Waitlist entry unavailable'; END IF;
 SELECT w.* INTO e FROM public.course_waitlist_entries w JOIN public.classes c ON c.id=w.class_id WHERE w.id=p_entry_id AND c.instructor_id=auth.uid() FOR UPDATE OF w;
 IF NOT FOUND OR e.status NOT IN ('waiting','offered') THEN RAISE EXCEPTION 'Waitlist entry not found'; END IF;
 old_entry:=to_jsonb(e);
 IF p_action='remove' THEN UPDATE public.course_waitlist_entries SET status='removed',updated_at=now() WHERE id=e.id;
 ELSIF p_action='promote' AND e.status='waiting' THEN
  UPDATE public.course_waitlist_entries SET status='waiting',position=1,offered_at=NULL,offer_expires_at=NULL WHERE id=e.id;
  UPDATE public.course_waitlist_entries SET position=position+1 WHERE class_id=e.class_id AND status='waiting' AND id<>e.id;
  PERFORM public.course_waitlist_offer_next(e.class_id);
 ELSIF p_action='reorder' THEN
  IF e.status<>'waiting' OR p_position IS NULL OR p_position<1 THEN RAISE EXCEPTION 'Choose a valid waitlist position'; END IF;
  SELECT position INTO current_position FROM public.course_waitlist_entries WHERE id=e.id;
  SELECT count(*) INTO current_position FROM public.course_waitlist_entries WHERE class_id=e.class_id AND status='waiting';
  IF p_position>current_position THEN RAISE EXCEPTION 'Position must be between 1 and %',current_position; END IF;
  SELECT position INTO current_position FROM public.course_waitlist_entries WHERE id=e.id;
  IF p_position<current_position THEN
   UPDATE public.course_waitlist_entries SET position=position+1 WHERE class_id=e.class_id AND status='waiting' AND position>=p_position AND position<current_position;
  ELSIF p_position>current_position THEN
   UPDATE public.course_waitlist_entries SET position=position-1 WHERE class_id=e.class_id AND status='waiting' AND position>current_position AND position<=p_position;
  END IF;
  UPDATE public.course_waitlist_entries SET position=p_position,updated_at=now() WHERE id=e.id;
 ELSE RAISE EXCEPTION 'Unknown waitlist action'; END IF;
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id;
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'instructor_'||p_action,old_entry,to_jsonb(e));
 IF p_action='remove' THEN PERFORM public.course_waitlist_offer_next(e.class_id); END IF;
 PERFORM public.course_waitlist_reindex(e.class_id);
END $$;

CREATE OR REPLACE FUNCTION public.accept_course_waitlist_offer(p_entry_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE; c public.classes%ROWTYPE; eid uuid;
BEGIN
 PERFORM 1 FROM public.classes locked_course JOIN public.course_waitlist_entries w ON w.class_id=locked_course.id
 WHERE w.id=p_entry_id AND w.parent_id=auth.uid() FOR UPDATE OF locked_course;
 IF NOT FOUND THEN RAISE EXCEPTION 'Waitlist entry unavailable'; END IF;
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id AND parent_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Offer not found'; END IF;
 IF NOT public.auth_user_is_parent_of_child(e.child_id) THEN RAISE EXCEPTION 'Student unavailable'; END IF;
 IF e.status='accepted' THEN SELECT id INTO eid FROM public.child_instructor_relationships WHERE class_id=e.class_id AND child_id=e.child_id; RETURN jsonb_build_object('enrollment_id',eid,'class_id',e.class_id,'child_id',e.child_id,'already_accepted',true); END IF;
 IF e.status<>'offered' OR e.offer_expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'OFFER_EXPIRED'; END IF;
 SELECT * INTO c FROM public.classes WHERE id=e.class_id FOR UPDATE;
 IF c.status IN ('cancelled','completed','draft') THEN RAISE EXCEPTION 'Course is not accepting bookings'; END IF;
 IF c.booking_closes_at IS NOT NULL AND now()>=c.booking_closes_at THEN RAISE EXCEPTION 'Booking is closed'; END IF;
 IF e.booking_id IS NOT NULL THEN
   -- The parent confirms interest. Keep both holds until instructor review or expiry.
   UPDATE public.booking_requests SET status='pending_review',updated_at=now()
    WHERE id=e.booking_id AND parent_user_id=auth.uid() AND status='waitlisted';
   IF FOUND THEN
     INSERT INTO public.notifications(booking_request_id,user_id,role,type,title,body,metadata,dedupe)
     SELECT b.id,c.instructor_id,'instructor','request','Waitlist offer accepted',b.swimmer_name||' · '||c.name,
       jsonb_build_object('booking',b.id),e.id||':review' FROM public.booking_requests b WHERE b.id=e.booking_id
     ON CONFLICT DO NOTHING;
   END IF;
   IF NOT EXISTS(SELECT FROM public.booking_requests WHERE id=e.booking_id AND status='pending_review' AND parent_user_id=auth.uid())
    THEN RAISE EXCEPTION 'Booking no longer available'; END IF;
   RETURN jsonb_build_object('booking_id',e.booking_id,'class_id',e.class_id,'child_id',e.child_id);
 END IF;
 UPDATE public.course_waitlist_entries SET status='accepted',updated_at=now() WHERE id=e.id;
 PERFORM public.course_waitlist_reindex(e.class_id);
 INSERT INTO public.child_instructor_relationships(child_id,instructor_id,class_id,status)
  VALUES(e.child_id,c.instructor_id,c.id,'active')
  ON CONFLICT(child_id,class_id) WHERE class_id IS NOT NULL DO UPDATE SET status='active'
  RETURNING id INTO eid;
 INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
  SELECT e.parent_id,e.class_id,e.id,'booking_confirmed',coalesce(preferred_locale,'en'),jsonb_build_object('course_name',c.name,'child_id',e.child_id) FROM public.profiles WHERE id=e.parent_id;
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'offer_accepted',to_jsonb(e),jsonb_build_object('status','accepted'));
 RETURN jsonb_build_object('enrollment_id',eid,'class_id',e.class_id,'child_id',e.child_id,'already_accepted',false);
END $$;

create or replace function public.discover_booking_courses() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'name',c.name,'description',l.description,'format',c.session_format,
 'instructorId',p.id,'instructor',p.full_name,'about',page.bio,'headline',page.headline,'level',c.level,
 'minutes',c.slot_interval_minutes,'price',c.price,'timezone',c.timezone,'location',c.location,
 'start_date',min(r.effective_from),'end_date',case when bool_and(r.effective_until is not null) then max(r.effective_until) end,
 'duration_weeks',case when bool_and(r.effective_until is not null) then (max(r.effective_until)-min(r.effective_from))/7+1 end,
 'slots',jsonb_agg(jsonb_build_object('id',r.id,'day',r.day_of_week,'start',t::time,
 'end',(t+make_interval(mins=>c.slot_interval_minutes))::time,'from',r.effective_from,'until',r.effective_until,
 'waitlist',c.waitlist_enabled,'capacity',r.max_students,'available_spots',seats.n,
 'duration_weeks',(r.effective_until-r.effective_from)/7+1,'facilityId',r.facility_id,'venue',coalesce(f.name,c.location),'address',concat_ws(', ',f.address,f.city),
 'notes',coalesce(nullif(f.access_notes,''),f.notes),'pool_type',f.pool_type,'city',f.city,'access_notes',f.access_notes,'format',c.session_format,'lat',f.lat,'lng',f.lng,'remaining',seats.n) order by r.day_of_week,t))
 from public.classes c join public.profiles p on p.id=c.instructor_id
 join public.instructor_public_pages page on page.instructor_id=p.id and page.published
 join public.public_course_listings l on l.class_id=c.id
 join public.class_schedule_rules r on r.class_id=c.id and r.is_public
 left join public.instructor_locations f on f.id=coalesce(r.facility_id,c.facility_id) and f.instructor_id=p.id and f.is_public
 cross join lateral generate_series(date '2000-01-01'+r.start_time,date '2000-01-01'+r.end_time-make_interval(mins=>c.slot_interval_minutes),make_interval(mins=>c.slot_interval_minutes)) t
 cross join lateral (select public.booking_places(c.id,r.day_of_week,t::time) n) seats
 where auth.uid() is not null and (seats.n>0 or c.waitlist_enabled) and c.is_public and c.status='open' and c.slot_interval_minutes is not null
 and (coalesce(r.facility_id,c.facility_id) is null or f.id is not null)
 and public.booking_has_session(r,t::time,c.timezone)
 and (c.booking_opens_at is null or now()>=c.booking_opens_at) and (c.booking_closes_at is null or now()<c.booking_closes_at)
 and (c.currency='USD' or c.currency is null) and c.price is not null and c.price between 0 and 99999999.99 and c.price=round(c.price,2)
 group by c.id,p.id,page.bio,page.headline,l.description
$$;
-- One active queue position per student/course, with the exact requested Session.
create function public.queue_full_booking(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.booking_requests; c public.classes; e public.course_waitlist_entries;
begin
 select * into strict b from public.booking_requests where id=p_id for update;
 if b.status<>'pending_review' or b.payment_status<>'unpaid' then return; end if;
 select * into strict c from public.classes where id=b.course_id for update;
 if c.waitlist_enabled and b.swimmer_id is not null and b.parent_user_id is not null and
    not exists(select from public.child_instructor_relationships where class_id=c.id and child_id=b.swimmer_id and status in ('active','pending')) then
   insert into public.course_waitlist_entries(class_id,parent_id,child_id,request_id,booking_id,position)
   select c.id,b.parent_user_id,b.swimmer_id,gen_random_uuid(),b.id,1+count(*)::int
    from public.course_waitlist_entries where class_id=c.id and status='waiting'
   on conflict do nothing returning * into e;
 end if;
 if e.id is not null then
   update public.booking_requests set status='waitlisted',updated_at=now() where id=b.id;
   insert into public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
    select b.parent_user_id,c.id,e.id,'waitlist_joined',coalesce(preferred_locale,'en'),
      jsonb_build_object('course_name',c.name,'position',e.position) from public.profiles where id=b.parent_user_id;
 else
   update public.booking_requests set status='declined',updated_at=now(),instructor_note='This place was filled.'
    where id=b.id;
 end if;
end $$;
revoke all on function public.queue_full_booking(uuid) from public,anon,authenticated;

create function public.close_waitlist_booking() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.booking_id is not null and new.status in ('expired','removed','declined') then
   update public.booking_requests set status='declined',updated_at=now()
    where id=new.booking_id and status in ('pending_review','waitlisted');
 end if;
 return new;
end $$;
revoke all on function public.close_waitlist_booking() from public,anon,authenticated;
create trigger close_waitlist_booking after update of status on public.course_waitlist_entries
 for each row execute function public.close_waitlist_booking();

-- Refill after moves and removals, once all the schedule writes are visible.
create function public.refill_session_queue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.course_waitlist_entries where class_id=old.class_id and status='waiting') then
   perform public.course_waitlist_offer_next(old.class_id);
 end if;
 return null;
end $$;
revoke all on function public.refill_session_queue() from public,anon,authenticated;
create constraint trigger refill_session_queue after delete or update on public.class_slot_assignments
 deferrable initially deferred for each row execute function public.refill_session_queue();

create or replace function public.request_course_booking(
 p_course uuid,p_rule uuid,p_time time,p_student uuid,p_expected_price numeric,p_accepted boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.classes; r public.class_schedule_rules; existing public.booking_requests;
 email_address text; account_name text;
begin
 if auth.uid() is null or p_accepted is not true or p_time is null or p_student is null or
    not public.auth_user_is_parent_of_child(p_student) then raise exception 'Choose your student and accept the booking policy.'; end if;
 select u.email,coalesce(nullif(btrim(p.full_name),''),split_part(u.email,'@',1)) into email_address,account_name from auth.users u join public.profiles p on p.id=u.id
 where u.id=auth.uid() and p.role='parent';
 if email_address is null then raise exception 'Sign in as a parent.'; end if;
 select * into c from public.classes where id=p_course and is_public for update;
 if not found then raise exception 'This course is no longer available.'; end if;
 select * into existing from public.booking_requests where parent_user_id=auth.uid() and course_id=c.id
 and swimmer_id=p_student and slot_id=p_rule and slot_start_time=p_time
 and status in ('waitlisted','pending_review','approved','enrolled') and payment_status<>'refunded' limit 1;
 if found then return jsonb_build_object('id',existing.id,'status',existing.status); end if;
 if c.price is null or c.price is distinct from p_expected_price or coalesce(c.currency,'USD')<>'USD' then
   raise exception 'Pricing changed. Review the course again.';
 end if;
 select * into r from public.class_schedule_rules where id=p_rule and class_id=c.id and is_public for update;
 if not found then raise exception 'The schedule changed. Choose a new time.'; end if;

 perform public.course_waitlist_offer_next(c.id);
 if exists(select from public.course_waitlist_entries where class_id=c.id and child_id=p_student and status in ('waiting','offered')) then
   raise exception 'This student is already on the course waitlist. Open My waitlists first.';
 end if;
 if not exists(select from public.children ch where ch.id=p_student and
   (c.age_min is null or date_part('year',age((now() at time zone c.timezone)::date,ch.date_of_birth))>=c.age_min)
   and (c.age_max is null or date_part('year',age((now() at time zone c.timezone)::date,ch.date_of_birth))<=c.age_max))
 then raise exception 'Student does not meet the course age range.'; end if;
 -- Use the same identity, consent, window and schedule validation triggers as legacy inserts.
 insert into public.booking_requests(instructor_id,parent_user_id,parent_name,parent_email,booking_permission_granted,
   swimmer_id,swimmer_name,course_id,slot_id,facility_id,slot_start_time,day_of_week,waivers_acknowledged)
 values(c.instructor_id,auth.uid(),account_name,email_address,true,p_student,'Student',c.id,r.id,r.facility_id,
   p_time,r.day_of_week,jsonb_build_object('booking_policy_v1',true)) returning * into existing;
 if coalesce(public.booking_places(c.id,r.day_of_week,p_time),0)=0 then
   if not c.waitlist_enabled then raise exception 'This Session just filled. Choose another time.'; end if;
   perform public.queue_full_booking(existing.id);
   existing.status:='waitlisted';
 end if;
 return jsonb_build_object('id',existing.id,'status',existing.status);
end $$;

-- Use the existing closed state and notification trigger. Keep the request history.
create or replace function public.review_booking_request(
 p_request_id uuid,p_action text,p_instructor_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  b public.booking_requests;
  alt record; offer public.course_waitlist_entries;
  reviewer uuid := auth.uid();
begin
  if reviewer is null or p_action is null or p_action not in ('approve','decline') then
    raise exception 'Invalid booking decision.';
  end if;

  -- Lock the course before either competing request, matching the booking
  -- creation lock order. Concurrent approvals then recheck the pending state.
  perform 1 from public.classes c join public.booking_requests r on r.course_id=c.id
    where r.id=p_request_id and r.instructor_id=reviewer and c.instructor_id=reviewer
      and r.status='pending_review' for update of c;
  if not found then raise exception 'This request is no longer pending. Refresh bookings or check the waitlist.'; end if;
  select * into strict b from public.booking_requests where id=p_request_id and status='pending_review' for update;
  select * into offer from public.course_waitlist_entries where booking_id=b.id and status='offered' for update;
  if found then
    if p_action='approve' and offer.offer_expires_at<=clock_timestamp() then raise exception 'This offer expired. Refresh the waitlist.'; end if;
    if p_action='approve' then
      update public.course_waitlist_entries set status='accepted',updated_at=now() where id=offer.id;
    end if;
  elsif p_action='approve' then
    perform public.course_waitlist_offer_next(b.course_id);
    if coalesce(public.booking_places(b.course_id,b.day_of_week,b.slot_start_time),0)=0 then
      perform public.queue_full_booking(b.id);
      return (select jsonb_build_object('id',id,'status',status) from public.booking_requests where id=b.id);
    end if;
  end if;

  update public.booking_requests
    set status=case p_action when 'approve' then 'approved' else 'declined' end,
        instructor_note=p_instructor_note, updated_at=now()
    where id=p_request_id and instructor_id=reviewer and status='pending_review'
    returning * into b;
  if not found then raise exception 'This request is no longer available. Refresh bookings.'; end if;

  -- The reservation and terms checks above must succeed before closing alternatives.
  if b.status='approved' and b.swimmer_id is not null then
    update public.booking_requests
      set status='declined', updated_at=now(),
          instructor_note=coalesce(instructor_note,'Automatically closed because another time was accepted for this student and course.')
      where instructor_id=reviewer and course_id=b.course_id and swimmer_id=b.swimmer_id
        and id<>b.id and status='pending_review' and payment_status='unpaid';
    update public.course_waitlist_entries set status='removed',updated_at=now()
      where class_id=b.course_id and child_id=b.swimmer_id and status in ('waiting','offered');
    perform public.course_waitlist_reindex(b.course_id);
    -- When this approval fills the course or Session, retire competing requests in FIFO order.
    for alt in select r.id from public.booking_requests r
      where r.course_id=b.course_id and r.status='pending_review' and r.payment_status='unpaid'
        and not exists(select from public.course_waitlist_entries w where w.booking_id=r.id and w.status='offered')
        and public.booking_places(r.course_id,r.day_of_week,r.slot_start_time)=0
      order by r.created_at,r.id for update
    loop
      perform public.queue_full_booking(alt.id);
    end loop;
  elsif offer.id is not null then
    update public.course_waitlist_entries set status='declined',updated_at=now() where id=offer.id;
  end if;
  perform public.course_waitlist_offer_next(b.course_id);
  return jsonb_build_object('id',b.id,'status',b.status);
end $$;
revoke all on function public.review_booking_request(uuid,text,text) from public,anon;
grant execute on function public.review_booking_request(uuid,text,text) to authenticated;


CREATE OR REPLACE FUNCTION public.get_my_course_waitlist_v2() RETURNS TABLE(
 id uuid,class_id uuid,child_id uuid,child_name text,course_name text,instructor_name text,location text,status text,"position" bigint,offer_expires_at timestamptz,created_at timestamptz,booking_id uuid,day_of_week smallint,slot_start_time time,timezone text,requested boolean
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT e.id,e.class_id,e.child_id,ch.first_name||' '||ch.last_name,c.name,p.full_name,c.location,e.status,
  e.position::bigint,
  e.offer_expires_at,e.created_at,e.booking_id,b.day_of_week,b.slot_start_time,c.timezone,b.status='pending_review'
 FROM public.course_waitlist_entries e LEFT JOIN public.booking_requests b ON b.id=e.booking_id JOIN public.children ch ON ch.id=e.child_id JOIN public.classes c ON c.id=e.class_id JOIN public.profiles p ON p.id=c.instructor_id
 WHERE e.parent_id=auth.uid() AND e.status IN ('waiting','offered') ORDER BY e.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.get_my_course_waitlist_v2() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_course_waitlist_v2() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_course_waitlist_v2(p_class_id uuid) RETURNS TABLE(
 id uuid,parent_id uuid,child_id uuid,child_name text,parent_name text,status text,"position" bigint,offered_at timestamptz,offer_expires_at timestamptz,created_at timestamptz,booking_id uuid,day_of_week smallint,slot_start_time time,timezone text,requested boolean
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT e.id,e.parent_id,e.child_id,ch.first_name||' '||ch.last_name,pp.full_name,e.status,
  e.position::bigint,
  e.offered_at,e.offer_expires_at,e.created_at,e.booking_id,b.day_of_week,b.slot_start_time,c.timezone,b.status='pending_review'
 FROM public.course_waitlist_entries e LEFT JOIN public.booking_requests b ON b.id=e.booking_id JOIN public.classes c ON c.id=e.class_id JOIN public.children ch ON ch.id=e.child_id JOIN public.profiles pp ON pp.id=e.parent_id
 WHERE e.class_id=p_class_id AND c.instructor_id=auth.uid() AND e.status IN ('waiting','offered') ORDER BY e.position NULLS FIRST,e.created_at,e.id;
$$;
REVOKE ALL ON FUNCTION public.get_course_waitlist_v2(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_course_waitlist_v2(uuid) TO authenticated;



-- Also protect the queue when an instructor increases a Session limit or moves a student.
-- Expiration stays idempotent if the existing reminder worker runs at the same time.
create extension if not exists pg_cron;
select cron.schedule('splashpass-waitlist-expiry','* * * * *',
  $job$select public.course_waitlist_expire_offers();
       select public.course_waitlist_offer_next(q.class_id)
       from (select distinct class_id from public.course_waitlist_entries
        where status='waiting' and booking_id is not null order by class_id) q;$job$);
