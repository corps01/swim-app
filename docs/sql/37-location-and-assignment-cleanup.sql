-- SplashPass 37 — remove unused live-only location coordinates and a covered slot index.
-- Safe to re-run after 30 and 24. Refuse to discard legacy coordinate values.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'instructor_locations'
      AND column_name IN ('latitude', 'longitude')
  ) AND EXISTS (
    SELECT 1 FROM public.instructor_locations AS location
    WHERE to_jsonb(location)->>'latitude' IS NOT NULL
       OR to_jsonb(location)->>'longitude' IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Legacy instructor location coordinates contain data; reconcile them with lat/lng before migration 37';
  END IF;
END $$;

ALTER TABLE public.instructor_locations
  DROP COLUMN IF EXISTS latitude,
  DROP COLUMN IF EXISTS longitude;

-- Both retained indexes start with class_id; the child_id-only index stays.
DO $$
BEGIN
  IF to_regclass('public.class_slot_assignments_child_day_unique') IS NOT NULL
     AND to_regclass('public.class_slot_assignments_occupancy_idx') IS NOT NULL THEN
    DROP INDEX IF EXISTS public.class_slot_assignments_class_id_idx;
  END IF;
END $$;
