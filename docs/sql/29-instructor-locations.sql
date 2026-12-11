-- SplashPass 29 — instructor-configured locations
-- Safe to re-run.
CREATE TABLE IF NOT EXISTS public.instructor_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT instructor_locations_name_nonempty CHECK (char_length(btrim(name)) > 0)
);

CREATE INDEX IF NOT EXISTS instructor_locations_instructor_idx ON public.instructor_locations (instructor_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.instructor_locations TO authenticated;
ALTER TABLE public.instructor_locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "instructor_locations_owner_all" ON public.instructor_locations;
CREATE POLICY "instructor_locations_owner_all" ON public.instructor_locations
  FOR ALL TO authenticated
  USING (instructor_id = auth.uid())
  WITH CHECK (instructor_id = auth.uid());
