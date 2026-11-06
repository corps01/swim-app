-- Scope signature writes to the swimmer's own enrollment and keep daily row identity fixed.
BEGIN;

CREATE OR REPLACE FUNCTION public.auth_user_can_sign_for_swimmer(
  p_child_id uuid,
  p_class_id uuid,
  p_template_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT public.auth_user_is_parent_of_child(p_child_id)
    AND EXISTS (
      SELECT 1
      FROM public.child_instructor_relationships cir
      JOIN public.class_forms cf ON cf.class_id = cir.class_id
      JOIN public.form_templates ft ON ft.id = cf.template_id
      WHERE cir.child_id = p_child_id
        AND cir.class_id = p_class_id
        AND cir.status IN ('active', 'pending')
        AND cf.template_id = p_template_id
        AND ft.is_active
    );
$$;

REVOKE ALL ON FUNCTION public.auth_user_can_sign_for_swimmer(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_user_can_sign_for_swimmer(uuid, uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "form_submissions_parent_insert" ON public.form_submissions;
CREATE POLICY "form_submissions_parent_insert"
  ON public.form_submissions FOR INSERT TO authenticated
  WITH CHECK (
    signed_by = auth.uid()
    AND public.auth_user_can_sign_for_swimmer(child_id, class_id, template_id)
  );

DROP POLICY IF EXISTS "form_submissions_parent_update" ON public.form_submissions;
CREATE POLICY "form_submissions_parent_update"
  ON public.form_submissions FOR UPDATE TO authenticated
  USING (
    session_date IS NOT NULL
    AND public.auth_user_can_sign_for_swimmer(child_id, class_id, template_id)
  )
  WITH CHECK (
    signed_by = auth.uid()
    AND session_date IS NOT NULL
    AND public.auth_user_can_sign_for_swimmer(child_id, class_id, template_id)
  );

REVOKE UPDATE ON public.form_submissions FROM authenticated;
GRANT UPDATE (signed_by, answers_json, legal_text_snapshot, signature_data_url, signed_at)
  ON public.form_submissions TO authenticated;

COMMIT;
