-- =============================================================================
-- SplashPass 12 — Per-child lesson slots inside a class block
-- =============================================================================
-- Run TWELFTH, after 11-attendance.sql.
-- Safe to re-run (IF NOT EXISTS, CREATE OR REPLACE, DROP POLICY IF EXISTS).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Configurable slot length on the class (minutes). NULL = whole block.
-- ---------------------------------------------------------------------------
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS slot_interval_minutes integer;

ALTER TABLE public.classes
  DROP CONSTRAINT IF EXISTS classes_slot_interval_minutes_valid;

ALTER TABLE public.classes
  ADD CONSTRAINT classes_slot_interval_minutes_valid CHECK (
    slot_interval_minutes IS NULL
    OR slot_interval_minutes IN (5, 10, 15, 20, 30)
  );

COMMENT ON COLUMN public.classes.slot_interval_minutes IS
  'Lesson slot length inside the class block. NULL means parents and the agenda use the full block.';

-- ---------------------------------------------------------------------------
-- 2. Assigned slot start on the enrollment (one child per slot per class)
-- ---------------------------------------------------------------------------
ALTER TABLE public.child_instructor_relationships
  ADD COLUMN IF NOT EXISTS slot_start_time time;

COMMENT ON COLUMN public.child_instructor_relationships.slot_start_time IS
  'Instructor-assigned lesson start inside the class block. End is start + classes.slot_interval_minutes.';

DROP INDEX IF EXISTS public.cir_class_slot_unique;

CREATE TABLE IF NOT EXISTS public.class_slot_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes (id) ON DELETE CASCADE,
  child_id uuid NOT NULL REFERENCES public.children (id) ON DELETE CASCADE,
  day_of_week integer NOT NULL,
  slot_start_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT class_slot_assignments_dow CHECK (day_of_week BETWEEN 1 AND 7)
);

CREATE UNIQUE INDEX IF NOT EXISTS class_slot_assignments_cell_unique
  ON public.class_slot_assignments (class_id, day_of_week, slot_start_time);

CREATE UNIQUE INDEX IF NOT EXISTS class_slot_assignments_child_day_unique
  ON public.class_slot_assignments (class_id, child_id, day_of_week);

CREATE INDEX IF NOT EXISTS class_slot_assignments_class_id_idx
  ON public.class_slot_assignments (class_id);

CREATE INDEX IF NOT EXISTS class_slot_assignments_child_id_idx
  ON public.class_slot_assignments (child_id);

COMMENT ON TABLE public.class_slot_assignments IS
  'One child per day+time cell inside a class block. Teachers assign from the slot grid.';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_slot_assignments TO authenticated;

ALTER TABLE public.class_slot_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "class_slot_assignments_instructor_all" ON public.class_slot_assignments;
CREATE POLICY "class_slot_assignments_instructor_all"
  ON public.class_slot_assignments
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = class_slot_assignments.class_id
        AND c.instructor_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = class_slot_assignments.class_id
        AND c.instructor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "class_slot_assignments_parent_select" ON public.class_slot_assignments;
CREATE POLICY "class_slot_assignments_parent_select"
  ON public.class_slot_assignments
  FOR SELECT
  TO authenticated
  USING (public.auth_user_is_parent_of_child(child_id));

INSERT INTO public.class_slot_assignments (class_id, child_id, day_of_week, slot_start_time)
SELECT cir.class_id, cir.child_id, r.day_of_week, cir.slot_start_time
FROM public.child_instructor_relationships cir
INNER JOIN public.class_schedule_rules r ON r.class_id = cir.class_id
WHERE cir.class_id IS NOT NULL
  AND cir.slot_start_time IS NOT NULL
  AND cir.status IN ('active', 'pending')
ON CONFLICT DO NOTHING;

-- Parents may update CIR for re-enrollment; they must not change slots.
CREATE OR REPLACE FUNCTION public.protect_cir_slot_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.slot_start_time IS NOT NULL
       AND (auth.uid() IS DISTINCT FROM NEW.instructor_id) THEN
      RAISE EXCEPTION 'Only the instructor can assign lesson time slots';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.slot_start_time IS DISTINCT FROM OLD.slot_start_time
     AND (auth.uid() IS DISTINCT FROM NEW.instructor_id) THEN
    RAISE EXCEPTION 'Only the instructor can assign lesson time slots';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cir_protect_slot_assignment ON public.child_instructor_relationships;
CREATE TRIGGER cir_protect_slot_assignment
  BEFORE INSERT OR UPDATE ON public.child_instructor_relationships
  FOR EACH ROW
  EXECUTE PROCEDURE public.protect_cir_slot_assignment();

-- ---------------------------------------------------------------------------
-- 3. Persist slot interval with schedule rules; drop off-grid assignments
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_class_schedule_rules(
  p_class_id uuid,
  p_schedule jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_days int[];
  v_start time;
  v_end time;
  v_location_detail text;
  v_effective_from date;
  v_effective_until date;
  v_interval int;
  d int;
BEGIN
  IF p_schedule IS NULL THEN
    RAISE EXCEPTION 'Schedule payload is required';
  END IF;

  SELECT coalesce(
    array_agg(value::int ORDER BY value::int),
    ARRAY[]::int[]
  )
  INTO v_days
  FROM jsonb_array_elements_text(p_schedule -> 'days_of_week') AS value;

  v_start := (p_schedule ->> 'start_time')::time;
  v_end := (p_schedule ->> 'end_time')::time;
  v_location_detail := nullif(btrim(p_schedule ->> 'location_detail'), '');
  v_effective_from := coalesce((p_schedule ->> 'effective_from')::date, CURRENT_DATE);
  v_effective_until := (p_schedule ->> 'effective_until')::date;

  IF p_schedule ? 'slot_interval_minutes' THEN
    IF p_schedule ->> 'slot_interval_minutes' IS NULL
       OR btrim(p_schedule ->> 'slot_interval_minutes') = '' THEN
      v_interval := NULL;
    ELSE
      v_interval := (p_schedule ->> 'slot_interval_minutes')::int;
    END IF;
  ELSE
    SELECT slot_interval_minutes INTO v_interval
    FROM public.classes
    WHERE id = p_class_id;
  END IF;

  IF array_length(v_days, 1) IS NULL OR array_length(v_days, 1) < 1 THEN
    RAISE EXCEPTION 'At least one day of week is required';
  END IF;

  IF v_start IS NULL OR v_end IS NULL OR v_end <= v_start THEN
    RAISE EXCEPTION 'Invalid session start/end times';
  END IF;

  IF v_interval IS NOT NULL AND v_interval NOT IN (5, 10, 15, 20, 30) THEN
    RAISE EXCEPTION 'Slot interval must be 5, 10, 15, 20, or 30 minutes';
  END IF;

  IF v_interval IS NOT NULL AND (v_start + make_interval(mins => v_interval)) > v_end THEN
    RAISE EXCEPTION 'Slot length must fit inside the class block';
  END IF;

  DELETE FROM public.class_schedule_rules WHERE class_id = p_class_id;

  FOREACH d IN ARRAY v_days
  LOOP
    IF d < 1 OR d > 7 THEN
      RAISE EXCEPTION 'Invalid day_of_week: %', d;
    END IF;

    INSERT INTO public.class_schedule_rules (
      class_id,
      day_of_week,
      start_time,
      end_time,
      location_detail,
      effective_from,
      effective_until
    )
    VALUES (
      p_class_id,
      d,
      v_start,
      v_end,
      v_location_detail,
      v_effective_from,
      v_effective_until
    );
  END LOOP;

  UPDATE public.classes
  SET
    schedule_details = public.format_schedule_details_summary(v_days, v_start, v_end),
    slot_interval_minutes = v_interval
  WHERE id = p_class_id;

  UPDATE public.child_instructor_relationships cir
  SET slot_start_time = NULL
  WHERE cir.class_id = p_class_id
    AND cir.slot_start_time IS NOT NULL
    AND (
      v_interval IS NULL
      OR cir.slot_start_time < v_start
      OR cir.slot_start_time >= v_end
      OR MOD(
        EXTRACT(EPOCH FROM (cir.slot_start_time - v_start))::int,
        v_interval * 60
      ) <> 0
    );

  DELETE FROM public.class_slot_assignments a
  WHERE a.class_id = p_class_id
    AND (
      v_interval IS NULL
      OR a.day_of_week <> ALL (v_days)
      OR a.slot_start_time < v_start
      OR a.slot_start_time >= v_end
      OR MOD(
        EXTRACT(EPOCH FROM (a.slot_start_time - v_start))::int,
        v_interval * 60
      ) <> 0
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_class_schedule_rules(uuid, jsonb) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Instructor assigns (or clears) one day+time cell; swaps if occupied
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.assign_class_slot(uuid, uuid, time);

CREATE OR REPLACE FUNCTION public.assign_class_slot(
  p_class_id uuid,
  p_child_id uuid,
  p_day_of_week integer,
  p_slot_start time
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_instructor_id uuid := auth.uid();
  v_interval int;
  v_start time;
  v_end time;
  v_primary time;
BEGIN
  IF v_instructor_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_class_id IS NULL OR p_child_id IS NULL OR p_day_of_week IS NULL THEN
    RAISE EXCEPTION 'Class, swimmer, and day are required';
  END IF;

  IF p_day_of_week < 1 OR p_day_of_week > 7 THEN
    RAISE EXCEPTION 'Invalid day of week';
  END IF;

  SELECT c.slot_interval_minutes
  INTO v_interval
  FROM public.classes c
  WHERE c.id = p_class_id
    AND c.instructor_id = v_instructor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Class not found';
  END IF;

  SELECT r.start_time, r.end_time
  INTO v_start, v_end
  FROM public.class_schedule_rules r
  WHERE r.class_id = p_class_id
    AND r.day_of_week = p_day_of_week
  LIMIT 1;

  IF v_start IS NULL THEN
    RAISE EXCEPTION 'This class does not meet on that day';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.child_instructor_relationships cir
    WHERE cir.class_id = p_class_id
      AND cir.child_id = p_child_id
      AND cir.instructor_id = v_instructor_id
      AND cir.status IN ('active', 'pending')
  ) THEN
    RAISE EXCEPTION 'Swimmer is not enrolled in this class';
  END IF;

  IF p_slot_start IS NULL THEN
    DELETE FROM public.class_slot_assignments
    WHERE class_id = p_class_id
      AND child_id = p_child_id
      AND day_of_week = p_day_of_week;
  ELSE
    IF v_interval IS NULL THEN
      RAISE EXCEPTION 'Set a slot interval on this class before assigning lesson times';
    END IF;

    IF p_slot_start < v_start
       OR p_slot_start >= v_end
       OR (p_slot_start + make_interval(mins => v_interval)) > v_end
       OR MOD(EXTRACT(EPOCH FROM (p_slot_start - v_start))::int, v_interval * 60) <> 0 THEN
      RAISE EXCEPTION 'That time is not a valid slot in this class';
    END IF;

    DELETE FROM public.class_slot_assignments
    WHERE class_id = p_class_id
      AND day_of_week = p_day_of_week
      AND slot_start_time = p_slot_start
      AND child_id <> p_child_id;

    INSERT INTO public.class_slot_assignments (class_id, child_id, day_of_week, slot_start_time)
    VALUES (p_class_id, p_child_id, p_day_of_week, p_slot_start)
    ON CONFLICT (class_id, child_id, day_of_week)
    DO UPDATE SET slot_start_time = EXCLUDED.slot_start_time;
  END IF;

  SELECT MIN(a.slot_start_time)
  INTO v_primary
  FROM public.class_slot_assignments a
  WHERE a.class_id = p_class_id
    AND a.child_id = p_child_id;

  UPDATE public.child_instructor_relationships
  SET slot_start_time = v_primary
  WHERE class_id = p_class_id
    AND child_id = p_child_id
    AND instructor_id = v_instructor_id;

  RETURN json_build_object(
    'child_id', p_child_id,
    'class_id', p_class_id,
    'day_of_week', p_day_of_week,
    'slot_start_time', CASE
      WHEN p_slot_start IS NULL THEN NULL
      ELSE to_char(p_slot_start, 'HH24:MI:SS')
    END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_class_slot(uuid, uuid, integer, time) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Agenda includes slot interval + each swimmer's assigned start
-- ---------------------------------------------------------------------------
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
  IF v_instructor_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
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
                    'has_form_alert', (cir.status <> 'active'),
                    'enrollment_status', cir.status,
                    'slot_start_time', CASE
                      WHEN a.slot_start_time IS NULL THEN NULL
                      ELSE to_char(a.slot_start_time, 'HH24:MI:SS')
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
