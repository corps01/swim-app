-- Instructors add swimmers to their own classes. Run after 02 and 13. Idempotent.
--
-- Until now only parents could insert enrollments (cir_insert_parent, via a class code).
-- This lets an instructor enroll a swimmer who is already linked to them (any status)
-- into another class they own, from /instructor/classes/:id/manage.

DROP POLICY IF EXISTS "cir_insert_instructor" ON public.child_instructor_relationships;
CREATE POLICY "cir_insert_instructor"
  ON public.child_instructor_relationships FOR INSERT
  TO authenticated
  WITH CHECK (
    instructor_id = auth.uid()
    AND class_id IS NOT NULL
    AND public.enrollment_class_matches_instructor(class_id, instructor_id)
    AND public.auth_user_is_instructor_for_child(child_id)
  );
