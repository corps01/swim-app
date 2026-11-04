-- Time slot invites: a parent who joins with a slot link takes that lesson time. Run after 12. Idempotent.
--
-- A time slot is one start time (e.g. 16:00) across the class's weekdays; each weekday
-- cell holds one swimmer (class_slot_assignments). Parents cannot write slot assignments
-- directly, so these SECURITY DEFINER functions check ownership and only fill open cells.

-- Weekdays on which p_slot_start is a valid slot inside the class block.
CREATE OR REPLACE FUNCTION public.class_slot_valid_days(p_class_id uuid, p_slot_start time)
RETURNS SETOF integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT DISTINCT r.day_of_week::integer
  FROM public.class_schedule_rules r
  JOIN public.classes c ON c.id = r.class_id
  WHERE r.class_id = p_class_id
    AND c.slot_interval_minutes IS NOT NULL
    AND p_slot_start >= r.start_time
    AND (p_slot_start + make_interval(mins => c.slot_interval_minutes)) <= r.end_time
    AND MOD(EXTRACT(EPOCH FROM (p_slot_start - r.start_time))::integer, c.slot_interval_minutes * 60) = 0
  ORDER BY 1;
$$;

REVOKE ALL ON FUNCTION public.class_slot_valid_days(uuid, time) FROM PUBLIC, anon, authenticated;

-- Open weekdays for a slot, looked up by class code (parents can't read other swimmers' slots).
-- NULL when the code is unknown; empty when the slot is full or not a valid time.
CREATE OR REPLACE FUNCTION public.class_slot_open_days(p_class_code text, p_slot_start time)
RETURNS integer[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_class_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT c.id INTO v_class_id
  FROM public.classes c
  WHERE c.class_code = upper(btrim(p_class_code));

  IF v_class_id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN COALESCE(
    ARRAY(
      SELECT d
      FROM public.class_slot_valid_days(v_class_id, p_slot_start) AS d
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.class_slot_assignments a
        WHERE a.class_id = v_class_id
          AND a.day_of_week = d
          AND a.slot_start_time = p_slot_start
      )
      ORDER BY d
    ),
    '{}'::integer[]
  );
END;
$$;

-- Places the parent's enrolled swimmer in this slot on every weekday where the cell is open
-- and the swimmer has no other slot that day. Returns the weekdays taken (may be empty).
CREATE OR REPLACE FUNCTION public.claim_class_slot(p_class_code text, p_child_id uuid, p_slot_start time)
RETURNS integer[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_class_id uuid;
  v_day integer;
  v_taken integer[] := '{}'::integer[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_child_id IS NULL OR NOT public.auth_user_is_parent_of_child(p_child_id) THEN
    RAISE EXCEPTION 'This swimmer is not linked to your account';
  END IF;

  SELECT c.id INTO v_class_id
  FROM public.classes c
  WHERE c.class_code = upper(btrim(p_class_code));

  IF v_class_id IS NULL THEN
    RAISE EXCEPTION 'Class code not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.child_instructor_relationships cir
    WHERE cir.class_id = v_class_id
      AND cir.child_id = p_child_id
      AND cir.status IN ('active', 'pending')
  ) THEN
    RAISE EXCEPTION 'Swimmer is not enrolled in this class';
  END IF;

  FOR v_day IN SELECT d FROM public.class_slot_valid_days(v_class_id, p_slot_start) AS d LOOP
    BEGIN
      INSERT INTO public.class_slot_assignments (class_id, child_id, day_of_week, slot_start_time)
      VALUES (v_class_id, p_child_id, v_day, p_slot_start);
      v_taken := v_taken || v_day;
    EXCEPTION WHEN unique_violation THEN
      -- Cell already taken, or the swimmer already has a slot that day.
      NULL;
    END;
  END LOOP;

  RETURN v_taken;
END;
$$;

GRANT EXECUTE ON FUNCTION public.class_slot_open_days(text, time) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_class_slot(text, uuid, time) TO authenticated;
