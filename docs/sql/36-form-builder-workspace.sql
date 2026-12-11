-- Per-form field presentation and private form logos. Run after 35.
-- Re-runnable. Existing question text and submission snapshots remain valid.
BEGIN;

ALTER TABLE public.form_templates
  ADD COLUMN IF NOT EXISTS logo_path text;

ALTER TABLE public.form_template_questions
  ADD COLUMN IF NOT EXISTS display_label text,
  ADD COLUMN IF NOT EXISTS placeholder_text text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS textarea_rows integer NOT NULL DEFAULT 4;

ALTER TABLE public.form_templates
  DROP CONSTRAINT IF EXISTS form_templates_logo_path_length;
ALTER TABLE public.form_templates
  ADD CONSTRAINT form_templates_logo_path_length
  CHECK (logo_path IS NULL OR length(logo_path) <= 512);

ALTER TABLE public.form_template_questions
  DROP CONSTRAINT IF EXISTS form_template_questions_display_label_length;
ALTER TABLE public.form_template_questions
  ADD CONSTRAINT form_template_questions_display_label_length
  CHECK (display_label IS NULL OR length(display_label) BETWEEN 1 AND 200);

ALTER TABLE public.form_template_questions
  DROP CONSTRAINT IF EXISTS form_template_questions_placeholder_length;
ALTER TABLE public.form_template_questions
  ADD CONSTRAINT form_template_questions_placeholder_length
  CHECK (length(placeholder_text) <= 500);

ALTER TABLE public.form_template_questions
  DROP CONSTRAINT IF EXISTS form_template_questions_textarea_rows_range;
ALTER TABLE public.form_template_questions
  ADD CONSTRAINT form_template_questions_textarea_rows_range
  CHECK (textarea_rows BETWEEN 3 AND 10);

COMMIT;
