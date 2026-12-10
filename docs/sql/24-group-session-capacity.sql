-- After 23. Rule-owned capacity; legacy rules remain one-on-one. Re-runnable.
BEGIN;
ALTER TABLE public.class_schedule_rules ADD COLUMN IF NOT EXISTS max_students integer NOT NULL DEFAULT 1 CHECK (max_students BETWEEN 1 AND 100);
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_slot_interval_minutes_check;
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_slot_interval_minutes_valid;
ALTER TABLE public.classes ADD CONSTRAINT classes_slot_interval_minutes_check CHECK (slot_interval_minutes IS NULL OR (slot_interval_minutes BETWEEN 5 AND 60 AND slot_interval_minutes % 5 = 0));
DROP INDEX IF EXISTS public.class_slot_assignments_cell_unique;

-- Every writer (RPC and direct instructor write) shares these locks and checks.
CREATE OR REPLACE FUNCTION public.validate_session_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; r public.class_schedule_rules%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.classes WHERE id=NEW.class_id FOR UPDATE;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.child_id::text, 24));
  SELECT * INTO r FROM public.class_schedule_rules WHERE class_id=c.id AND day_of_week=NEW.day_of_week LIMIT 1;
  IF r.id IS NULL OR c.slot_interval_minutes IS NULL OR NEW.slot_start_time < r.start_time
    OR NEW.slot_start_time + make_interval(mins=>c.slot_interval_minutes) > r.end_time
    OR mod(extract(epoch FROM (NEW.slot_start_time-r.start_time))::int,c.slot_interval_minutes*60)<>0 THEN
    RAISE EXCEPTION 'Choose a full Session inside the availability window';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.child_instructor_relationships WHERE class_id=c.id AND child_id=NEW.child_id AND status IN ('active','pending')) THEN
    RAISE EXCEPTION 'Student is not enrolled in this Course';
  END IF;
  IF (SELECT count(*) FROM public.class_slot_assignments a JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending')
    WHERE a.class_id=c.id AND a.day_of_week=NEW.day_of_week AND a.slot_start_time=NEW.slot_start_time AND a.child_id<>NEW.child_id) >= r.max_students THEN
    RAISE EXCEPTION 'This Session is full. No changes were saved.';
  END IF;
  -- Different timezones require a dated scheduling model; reject rather than miss a conflict.
  IF EXISTS (SELECT 1 FROM public.class_slot_assignments a JOIN public.classes other ON other.id=a.class_id
    JOIN public.class_schedule_rules rr ON rr.class_id=a.class_id AND rr.day_of_week=a.day_of_week
    JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending')
    WHERE a.child_id=NEW.child_id AND a.class_id<>c.id
      AND daterange(r.effective_from,r.effective_until,'[]') && daterange(rr.effective_from,rr.effective_until,'[]')
      AND (other.timezone<>c.timezone OR (a.day_of_week=NEW.day_of_week
        AND a.slot_start_time < NEW.slot_start_time+make_interval(mins=>c.slot_interval_minutes)
        AND NEW.slot_start_time < a.slot_start_time+make_interval(mins=>other.slot_interval_minutes)))) THEN
    RAISE EXCEPTION 'Student has a conflicting Session or a Course in another timezone. Ask the instructor to review the schedule.';
  END IF;
  -- One-off changes must not move assigned Sessions past the window or into another Course.
  IF EXISTS(SELECT 1 FROM public.class_schedule_exceptions x WHERE x.class_id=c.id AND NOT x.is_cancelled AND extract(isodow FROM x.exception_date)=NEW.day_of_week
    AND x.override_start_time IS NOT NULL AND NEW.slot_start_time+(x.override_start_time-r.start_time)+make_interval(mins=>c.slot_interval_minutes)>x.override_end_time) THEN
    RAISE EXCEPTION 'A date change would create a partial Session'; END IF;
  IF EXISTS(
    SELECT 1 FROM public.class_slot_assignments a
    JOIN public.classes other ON other.id=a.class_id
    JOIN public.class_schedule_rules rr ON rr.class_id=other.id AND rr.day_of_week=a.day_of_week
    JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending')
    JOIN (SELECT exception_date FROM public.class_schedule_exceptions) dates ON extract(isodow FROM dates.exception_date)=NEW.day_of_week
    LEFT JOIN public.class_schedule_exceptions x ON x.class_id=c.id AND x.exception_date=dates.exception_date
    LEFT JOIN public.class_schedule_exceptions xx ON xx.class_id=other.id AND xx.exception_date=dates.exception_date
    WHERE a.child_id=NEW.child_id AND a.class_id<>c.id AND a.day_of_week=NEW.day_of_week
    AND dates.exception_date>=greatest(r.effective_from,rr.effective_from)
    AND (r.effective_until IS NULL OR dates.exception_date<=r.effective_until) AND (rr.effective_until IS NULL OR dates.exception_date<=rr.effective_until)
    AND NOT coalesce(x.is_cancelled,false) AND NOT coalesce(xx.is_cancelled,false)
    AND NEW.slot_start_time+coalesce(x.override_start_time-r.start_time,interval '0') < a.slot_start_time+coalesce(xx.override_start_time-rr.start_time,interval '0')+make_interval(mins=>other.slot_interval_minutes)
    AND a.slot_start_time+coalesce(xx.override_start_time-rr.start_time,interval '0') < NEW.slot_start_time+coalesce(x.override_start_time-r.start_time,interval '0')+make_interval(mins=>c.slot_interval_minutes)
  ) THEN RAISE EXCEPTION 'A date change conflicts with another assigned Session'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_session_assignment ON public.class_slot_assignments;
CREATE TRIGGER validate_session_assignment BEFORE INSERT OR UPDATE ON public.class_slot_assignments FOR EACH ROW EXECUTE FUNCTION public.validate_session_assignment();

CREATE OR REPLACE FUNCTION public.apply_class_schedule_rules(p_class_id uuid,p_schedule jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE ds int[]; st time; en time; mins int; d int; cap int; c public.classes%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.classes WHERE id=p_class_id FOR UPDATE;
  IF c.instructor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Course not found'; END IF;
  SELECT array_agg(value::int) INTO ds FROM jsonb_array_elements_text(p_schedule->'days_of_week');
  IF cardinality(ds)<>(SELECT count(DISTINCT value) FROM unnest(ds) value) THEN RAISE EXCEPTION 'Select each weekday once'; END IF;
  st:=(p_schedule->>'start_time')::time; en:=(p_schedule->>'end_time')::time;
  mins:=(p_schedule->>'slot_interval_minutes')::int;
  IF coalesce(cardinality(ds),0)=0 OR st IS NULL OR en IS NULL OR en<=st
    OR (p_schedule->>'effective_until')::date < (p_schedule->>'effective_from')::date THEN RAISE EXCEPTION 'Enter valid days, dates and availability'; END IF;
  IF mins IS NOT NULL AND (mins<5 OR mins>60 OR mins%5<>0 OR st+make_interval(mins=>mins)>en) THEN RAISE EXCEPTION 'Session duration must be 5–60 minutes in five-minute increments and fit the window'; END IF;
  -- Refuse edits that would discard assignments, including changed duration or timezone.
  IF EXISTS (SELECT 1 FROM public.class_slot_assignments a WHERE a.class_id=c.id AND
    (mins IS DISTINCT FROM c.slot_interval_minutes OR NOT a.day_of_week=ANY(ds) OR a.slot_start_time<st OR mins IS NULL
    OR a.slot_start_time+make_interval(mins=>mins)>en OR mod(extract(epoch FROM(a.slot_start_time-st))::int,mins*60)<>0)) THEN
    RAISE EXCEPTION 'Remove affected Session assignments before changing this schedule'; END IF;
  DELETE FROM public.class_schedule_rules WHERE class_id=c.id;
  FOREACH d IN ARRAY ds LOOP
    cap:=coalesce((p_schedule->'capacity_by_day'->>d::text)::int,1);
    IF d<1 OR d>7 OR cap<1 OR cap>100 THEN RAISE EXCEPTION 'Choose valid weekdays and Session capacity (1–100)'; END IF;
    IF EXISTS (SELECT 1 FROM public.class_slot_assignments a JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending') WHERE a.class_id=c.id AND a.day_of_week=d GROUP BY a.slot_start_time HAVING count(*)>cap) THEN RAISE EXCEPTION 'Capacity is below an existing Session enrollment'; END IF;
    IF mins IS NOT NULL AND c.max_capacity > floor(extract(epoch FROM(en-st))/60/mins)*cap THEN RAISE EXCEPTION 'Course enrollment exceeds available Session places'; END IF;
    INSERT INTO public.class_schedule_rules(class_id,day_of_week,start_time,end_time,location_detail,effective_from,effective_until,max_students)
    VALUES(c.id,d,st,en,nullif(btrim(p_schedule->>'location_detail'),''),coalesce((p_schedule->>'effective_from')::date,(now() AT TIME ZONE c.timezone)::date),(p_schedule->>'effective_until')::date,cap);
  END LOOP;
  UPDATE public.classes SET slot_interval_minutes=mins,schedule_details=public.format_schedule_details_summary(ds,st,en) WHERE id=c.id;
  -- Recheck cross-Course conflicts after schedule edits. All changes roll back on failure.
  UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=c.id;
END $$;
REVOKE ALL ON FUNCTION public.apply_class_schedule_rules(uuid,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.class_slot_availability(p_class_code text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('day',r.day_of_week,'start',tick::time,'duration',c.slot_interval_minutes,'capacity',r.max_students,
 'remaining',greatest(0,r.max_students-(SELECT count(*) FROM public.class_slot_assignments a JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending') WHERE a.class_id=c.id AND a.day_of_week=r.day_of_week AND a.slot_start_time=tick::time))) ORDER BY tick,r.day_of_week),'[]'::jsonb)
 FROM public.classes c JOIN public.class_schedule_rules r ON r.class_id=c.id
 CROSS JOIN LATERAL generate_series(date '2000-01-01'+r.start_time,date '2000-01-01'+r.end_time-make_interval(mins=>c.slot_interval_minutes),make_interval(mins=>c.slot_interval_minutes)) tick
 WHERE c.class_code=upper(btrim(p_class_code)) AND c.slot_interval_minutes IS NOT NULL
 AND (r.effective_until IS NULL OR r.effective_until >= (now() AT TIME ZONE c.timezone)::date);
$$;
REVOKE ALL ON FUNCTION public.class_slot_availability(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.class_slot_availability(text) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.class_slot_open_days(p_class_code text,p_slot_start time) RETURNS integer[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT array(SELECT (v->>'day')::int FROM jsonb_array_elements(public.class_slot_availability(p_class_code)) v WHERE (v->>'start')::time=p_slot_start AND (v->>'remaining')::int>0 ORDER BY (v->>'day')::int);
$$;
CREATE OR REPLACE FUNCTION public.enroll_with_slot(
  p_request_id uuid, p_class_code text, p_child_id uuid DEFAULT NULL,
  p_child jsonb DEFAULT NULL, p_slot_start time DEFAULT NULL, p_days integer[] DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $$
DECLARE c public.classes%ROWTYPE; child uuid := p_child_id; d integer;
  payload jsonb := jsonb_build_array(p_class_code,p_child_id,p_child,p_slot_start,p_days);
  prior public.enrollment_requests%ROWTYPE; result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='parent') THEN
    RAISE EXCEPTION 'Sign in with your parent account';
  END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'Request id is required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_request_id::text, 0));
  SELECT * INTO prior FROM public.enrollment_requests WHERE parent_id=auth.uid() AND request_id=p_request_id;
  IF FOUND THEN
    IF prior.payload <> payload THEN RAISE EXCEPTION 'Enrollment request changed; start a new request'; END IF;
    RETURN prior.result;
  END IF;
  SELECT * INTO c FROM public.classes WHERE class_code=upper(btrim(p_class_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class code not found'; END IF;
  IF (p_child_id IS NULL) = (p_child IS NULL) THEN RAISE EXCEPTION 'Choose one swimmer'; END IF;
  IF child IS NOT NULL AND NOT public.auth_user_is_parent_of_child(child) THEN
    RAISE EXCEPTION 'This swimmer is not linked to your account';
  END IF;
  IF p_slot_start IS NOT NULL THEN
    IF coalesce(cardinality(p_days),0)=0 THEN RAISE EXCEPTION 'Select the lesson weekdays'; END IF;
    FOREACH d IN ARRAY p_days LOOP
      IF NOT EXISTS (SELECT 1 FROM public.class_slot_valid_days(c.id,p_slot_start) valid WHERE valid=d) THEN
        RAISE EXCEPTION 'This lesson time is no longer available';
      END IF;
      IF EXISTS (SELECT 1 FROM public.class_slot_assignments a WHERE a.class_id=c.id AND a.day_of_week=d AND a.child_id=child AND a.slot_start_time<>p_slot_start) THEN
        RAISE EXCEPTION 'Student already has another Session that day'; END IF;
    END LOOP;
  ELSIF coalesce(cardinality(p_days),0)>0 THEN RAISE EXCEPTION 'Lesson time is required';
  END IF;
  IF child IS NULL THEN
    child := public.create_child_for_parent(btrim(p_child->>'firstName'),btrim(p_child->>'lastName'),
      (p_child->>'dateOfBirth')::date,nullif(btrim(p_child->>'notes'),''));
  END IF;
  INSERT INTO public.child_instructor_relationships(child_id,instructor_id,class_id,status)
    VALUES(child,c.instructor_id,c.id,'active')
    ON CONFLICT(child_id,class_id) WHERE class_id IS NOT NULL DO UPDATE SET status='active';
  IF p_slot_start IS NOT NULL THEN
    FOREACH d IN ARRAY p_days LOOP
      INSERT INTO public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time)
      VALUES(c.id,child,d,p_slot_start) ON CONFLICT DO NOTHING;
      IF NOT EXISTS (SELECT 1 FROM public.class_slot_assignments WHERE class_id=c.id AND child_id=child
        AND day_of_week=d AND slot_start_time=p_slot_start) THEN RAISE EXCEPTION 'Lesson time was taken; please retry'; END IF;
    END LOOP;
  END IF;
  result := jsonb_build_object('childId',child,'instructorId',c.instructor_id,'classId',c.id,
    'instructorName',(SELECT full_name FROM public.profiles WHERE id=c.instructor_id),
    'classLabel',c.name,'location',c.location,'scheduleDetails',c.schedule_details,'claimedDays',p_days);
  INSERT INTO public.enrollment_requests VALUES(auth.uid(),p_request_id,payload,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.enroll_with_slot(uuid,text,uuid,jsonb,time,integer[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.enroll_with_slot(uuid,text,uuid,jsonb,time,integer[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.assign_class_slot(p_class_id uuid,p_child_id uuid,p_day_of_week integer,p_slot_start time) RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 PERFORM 1 FROM public.classes WHERE id=p_class_id AND instructor_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 IF p_slot_start IS NULL THEN DELETE FROM public.class_slot_assignments WHERE class_id=p_class_id AND child_id=p_child_id AND day_of_week=p_day_of_week;
 ELSE INSERT INTO public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time) VALUES(p_class_id,p_child_id,p_day_of_week,p_slot_start)
 ON CONFLICT(class_id,child_id,day_of_week) DO UPDATE SET slot_start_time=excluded.slot_start_time; END IF;
 RETURN json_build_object('child_id',p_child_id);
END $$;
CREATE OR REPLACE FUNCTION public.claim_class_slot(p_class_code text,p_child_id uuid,p_slot_start time) RETURNS integer[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE cid uuid; d int; ds int[];
BEGIN
 IF NOT public.auth_user_is_parent_of_child(p_child_id) THEN RAISE EXCEPTION 'Student not found'; END IF;
 SELECT id INTO cid FROM public.classes WHERE class_code=upper(btrim(p_class_code)) FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.child_instructor_relationships WHERE class_id=cid AND child_id=p_child_id AND status IN ('active','pending')) THEN RAISE EXCEPTION 'Enrollment not found'; END IF;
 ds:=public.class_slot_open_days(p_class_code,p_slot_start);
 IF cardinality(ds)=0 THEN RAISE EXCEPTION 'This Session is full'; END IF;
 FOREACH d IN ARRAY ds LOOP
 INSERT INTO public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time) VALUES(cid,p_child_id,d,p_slot_start)
 ON CONFLICT(class_id,child_id,day_of_week) DO UPDATE SET slot_start_time=excluded.slot_start_time;
 END LOOP;
 RETURN ds;
END $$;
REVOKE ALL ON FUNCTION public.assign_class_slot(uuid,uuid,integer,time), public.claim_class_slot(text,uuid,time), public.class_slot_open_days(text,time) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assign_class_slot(uuid,uuid,integer,time), public.claim_class_slot(text,uuid,time), public.class_slot_open_days(text,time) TO authenticated;
-- Reactivating a legacy enrollment must also respect slot capacity.
CREATE OR REPLACE FUNCTION public.recheck_reactivated_sessions() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.status IN ('active','pending') AND OLD.status='inactive' THEN UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=NEW.class_id AND child_id=NEW.child_id; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS recheck_reactivated_sessions ON public.child_instructor_relationships;
CREATE TRIGGER recheck_reactivated_sessions AFTER UPDATE ON public.child_instructor_relationships FOR EACH ROW EXECUTE FUNCTION public.recheck_reactivated_sessions();
CREATE OR REPLACE FUNCTION public.get_public_instructor_page(p_instructor_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'instructor_id', p.id, 'name', p.full_name, 'headline', page.headline, 'bio', page.bio,
    'courses', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'description', listing.description,
        'class_code', c.class_code, 'location', c.location, 'timezone', c.timezone,
        'price', c.price, 'currency', c.currency, 'payment_terms', c.payment_terms_notes,
        'slot_minutes', c.slot_interval_minutes,
        'full', c.max_capacity IS NOT NULL AND c.max_capacity <= (
          SELECT count(*) FROM public.child_instructor_relationships cir
          WHERE cir.class_id = c.id AND cir.status IN ('active', 'pending')),
        'schedule', coalesce((
          SELECT jsonb_agg(jsonb_build_object('day', r.day_of_week, 'start', r.start_time,
            'end', r.end_time, 'from', r.effective_from, 'until', r.effective_until, 'capacity',r.max_students)
            ORDER BY r.day_of_week, r.start_time)
          FROM public.class_schedule_rules r WHERE r.class_id = c.id
            AND (r.effective_until IS NULL OR r.effective_until >= (now() AT TIME ZONE c.timezone)::date)
        ), '[]'::jsonb),
        'slots', coalesce((
          SELECT jsonb_agg(jsonb_build_object('start', slots.start_time, 'days', slots.days) ORDER BY slots.start_time)
          FROM (
            SELECT (v->>'start')::time AS start_time, array_agg((v->>'day')::int ORDER BY (v->>'day')::int) AS days
            FROM jsonb_array_elements(public.class_slot_availability(c.class_code)) v
            WHERE (v->>'remaining')::int>0 GROUP BY (v->>'start')::time
          ) slots
        ), '[]'::jsonb)
      ) ORDER BY c.name, c.id)
      FROM public.public_course_listings listing JOIN public.classes c ON c.id = listing.class_id
      WHERE c.instructor_id = p.id
    ), '[]'::jsonb)
  )
  FROM public.instructor_public_pages page JOIN public.profiles p ON p.id = page.instructor_id
  WHERE page.instructor_id = p_instructor_id AND page.published AND p.role = 'instructor';
$$;
REVOKE ALL ON FUNCTION public.get_public_instructor_page(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_instructor_page(uuid) TO anon, authenticated;
CREATE OR REPLACE FUNCTION public.recheck_session_date_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE cid uuid:=CASE WHEN TG_OP='DELETE' THEN OLD.class_id ELSE NEW.class_id END;
BEGIN
 PERFORM 1 FROM public.classes WHERE id=cid FOR UPDATE;
 UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=cid;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS recheck_session_date_change ON public.class_schedule_exceptions;
CREATE TRIGGER recheck_session_date_change AFTER INSERT OR UPDATE OR DELETE ON public.class_schedule_exceptions FOR EACH ROW EXECUTE FUNCTION public.recheck_session_date_change();
COMMENT ON TABLE public.class_slot_assignments IS 'One recurring Session assignment per student and weekly day; rule-owned maximum occupancy is enforced under a Course lock.';
-- Schedule rule writes go through the validating, owner-checked RPC.
REVOKE INSERT,UPDATE,DELETE ON public.class_schedule_rules FROM authenticated;
-- Trigger functions are internal implementation, not public RPC endpoints.
REVOKE ALL ON FUNCTION public.validate_session_assignment(), public.recheck_reactivated_sessions(), public.recheck_session_date_change() FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS class_slot_assignments_occupancy_idx ON public.class_slot_assignments(class_id,day_of_week,slot_start_time);
COMMIT;
