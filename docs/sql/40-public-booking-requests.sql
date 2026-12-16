-- Public course offerings and instructor-reviewed booking requests.
BEGIN;

ALTER TABLE public.instructor_locations
  ADD COLUMN IF NOT EXISTS neighborhood text,
  ADD COLUMN IF NOT EXISTS pool_type text,
  ADD COLUMN IF NOT EXISTS access_type text,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

ALTER TABLE public.instructor_locations
  DROP CONSTRAINT IF EXISTS instructor_locations_pool_type_check,
  ADD CONSTRAINT instructor_locations_pool_type_check CHECK (pool_type IS NULL OR pool_type IN ('indoor','outdoor')),
  DROP CONSTRAINT IF EXISTS instructor_locations_access_type_check,
  ADD CONSTRAINT instructor_locations_access_type_check CHECK (access_type IS NULL OR access_type IN ('public','private'));

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS facility_id uuid REFERENCES public.instructor_locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS session_format text NOT NULL DEFAULT 'Private',
  ADD COLUMN IF NOT EXISTS level text;
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_session_format_check;
ALTER TABLE public.classes ADD CONSTRAINT classes_session_format_check
  CHECK (session_format IN ('Private','Group','Semi-Private'));

ALTER TABLE public.class_schedule_rules
  ADD COLUMN IF NOT EXISTS facility_id uuid REFERENCES public.instructor_locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS classes_public_offerings_idx
  ON public.classes(instructor_id) WHERE is_public AND status = 'open';
CREATE INDEX IF NOT EXISTS class_rules_public_idx
  ON public.class_schedule_rules(class_id, day_of_week) WHERE is_public;

CREATE TABLE IF NOT EXISTS public.booking_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  parent_name text NOT NULL CHECK (char_length(btrim(parent_name)) BETWEEN 1 AND 120),
  parent_email text NOT NULL CHECK (char_length(btrim(parent_email)) BETWEEN 3 AND 320),
  parent_phone text CHECK (parent_phone IS NULL OR char_length(parent_phone) <= 40),
  sms_opt_in boolean NOT NULL DEFAULT false,
  booking_permission_granted boolean NOT NULL DEFAULT false,
  swimmer_id uuid REFERENCES public.children(id) ON DELETE SET NULL,
  swimmer_name text NOT NULL CHECK (char_length(btrim(swimmer_name)) BETWEEN 1 AND 120),
  swimmer_age smallint CHECK (swimmer_age IS NULL OR swimmer_age BETWEEN 0 AND 120),
  course_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  slot_id uuid NOT NULL REFERENCES public.class_schedule_rules(id) ON DELETE CASCADE,
  facility_id uuid REFERENCES public.instructor_locations(id) ON DELETE SET NULL,
  slot_start_time time NOT NULL,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  parent_note text CHECK (parent_note IS NULL OR char_length(parent_note) <= 2000),
  waivers_acknowledged jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review','approved','declined','enrolled')),
  payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid','pending_paypal','paid')),
  instructor_note text CHECK (instructor_note IS NULL OR char_length(instructor_note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_requests_parent_identity CHECK (
    parent_user_id IS NOT NULL OR (parent_email IS NOT NULL AND booking_permission_granted)
  )
);

CREATE INDEX IF NOT EXISTS booking_requests_instructor_status_idx
  ON public.booking_requests(instructor_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_requests_parent_idx
  ON public.booking_requests(parent_user_id, created_at DESC) WHERE parent_user_id IS NOT NULL;

ALTER TABLE public.booking_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.booking_requests TO authenticated;

DROP POLICY IF EXISTS booking_requests_parent_read ON public.booking_requests;
CREATE POLICY booking_requests_parent_read ON public.booking_requests
  FOR SELECT TO authenticated USING (parent_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS booking_requests_instructor_read ON public.booking_requests;
CREATE POLICY booking_requests_instructor_read ON public.booking_requests
  FOR SELECT TO authenticated USING (instructor_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.get_public_instructor_offerings(p_instructor_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
  SELECT jsonb_build_object(
    'facilities', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'address', f.address, 'neighborhood', f.neighborhood,
        'pool_type', f.pool_type, 'access_type', f.access_type, 'notes', f.notes
      ) ORDER BY f.name)
      FROM public.instructor_locations f WHERE f.instructor_id=p_instructor_id AND f.is_public
    ), '[]'::jsonb),
    'courses', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'course_type', coalesce(ct.name,c.course_type_name),
        'format', coalesce(c.session_format,'Private'), 'level', c.level,
        'duration_minutes', c.slot_interval_minutes, 'rate', c.price, 'currency', c.currency,
        'facility_id', c.facility_id, 'location', c.location,
        'slots', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'id', r.id, 'day', r.day_of_week, 'window_start', r.start_time,
            'window_end', r.end_time, 'start', tick::time,
            'duration_minutes', c.slot_interval_minutes, 'capacity', r.max_students,
            'remaining_spots', greatest(0, r.max_students - (
              SELECT count(*) FROM public.class_slot_assignments a
              JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending')
              WHERE a.class_id=c.id AND a.day_of_week=r.day_of_week AND a.slot_start_time=tick::time
            ))
          ) ORDER BY r.day_of_week, tick)
          FROM public.class_schedule_rules r
          CROSS JOIN LATERAL generate_series(
            date '2000-01-01' + r.start_time,
            date '2000-01-01' + r.end_time - make_interval(mins=>c.slot_interval_minutes),
            make_interval(mins=>c.slot_interval_minutes)
          ) tick
          WHERE r.class_id=c.id AND r.is_public AND c.slot_interval_minutes IS NOT NULL
            AND (r.effective_until IS NULL OR r.effective_until >= (now() AT TIME ZONE c.timezone)::date)
        ), '[]'::jsonb)
      ) ORDER BY c.name)
      FROM public.classes c
      LEFT JOIN public.course_types ct ON ct.id=c.course_type_id
      WHERE c.instructor_id=p_instructor_id AND c.is_public AND c.status='open'
        AND EXISTS (SELECT 1 FROM public.instructor_public_pages p WHERE p.instructor_id=c.instructor_id AND p.published)
        AND EXISTS (SELECT 1 FROM public.public_course_listings l WHERE l.class_id=c.id)
    ), '[]'::jsonb)
  )
  WHERE EXISTS (SELECT 1 FROM public.instructor_public_pages p WHERE p.instructor_id=p_instructor_id AND p.published);
$$;
REVOKE ALL ON FUNCTION public.get_public_instructor_offerings(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_instructor_offerings(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_booking_request(
  p_instructor_id uuid, p_course_id uuid, p_slot_id uuid, p_facility_id uuid,
  p_day_of_week integer, p_slot_start time, p_swimmer_id uuid, p_parent_name text,
  p_parent_email text, p_parent_phone text DEFAULT NULL, p_sms_opt_in boolean DEFAULT false,
  p_booking_permission_granted boolean DEFAULT false, p_swimmer_name text DEFAULT NULL,
  p_swimmer_age integer DEFAULT NULL, p_parent_note text DEFAULT NULL, p_waivers_acknowledged jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; r public.class_schedule_rules%ROWTYPE; remaining integer; created public.booking_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='parent') THEN
    RAISE EXCEPTION 'A parent account is required';
  END IF;
  IF NOT p_booking_permission_granted THEN RAISE EXCEPTION 'Confirm permission to submit this request'; END IF;
  IF p_sms_opt_in AND nullif(btrim(p_parent_phone),'') IS NULL THEN RAISE EXCEPTION 'Enter a phone number to opt in to SMS'; END IF;
  IF p_parent_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN RAISE EXCEPTION 'Enter a valid contact email'; END IF;
  IF auth.uid() IS NOT NULL AND (p_swimmer_id IS NULL OR NOT public.auth_user_is_parent_of_child(p_swimmer_id)) THEN
    RAISE EXCEPTION 'Choose a swimmer linked to your account';
  END IF;
  IF auth.uid() IS NULL AND (p_swimmer_id IS NOT NULL OR nullif(btrim(p_swimmer_name),'') IS NULL) THEN
    RAISE EXCEPTION 'Enter the swimmer name for a guest request';
  END IF;
  IF jsonb_typeof(coalesce(p_waivers_acknowledged,'{}'::jsonb)) <> 'object' THEN RAISE EXCEPTION 'Waiver acknowledgements are invalid'; END IF;
  SELECT * INTO c FROM public.classes
    WHERE id=p_course_id AND instructor_id=p_instructor_id AND is_public AND status='open'
      AND EXISTS(SELECT 1 FROM public.instructor_public_pages page WHERE page.instructor_id=p_instructor_id AND page.published)
      AND EXISTS(SELECT 1 FROM public.public_course_listings listing WHERE listing.class_id=p_course_id)
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This course is no longer available'; END IF;
  SELECT * INTO r FROM public.class_schedule_rules
    WHERE id=p_slot_id AND class_id=c.id AND is_public AND day_of_week=p_day_of_week
      AND (facility_id IS NOT DISTINCT FROM p_facility_id)
      AND p_slot_start>=start_time AND p_slot_start+make_interval(mins=>c.slot_interval_minutes)<=end_time
      AND (effective_until IS NULL OR effective_until >= (now() AT TIME ZONE c.timezone)::date)
    FOR UPDATE;
  IF NOT FOUND OR c.slot_interval_minutes IS NULL
    OR mod(extract(epoch FROM (p_slot_start-r.start_time))::integer,c.slot_interval_minutes*60)<>0 THEN
    RAISE EXCEPTION 'This time is no longer available';
  END IF;
  IF p_facility_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.instructor_locations f WHERE f.id=p_facility_id
      AND f.instructor_id=p_instructor_id AND f.is_public
  ) THEN RAISE EXCEPTION 'This facility is not publicly bookable'; END IF;
  SELECT r.max_students-count(*) INTO remaining
  FROM public.class_slot_assignments a
  JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending')
  WHERE a.class_id=c.id AND a.day_of_week=p_day_of_week AND a.slot_start_time=p_slot_start
  GROUP BY r.max_students;
  IF coalesce(remaining,r.max_students)<=0 THEN RAISE EXCEPTION 'This time has just filled'; END IF;
  IF EXISTS(SELECT 1 FROM public.booking_requests br WHERE br.course_id=c.id
      AND br.day_of_week=p_day_of_week AND br.slot_start_time=p_slot_start AND br.status='pending_review'
      AND ((p_swimmer_id IS NOT NULL AND br.swimmer_id=p_swimmer_id)
        OR (p_swimmer_id IS NULL AND br.parent_user_id IS NULL AND lower(br.parent_email)=lower(btrim(p_parent_email))
          AND lower(br.swimmer_name)=lower(btrim(p_swimmer_name))))) THEN
    RAISE EXCEPTION 'A request for this swimmer and time is already pending';
  END IF;
  INSERT INTO public.booking_requests(
    instructor_id,parent_user_id,parent_name,parent_email,parent_phone,sms_opt_in,booking_permission_granted,
    swimmer_id,swimmer_name,swimmer_age,course_id,slot_id,facility_id,slot_start_time,day_of_week,
    parent_note,waivers_acknowledged
  ) VALUES (
    p_instructor_id,auth.uid(),btrim(p_parent_name),lower(btrim(p_parent_email)),nullif(btrim(p_parent_phone),''),
    p_sms_opt_in,p_booking_permission_granted,p_swimmer_id,coalesce(nullif(btrim(p_swimmer_name),''),'Swimmer'),
    p_swimmer_age,p_course_id,p_slot_id,p_facility_id,p_slot_start,p_day_of_week,
    nullif(btrim(p_parent_note),''),coalesce(p_waivers_acknowledged,'{}'::jsonb)
  ) RETURNING * INTO STRICT created;
  RETURN jsonb_build_object('id',created.id,'status',created.status,'created_at',created.created_at);
END $$;
REVOKE ALL ON FUNCTION public.create_booking_request(uuid,uuid,uuid,uuid,integer,time,uuid,text,text,text,boolean,boolean,text,integer,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking_request(uuid,uuid,uuid,uuid,integer,time,uuid,text,text,text,boolean,boolean,text,integer,text,jsonb) TO anon,authenticated;


CREATE OR REPLACE FUNCTION public.set_facility_discovery_visibility(p_facility_id uuid,p_is_public boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
  UPDATE public.instructor_locations SET is_public=p_is_public,updated_at=now()
  WHERE id=p_facility_id AND instructor_id=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Facility not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_facility_discovery_visibility(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_facility_discovery_visibility(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_course_discovery_visibility(p_course_id uuid,p_is_public boolean,p_facility_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.classes WHERE id=p_course_id AND instructor_id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
  IF p_is_public AND NOT EXISTS (
    SELECT 1 FROM public.instructor_public_pages page
    JOIN public.public_course_listings listing ON listing.class_id=p_course_id
    WHERE page.instructor_id=auth.uid() AND page.published
  ) THEN RAISE EXCEPTION 'Publish the instructor page and list this course first'; END IF;
  IF p_facility_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.instructor_locations WHERE id=p_facility_id AND instructor_id=auth.uid()
  ) THEN RAISE EXCEPTION 'Choose one of your facilities'; END IF;
  UPDATE public.classes SET is_public=p_is_public,facility_id=p_facility_id WHERE id=c.id;
  UPDATE public.class_schedule_rules SET is_public=p_is_public,facility_id=p_facility_id WHERE class_id=c.id;
END $$;
REVOKE ALL ON FUNCTION public.set_course_discovery_visibility(uuid,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_course_discovery_visibility(uuid,boolean,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_instructor_booking_requests()
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
  SELECT jsonb_build_object(
    'id',br.id,'status',br.status,'parent_name',br.parent_name,'parent_email',br.parent_email,
    'parent_phone',br.parent_phone,'sms_opt_in',br.sms_opt_in,'swimmer_id',br.swimmer_id,
    'swimmer_name',br.swimmer_name,'swimmer_age',br.swimmer_age,'course_id',br.course_id,
    'course_name',c.name,'course_type',c.course_type_name,'day_of_week',br.day_of_week,
    'slot_start_time',br.slot_start_time,'duration_minutes',c.slot_interval_minutes,
    'facility_id',br.facility_id,'facility_name',f.name,'parent_note',br.parent_note,
    'waivers_acknowledged',br.waivers_acknowledged,'instructor_note',br.instructor_note,
    'payment_status',br.payment_status,'created_at',br.created_at
  )
  FROM public.booking_requests br JOIN public.classes c ON c.id=br.course_id
  LEFT JOIN public.instructor_locations f ON f.id=br.facility_id
  WHERE br.instructor_id=auth.uid() ORDER BY br.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.get_instructor_booking_requests() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_instructor_booking_requests() TO authenticated;

CREATE OR REPLACE FUNCTION public.review_booking_request(p_request_id uuid,p_action text,p_instructor_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE br public.booking_requests%ROWTYPE; c public.classes%ROWTYPE; r public.class_schedule_rules%ROWTYPE; enrollment_id uuid;
BEGIN
  IF p_action NOT IN ('approve','decline') THEN RAISE EXCEPTION 'Choose approve or decline'; END IF;
  SELECT * INTO br FROM public.booking_requests WHERE id=p_request_id AND instructor_id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking request not found'; END IF;
  IF br.status <> 'pending_review' THEN RAISE EXCEPTION 'This request has already been reviewed'; END IF;
  IF p_action='decline' THEN
    UPDATE public.booking_requests SET status='declined',instructor_note=nullif(btrim(p_instructor_note),''),updated_at=now() WHERE id=br.id;
    RETURN jsonb_build_object('id',br.id,'status','declined');
  END IF;
  IF br.swimmer_id IS NULL OR NOT public.auth_user_is_parent_of_child(br.swimmer_id) THEN
    RAISE EXCEPTION 'The parent must link a swimmer before this request can be approved';
  END IF;
  SELECT * INTO c FROM public.classes WHERE id=br.course_id AND instructor_id=auth.uid() FOR UPDATE;
  SELECT * INTO r FROM public.class_schedule_rules WHERE id=br.slot_id AND class_id=c.id AND is_public FOR UPDATE;
  IF NOT FOUND OR c.slot_interval_minutes IS NULL OR NOT c.is_public THEN
    RAISE EXCEPTION 'The requested time is no longer published';
  END IF;
  IF mod(extract(epoch FROM (br.slot_start_time-r.start_time))::integer,c.slot_interval_minutes*60)<>0 THEN
    RAISE EXCEPTION 'The requested time is no longer available';
  END IF;
  INSERT INTO public.child_instructor_relationships(child_id,instructor_id,class_id,status)
    VALUES(br.swimmer_id,c.instructor_id,c.id,'pending')
    ON CONFLICT(child_id,class_id) WHERE class_id IS NOT NULL DO UPDATE SET status='pending'
    RETURNING id INTO enrollment_id;
  INSERT INTO public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time)
    VALUES(c.id,br.swimmer_id,br.day_of_week,br.slot_start_time)
    ON CONFLICT(class_id,child_id,day_of_week) DO UPDATE SET slot_start_time=excluded.slot_start_time;
  UPDATE public.booking_requests SET status='approved',instructor_note=nullif(btrim(p_instructor_note),''),updated_at=now() WHERE id=br.id;
  RETURN jsonb_build_object('id',br.id,'status','approved','enrollment_id',enrollment_id);
END $$;
REVOKE ALL ON FUNCTION public.review_booking_request(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_booking_request(uuid,text,text) TO authenticated;

COMMIT;
