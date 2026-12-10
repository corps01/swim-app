-- SplashPass 27: instructor reminder outcome counts. Apply after 09 and 26.
-- Read-only, rerunnable. Existing parent-only raw-log RLS and all write grants stay unchanged.
-- Provider subscription IDs, notification IDs, recipient IDs and error payloads are never returned.
CREATE OR REPLACE FUNCTION public.get_instructor_reminder_status(p_date date)
RETURNS TABLE (
  course_id uuid, child_id uuid, session_date date,
  pending_count bigint, sent_count bigint, failed_count bigint, last_attempt_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.role='instructor') THEN
    RAISE EXCEPTION 'Sign in with your instructor account' USING ERRCODE='42501';
  END IF;
  IF p_date IS NULL THEN RAISE EXCEPTION 'Choose a reminder date'; END IF;
  RETURN QUERY
    SELECT l.class_id, l.child_id, l.session_date,
      count(*) FILTER (WHERE l.status='pending'),
      count(*) FILTER (WHERE l.status='sent'),
      count(*) FILTER (WHERE l.status='failed'), max(l.updated_at)
    FROM public.form_reminders_log l
    JOIN public.classes c ON c.id=l.class_id AND c.instructor_id=actor
    WHERE l.session_date=p_date
    GROUP BY l.class_id,l.child_id,l.session_date;
END;
$$;
REVOKE ALL ON FUNCTION public.get_instructor_reminder_status(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_instructor_reminder_status(date) TO authenticated;
COMMENT ON FUNCTION public.get_instructor_reminder_status(date) IS
  'Owner-scoped BUDS reminder outcome counts only. Sent means provider accepted, not device delivery.';
