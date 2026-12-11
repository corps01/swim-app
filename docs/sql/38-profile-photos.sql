-- Private account and swimmer profile photos. Safe to re-run.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_path text;
ALTER TABLE public.children ADD COLUMN IF NOT EXISTS avatar_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('profile-photos', 'profile-photos', false, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DROP POLICY IF EXISTS profile_photos_select ON storage.objects;
CREATE POLICY profile_photos_select ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'profile-photos' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    (storage.foldername(name))[1] = 'children' AND (
      public.auth_user_is_parent_of_child(((storage.foldername(name))[2])::uuid) OR
      public.auth_user_is_instructor_for_child(((storage.foldername(name))[2])::uuid)
    )
  )
);

DROP POLICY IF EXISTS profile_photos_insert ON storage.objects;
CREATE POLICY profile_photos_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'profile-photos' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    (storage.foldername(name))[1] = 'children' AND public.auth_user_is_parent_of_child(((storage.foldername(name))[2])::uuid)
  )
);

DROP POLICY IF EXISTS profile_photos_update ON storage.objects;
CREATE POLICY profile_photos_update ON storage.objects FOR UPDATE TO authenticated USING (
  bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text
) WITH CHECK (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS profile_photos_delete ON storage.objects;
CREATE POLICY profile_photos_delete ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'profile-photos' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    (storage.foldername(name))[1] = 'children' AND public.auth_user_is_parent_of_child(((storage.foldername(name))[2])::uuid)
  )
);
