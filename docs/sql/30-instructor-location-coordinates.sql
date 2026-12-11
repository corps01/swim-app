-- Add optional map coordinates to reusable instructor locations.
-- Safe to re-run.
ALTER TABLE public.instructor_locations
  ADD COLUMN IF NOT EXISTS lat double precision,
  ADD COLUMN IF NOT EXISTS lng double precision;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'instructor_locations_coordinates_pair'
      AND conrelid = 'public.instructor_locations'::regclass
  ) THEN
    ALTER TABLE public.instructor_locations
      ADD CONSTRAINT instructor_locations_coordinates_pair
      CHECK ((lat IS NULL AND lng IS NULL) OR (lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180));
  END IF;
END $$;
