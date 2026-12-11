-- Durable parent notices for date-specific Session cancellations and time changes.
-- Apply after the existing scheduling, enrollment, and notification migrations.
BEGIN;

CREATE TABLE IF NOT EXISTS public.schedule_change_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  child_id uuid NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  session_date date,
  day_of_week integer CHECK (day_of_week BETWEEN 1 AND 7),
  event_type text NOT NULL CHECK (event_type IN ('session_cancelled','session_changed','session_restored','student_time_changed','student_time_unassigned')),
  is_cancelled boolean NOT NULL DEFAULT false,
  start_time time,
  end_time time,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  push_processed_at timestamptz,
  push_attempts integer NOT NULL DEFAULT 0,
  push_last_error text,
  onesignal_notification_id text,
  CHECK ((start_time IS NULL) = (end_time IS NULL))
);
ALTER TABLE public.schedule_change_notifications ADD COLUMN IF NOT EXISTS push_processed_at timestamptz;
ALTER TABLE public.schedule_change_notifications ADD COLUMN IF NOT EXISTS push_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE public.schedule_change_notifications ADD COLUMN IF NOT EXISTS push_last_error text;
ALTER TABLE public.schedule_change_notifications ADD COLUMN IF NOT EXISTS onesignal_notification_id text;
ALTER TABLE public.schedule_change_notifications ADD COLUMN IF NOT EXISTS day_of_week integer;
ALTER TABLE public.schedule_change_notifications ALTER COLUMN session_date DROP NOT NULL;
ALTER TABLE public.schedule_change_notifications DROP CONSTRAINT IF EXISTS schedule_change_notifications_event_type_check;
ALTER TABLE public.schedule_change_notifications ADD CONSTRAINT schedule_change_notifications_event_type_check
  CHECK (event_type IN ('session_cancelled','session_changed','session_restored','student_time_changed','student_time_unassigned'));
ALTER TABLE public.schedule_change_notifications DROP CONSTRAINT IF EXISTS schedule_change_notifications_day_of_week_check;
ALTER TABLE public.schedule_change_notifications ADD CONSTRAINT schedule_change_notifications_day_of_week_check
  CHECK (day_of_week IS NULL OR day_of_week BETWEEN 1 AND 7);
CREATE INDEX IF NOT EXISTS schedule_change_notifications_parent_created_idx
  ON public.schedule_change_notifications(parent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS schedule_change_notifications_pending_push_idx
  ON public.schedule_change_notifications(created_at) WHERE push_processed_at IS NULL AND push_attempts < 6;

ALTER TABLE public.schedule_change_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schedule_change_notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.schedule_change_notifications TO authenticated;
GRANT UPDATE (read_at) ON public.schedule_change_notifications TO authenticated;
DROP POLICY IF EXISTS schedule_change_notifications_parent_read ON public.schedule_change_notifications;
CREATE POLICY schedule_change_notifications_parent_read
  ON public.schedule_change_notifications FOR SELECT TO authenticated
  USING (parent_id = auth.uid());
DROP POLICY IF EXISTS schedule_change_notifications_parent_mark_read ON public.schedule_change_notifications;
CREATE POLICY schedule_change_notifications_parent_mark_read
  ON public.schedule_change_notifications FOR UPDATE TO authenticated
  USING (parent_id = auth.uid())
  WITH CHECK (parent_id = auth.uid());

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION private.enqueue_schedule_change_notifications()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $$
DECLARE
  v_class_id uuid;
  v_date date;
  v_cancelled boolean;
  v_start time;
  v_end time;
  v_note text;
  v_event text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_class_id := OLD.class_id;
    v_date := OLD.exception_date;
    v_event := 'session_restored';
    v_cancelled := false;
    v_start := NULL;
    v_end := NULL;
    v_note := NULL;
  ELSE
    IF TG_OP = 'UPDATE'
       AND (OLD.is_cancelled, OLD.override_start_time, OLD.override_end_time, OLD.note)
           IS NOT DISTINCT FROM
           (NEW.is_cancelled, NEW.override_start_time, NEW.override_end_time, NEW.note) THEN
      RETURN NEW;
    END IF;
    v_class_id := NEW.class_id;
    v_date := NEW.exception_date;
    v_cancelled := NEW.is_cancelled AND NEW.override_start_time IS NULL;
    v_event := CASE WHEN v_cancelled THEN 'session_cancelled' ELSE 'session_changed' END;
    v_start := NEW.override_start_time;
    v_end := NEW.override_end_time;
    v_note := NULLIF(btrim(NEW.note), '');
  END IF;

  INSERT INTO public.schedule_change_notifications
    (parent_id, child_id, class_id, session_date, event_type, is_cancelled, start_time, end_time, note)
  SELECT DISTINCT pcr.parent_id, cir.child_id, v_class_id, v_date, v_event, v_cancelled, v_start, v_end, v_note
  FROM public.child_instructor_relationships cir
  JOIN public.parent_child_relationships pcr ON pcr.child_id = cir.child_id
  WHERE cir.class_id = v_class_id AND cir.status IN ('active','pending');
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS class_schedule_exception_parent_notice ON public.class_schedule_exceptions;
CREATE TRIGGER class_schedule_exception_parent_notice
  AFTER INSERT OR UPDATE OR DELETE ON public.class_schedule_exceptions
  FOR EACH ROW EXECUTE FUNCTION private.enqueue_schedule_change_notifications();
REVOKE ALL ON FUNCTION private.enqueue_schedule_change_notifications() FROM PUBLIC, anon, authenticated;

-- Preserve the checked assignment RPC and atomically create a parent notice when
-- an instructor changes one student's recurring weekly placement.
CREATE OR REPLACE FUNCTION public.assign_class_slot(p_class_id uuid,p_child_id uuid,p_day_of_week integer,p_slot_start time) RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $$
DECLARE
  c public.classes%ROWTYPE;
  v_interval integer;
  v_previous_start time;
  v_primary_start time;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_day_of_week IS NULL OR p_day_of_week < 1 OR p_day_of_week > 7 OR p_child_id IS NULL THEN
    RAISE EXCEPTION 'Student and valid weekday are required';
  END IF;
  SELECT * INTO c FROM public.classes WHERE id=p_class_id AND instructor_id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.child_instructor_relationships WHERE class_id=p_class_id AND child_id=p_child_id AND instructor_id=auth.uid() AND status IN ('active','pending')) THEN
    RAISE EXCEPTION 'Student is not enrolled in this Course';
  END IF;
  SELECT slot_interval_minutes INTO v_interval FROM public.classes WHERE id=p_class_id;
  SELECT slot_start_time INTO v_previous_start FROM public.class_slot_assignments WHERE class_id=p_class_id AND child_id=p_child_id AND day_of_week=p_day_of_week;
  IF p_slot_start IS NULL THEN
    DELETE FROM public.class_slot_assignments WHERE class_id=p_class_id AND child_id=p_child_id AND day_of_week=p_day_of_week;
  ELSE
    INSERT INTO public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time)
    VALUES(p_class_id,p_child_id,p_day_of_week,p_slot_start)
    ON CONFLICT(class_id,child_id,day_of_week) DO UPDATE SET slot_start_time=excluded.slot_start_time;
  END IF;
  SELECT min(slot_start_time) INTO v_primary_start FROM public.class_slot_assignments WHERE class_id=p_class_id AND child_id=p_child_id;
  UPDATE public.child_instructor_relationships SET slot_start_time=v_primary_start WHERE class_id=p_class_id AND child_id=p_child_id AND instructor_id=auth.uid();

  IF v_previous_start IS DISTINCT FROM p_slot_start THEN
    INSERT INTO public.schedule_change_notifications
      (parent_id,child_id,class_id,day_of_week,event_type,is_cancelled,start_time,end_time,note)
    SELECT DISTINCT pcr.parent_id,p_child_id,p_class_id,p_day_of_week,
      CASE WHEN p_slot_start IS NULL THEN 'student_time_unassigned' ELSE 'student_time_changed' END,
      false,p_slot_start,
      CASE WHEN p_slot_start IS NOT NULL AND v_interval IS NOT NULL THEN p_slot_start+make_interval(mins=>v_interval) ELSE NULL END,
      NULL
    FROM public.parent_child_relationships pcr WHERE pcr.child_id=p_child_id;
  END IF;
  RETURN json_build_object('child_id',p_child_id,'class_id',p_class_id,'day_of_week',p_day_of_week,'slot_start_time',p_slot_start);
END;
$$;
REVOKE ALL ON FUNCTION public.assign_class_slot(uuid,uuid,integer,time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_class_slot(uuid,uuid,integer,time) TO authenticated;

COMMIT;
