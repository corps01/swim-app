-- Add private photo storage for reusable instructor locations.
-- Safe to re-run.
ALTER TABLE public.instructor_locations
  ADD COLUMN IF NOT EXISTS photo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('instructor-branding', 'instructor-branding', false, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 2097152;

DROP POLICY IF EXISTS instructor_location_photos_read ON storage.objects;
CREATE POLICY instructor_location_photos_read ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'instructor-branding'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'locations'
    AND public.auth_user_is_instructor()
  );

DROP POLICY IF EXISTS instructor_location_photos_insert ON storage.objects;
CREATE POLICY instructor_location_photos_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'instructor-branding'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'locations'
    AND public.auth_user_is_instructor()
  );

DROP POLICY IF EXISTS instructor_location_photos_update ON storage.objects;
CREATE POLICY instructor_location_photos_update ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'instructor-branding'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'locations'
    AND public.auth_user_is_instructor()
  )
  WITH CHECK (
    bucket_id = 'instructor-branding'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'locations'
    AND public.auth_user_is_instructor()
  );

DROP POLICY IF EXISTS instructor_location_photos_delete ON storage.objects;
CREATE POLICY instructor_location_photos_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'instructor-branding'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] = 'locations'
    AND public.auth_user_is_instructor()
  );
