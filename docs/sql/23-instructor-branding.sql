-- Per-instructor business identity and terminology. Run after 22.
-- Re-runnable. Logos stay private and are exposed only to the owner and linked parents.
BEGIN;

CREATE TABLE IF NOT EXISTS public.instructor_branding (
  instructor_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name text NOT NULL DEFAULT '' CHECK (length(business_name) <= 120),
  logo_path text,
  student_term_singular text NOT NULL DEFAULT 'student' CHECK (length(student_term_singular) BETWEEN 1 AND 40),
  student_term_plural text NOT NULL DEFAULT 'students' CHECK (length(student_term_plural) BETWEEN 1 AND 40),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.instructor_branding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.instructor_branding FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.instructor_branding TO authenticated;

CREATE OR REPLACE FUNCTION public.auth_user_is_instructor()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'instructor');
$$;
REVOKE ALL ON FUNCTION public.auth_user_is_instructor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.auth_user_is_instructor() TO authenticated;

DROP POLICY IF EXISTS instructor_branding_read ON public.instructor_branding;
CREATE POLICY instructor_branding_read ON public.instructor_branding FOR SELECT TO authenticated
  USING (
    instructor_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.child_instructor_relationships cir
      JOIN public.parent_child_relationships pcr ON pcr.child_id = cir.child_id
      WHERE cir.instructor_id = instructor_branding.instructor_id
        AND pcr.parent_id = auth.uid()
        AND cir.status IN ('active', 'pending')
    )
  );

DROP POLICY IF EXISTS instructor_branding_write ON public.instructor_branding;
CREATE POLICY instructor_branding_write ON public.instructor_branding FOR INSERT TO authenticated
  WITH CHECK (instructor_id = auth.uid() AND public.auth_user_is_instructor());

DROP POLICY IF EXISTS instructor_branding_update ON public.instructor_branding;
CREATE POLICY instructor_branding_update ON public.instructor_branding FOR UPDATE TO authenticated
  USING (instructor_id = auth.uid() AND public.auth_user_is_instructor())
  WITH CHECK (instructor_id = auth.uid() AND public.auth_user_is_instructor());

INSERT INTO storage.buckets (id, name, public)
VALUES ('instructor-branding', 'instructor-branding', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS instructor_branding_logo_read ON storage.objects;
CREATE POLICY instructor_branding_logo_read ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'instructor-branding'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.child_instructor_relationships cir
        JOIN public.parent_child_relationships pcr ON pcr.child_id = cir.child_id
        WHERE cir.instructor_id = ((storage.foldername(name))[1])::uuid
          AND pcr.parent_id = auth.uid()
          AND cir.status IN ('active', 'pending')
      )
    )
  );

DROP POLICY IF EXISTS instructor_branding_logo_write ON storage.objects;
CREATE POLICY instructor_branding_logo_write ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'instructor-branding'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.auth_user_is_instructor()
  );

DROP POLICY IF EXISTS instructor_branding_logo_update ON storage.objects;
CREATE POLICY instructor_branding_logo_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'instructor-branding' AND (storage.foldername(name))[1] = auth.uid()::text AND public.auth_user_is_instructor())
  WITH CHECK (bucket_id = 'instructor-branding' AND (storage.foldername(name))[1] = auth.uid()::text AND public.auth_user_is_instructor());

DROP POLICY IF EXISTS instructor_branding_logo_delete ON storage.objects;
CREATE POLICY instructor_branding_logo_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'instructor-branding' AND (storage.foldername(name))[1] = auth.uid()::text AND public.auth_user_is_instructor());

COMMIT;
