-- Run after all scripts through 17. Re-runnable. Do not rerun 03/04 afterward. Atomic pricing and code lookup.
BEGIN;
CREATE OR REPLACE FUNCTION public.create_class_with_pricing(
  p_name text,
  p_location text DEFAULT NULL,
  p_timezone text DEFAULT 'UTC',
  p_max_capacity integer DEFAULT NULL,
  p_schedule jsonb DEFAULT NULL,
  p_price numeric DEFAULT NULL,
  p_currency text DEFAULT 'USD',
  p_payment_terms_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_instructor_id uuid := auth.uid();
  v_code text;
  v_row public.classes%ROWTYPE;
  v_timezone text := btrim(coalesce(p_timezone, ''));
  attempt int := 0;
BEGIN
  IF v_instructor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=v_instructor_id AND role='instructor') THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RAISE EXCEPTION 'Class name is required';
  END IF;

  IF p_max_capacity IS NOT NULL AND p_max_capacity < 1 THEN RAISE EXCEPTION 'Capacity must be at least one'; END IF;
  IF v_timezone = '' OR NOT public.is_valid_iana_timezone(v_timezone) THEN
    RAISE EXCEPTION 'Invalid pool timezone';
  END IF;

  IF p_price < 0 OR p_price::text IN ('NaN', 'Infinity', '-Infinity') OR p_currency !~ '^[A-Z]{3}$' OR p_currency IS NULL THEN
    RAISE EXCEPTION 'Enter a nonnegative price and a three-letter currency';
  END IF;

  IF p_schedule IS NULL THEN
    RAISE EXCEPTION 'Schedule is required';
  END IF;

  LOOP
    attempt := attempt + 1;
    IF attempt > 12 THEN
      RAISE EXCEPTION 'Could not generate a unique class code';
    END IF;

    v_code := public.generate_class_code();

    BEGIN
      INSERT INTO public.classes (
        instructor_id,
        name,
        location,
        schedule_details,
        class_code,
        max_capacity,
        timezone, price, currency, payment_terms_notes
      )
      VALUES (
        v_instructor_id,
        btrim(p_name),
        nullif(btrim(coalesce(p_location, '')), ''),
        NULL,
        v_code,
        p_max_capacity,
        v_timezone, p_price, p_currency, nullif(btrim(p_payment_terms_notes), '')
      )
      RETURNING * INTO v_row;

      PERFORM public.apply_class_schedule_rules(v_row.id, p_schedule);

      SELECT * INTO v_row FROM public.classes WHERE id = v_row.id;
      RETURN row_to_json(v_row);
    EXCEPTION
      WHEN unique_violation THEN
        CONTINUE;
    END;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_class_with_pricing(text, text, text, integer, jsonb, numeric, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Update class metadata + replace schedule rules (single transaction)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_class_with_pricing(
  p_class_id uuid,
  p_name text,
  p_location text DEFAULT NULL,
  p_timezone text DEFAULT NULL,
  p_max_capacity integer DEFAULT NULL,
  p_schedule jsonb DEFAULT NULL,
  p_price numeric DEFAULT NULL,
  p_currency text DEFAULT 'USD',
  p_payment_terms_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_instructor_id uuid := auth.uid();
  v_row public.classes%ROWTYPE;
  v_timezone text;
BEGIN
  IF v_instructor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=v_instructor_id AND role='instructor') THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_class_id IS NULL THEN
    RAISE EXCEPTION 'Class id is required';
  END IF;

  PERFORM 1 FROM public.classes c WHERE c.id=p_class_id AND c.instructor_id=v_instructor_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id = p_class_id AND c.instructor_id = v_instructor_id
  ) THEN
    RAISE EXCEPTION 'Class not found';
  END IF;

  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RAISE EXCEPTION 'Class name is required';
  END IF;

  v_timezone := btrim(coalesce(p_timezone, ''));
  IF v_timezone <> '' AND NOT public.is_valid_iana_timezone(v_timezone) THEN
    RAISE EXCEPTION 'Invalid pool timezone';
  END IF;

  IF p_price < 0 OR p_price::text IN ('NaN', 'Infinity', '-Infinity') OR p_currency !~ '^[A-Z]{3}$' OR p_currency IS NULL THEN
    RAISE EXCEPTION 'Enter a nonnegative price and a three-letter currency';
  END IF;

  IF p_schedule IS NULL THEN
    RAISE EXCEPTION 'Schedule is required';
  END IF;

  IF p_max_capacity IS NOT NULL AND p_max_capacity < 1 THEN RAISE EXCEPTION 'Capacity must be at least one'; END IF;
  IF p_max_capacity IS NOT NULL AND p_max_capacity < (SELECT count(*) FROM public.child_instructor_relationships WHERE class_id=p_class_id AND status IN ('active','pending')) THEN
    RAISE EXCEPTION 'Capacity cannot be lower than the current enrollment';
  END IF;

  UPDATE public.classes
  SET
    name = btrim(p_name),
    location = nullif(btrim(coalesce(p_location, '')), ''),
    timezone = CASE
      WHEN v_timezone <> '' THEN v_timezone
      ELSE timezone
    END,
    max_capacity = p_max_capacity,
    price = p_price, currency = p_currency, payment_terms_notes = nullif(btrim(p_payment_terms_notes), '')
  WHERE id = p_class_id
  RETURNING * INTO v_row;

  PERFORM public.apply_class_schedule_rules(p_class_id, p_schedule);

  SELECT * INTO v_row FROM public.classes WHERE id = p_class_id;
  RETURN row_to_json(v_row);
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_class_with_pricing(uuid, text, text, text, integer, jsonb, numeric, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.create_class_with_pricing(text,text,text,integer,jsonb,numeric,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.update_class_with_pricing(uuid,text,text,text,integer,jsonb,numeric,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.apply_class_schedule_rules(uuid, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_class_by_code(p_code text)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  normalized text := upper(trim(p_code));
  result json;
BEGIN
  IF normalized IS NULL OR char_length(normalized) <> 6 THEN
    RETURN NULL;
  END IF;

  SELECT json_build_object(
    'id', c.id,
    'instructor_id', c.instructor_id,
    'name', c.name,
    'class_code', c.class_code,
    'instructor_name', p.full_name,
    'location', c.location,
    'schedule_details', c.schedule_details,
    'price', c.price, 'currency', c.currency, 'payment_terms_notes', c.payment_terms_notes
  )
  INTO result
  FROM public.classes c
  INNER JOIN public.profiles p ON p.id = c.instructor_id
  WHERE c.class_code = normalized
  LIMIT 1;

  RETURN result;
END;
$$;


-- All enrollment writers, including direct instructor inserts, share the class lock.
CREATE OR REPLACE FUNCTION public.enforce_class_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $$
DECLARE c public.classes%ROWTYPE;
BEGIN
  IF NEW.class_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO c FROM public.classes WHERE id = NEW.class_id FOR UPDATE;
  IF NEW.instructor_id IS DISTINCT FROM c.instructor_id THEN RAISE EXCEPTION 'Class instructor does not match'; END IF;
  IF NEW.status IN ('active','pending') AND
    (TG_OP = 'INSERT' OR OLD.class_id IS DISTINCT FROM NEW.class_id OR OLD.status NOT IN ('active','pending')) THEN
    IF c.max_capacity IS NOT NULL AND (SELECT count(*) FROM public.child_instructor_relationships
      WHERE class_id = c.id AND status IN ('active','pending') AND child_id IS DISTINCT FROM NEW.child_id) >= c.max_capacity THEN
      RAISE EXCEPTION 'This class is full';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS cir_capacity ON public.child_instructor_relationships;
CREATE TRIGGER cir_capacity BEFORE INSERT OR UPDATE ON public.child_instructor_relationships
FOR EACH ROW EXECUTE FUNCTION public.enforce_class_capacity();

-- An opaque request key makes a retry after a lost response safe even for new swimmers.
CREATE TABLE IF NOT EXISTS public.enrollment_requests (
  parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_id uuid NOT NULL, payload jsonb NOT NULL, result jsonb NOT NULL,
  PRIMARY KEY(parent_id, request_id)
);
ALTER TABLE public.enrollment_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enrollment_requests FROM PUBLIC, anon, authenticated;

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
      IF EXISTS (SELECT 1 FROM public.class_slot_assignments a WHERE a.class_id=c.id AND a.day_of_week=d
        AND ((a.slot_start_time=p_slot_start AND a.child_id IS DISTINCT FROM child)
          OR (a.child_id=child AND a.slot_start_time<>p_slot_start))) THEN
        RAISE EXCEPTION 'This lesson time is already taken or the swimmer has another time. No enrollment changes were saved.';
      END IF;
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

CREATE OR REPLACE FUNCTION public.get_instructor_agenda(p_date date)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_instructor_id uuid := auth.uid();
  v_isodow int;
  result json;
BEGIN
  IF v_instructor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=v_instructor_id AND role='instructor') THEN
    RAISE EXCEPTION 'Sign in with your instructor account';
  END IF;

  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Agenda date is required';
  END IF;

  v_isodow := EXTRACT(ISODOW FROM p_date)::int;

  SELECT json_build_object(
    'date', p_date,
    'sessions', COALESCE(
      (
        SELECT json_agg(session_row ORDER BY session_row ->> 'sort_key')
        FROM (
          SELECT json_build_object(
            'schedule_rule_id', r.id,
            'class_id', c.id,
            'class_name', c.name,
            'class_code', c.class_code,
            'timezone', c.timezone,
            'location', c.location,
            'location_detail', r.location_detail,
            'start_time', to_char(
              COALESCE(x.override_start_time, r.start_time),
              'HH24:MI:SS'
            ),
            'end_time', to_char(
              COALESCE(x.override_end_time, r.end_time),
              'HH24:MI:SS'
            ),
            'slot_interval_minutes', c.slot_interval_minutes,
            'sort_key', to_char(COALESCE(x.override_start_time, r.start_time), 'HH24:MI:SS'),
            'season_start', r.effective_from,
            'season_end', r.effective_until,
            'recurring_days_label', (
              SELECT string_agg(
                CASE rr.day_of_week
                  WHEN 1 THEN 'Mon'
                  WHEN 2 THEN 'Tue'
                  WHEN 3 THEN 'Wed'
                  WHEN 4 THEN 'Thu'
                  WHEN 5 THEN 'Fri'
                  WHEN 6 THEN 'Sat'
                  WHEN 7 THEN 'Sun'
                END,
                ' · '
                ORDER BY rr.day_of_week
              )
              FROM public.class_schedule_rules rr
              WHERE rr.class_id = c.id
                AND rr.effective_from <= p_date
                AND (rr.effective_until IS NULL OR rr.effective_until >= p_date)
            ),
            'duration_minutes', (
              EXTRACT(
                EPOCH FROM (
                  COALESCE(x.override_end_time, r.end_time)
                  - COALESCE(x.override_start_time, r.start_time)
                )
              ) / 60
            )::int,
            'swimmers', COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'child_id', ch.id,
                    'first_name', ch.first_name,
                    'last_name', ch.last_name,
                    'has_medical_flag', (
                      ch.notes IS NOT NULL AND btrim(ch.notes) <> ''
                    ),
                    'has_form_alert', EXISTS (
                      SELECT 1 FROM public.class_forms cf
                      JOIN public.form_templates ft ON ft.id=cf.template_id AND ft.is_active
                      WHERE cf.class_id=c.id AND (cf.is_mandatory_for_enrollment OR EXISTS (
                        SELECT 1 FROM public.form_template_questions tq
                        JOIN public.question_bank qb ON qb.id=tq.question_id
                        WHERE tq.template_id=cf.template_id AND qb.category='isr_buds'
                      )) AND NOT EXISTS (
                        SELECT 1 FROM public.form_submissions fs
                        WHERE fs.class_id=c.id AND fs.child_id=ch.id AND fs.template_id=cf.template_id
                        AND CASE WHEN EXISTS (
                          SELECT 1 FROM public.form_template_questions tq
                          JOIN public.question_bank qb ON qb.id=tq.question_id
                          WHERE tq.template_id=cf.template_id AND qb.category='isr_buds'
                        ) THEN coalesce(fs.session_date,(fs.signed_at AT TIME ZONE c.timezone)::date)=p_date
                        ELSE fs.session_date IS NULL END
                      )
                    ),
                    'enrollment_status', cir.status,
                    'slot_start_time', CASE
                      WHEN a.slot_start_time IS NULL THEN NULL
                      ELSE to_char(a.slot_start_time + (COALESCE(x.override_start_time, r.start_time) - r.start_time), 'HH24:MI:SS')
                    END,
                    'slot_day_of_week', a.day_of_week
                  )
                  ORDER BY a.slot_start_time NULLS LAST, ch.last_name, ch.first_name
                )
                FROM public.child_instructor_relationships cir
                INNER JOIN public.children ch ON ch.id = cir.child_id
                LEFT JOIN public.class_slot_assignments a
                  ON a.class_id = cir.class_id
                  AND a.child_id = cir.child_id
                  AND a.day_of_week = v_isodow
                WHERE cir.class_id = c.id
                  AND cir.instructor_id = v_instructor_id
                  AND cir.status IN ('active', 'pending')
                  AND public.auth_user_is_instructor_for_child_in_class(ch.id, c.id)
                  AND (
                    a.slot_start_time IS NOT NULL
                    OR NOT EXISTS (
                      SELECT 1
                      FROM public.class_slot_assignments other
                      WHERE other.class_id = cir.class_id
                        AND other.child_id = cir.child_id
                    )
                  )
              ),
              '[]'::json
            )
          ) AS session_row
          FROM public.classes c
          INNER JOIN public.class_schedule_rules r ON r.class_id = c.id
          LEFT JOIN public.class_schedule_exceptions x
            ON x.class_id = c.id
            AND x.exception_date = p_date
          WHERE c.instructor_id = v_instructor_id
            AND r.day_of_week = v_isodow
            AND r.effective_from <= p_date
            AND (r.effective_until IS NULL OR r.effective_until >= p_date)
            AND NOT (
              x.id IS NOT NULL
              AND x.is_cancelled = true
              AND x.override_start_time IS NULL
            )
        ) AS agenda_sessions
      ),
      '[]'::json
    )
  )
  INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_instructor_agenda(date) TO authenticated;

COMMIT;
