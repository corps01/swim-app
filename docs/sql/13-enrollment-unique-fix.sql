-- Enrollment uniqueness: one row per swimmer per class. Run after 02. Idempotent.
--
-- The base child_instructor_relationships table predates these scripts and may
-- still carry a unique rule on (child_id, instructor_id) under a name that 02
-- did not drop. That rule blocks a swimmer from joining a second class with the
-- same instructor (the app reports "Child is already enrolled in this class").
-- This drops every unique rule on the table that does not include class_id.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT i.indexrelid::regclass AS index_name, c.conname
    FROM pg_index i
    LEFT JOIN pg_constraint c
      ON c.conindid = i.indexrelid
     AND c.conrelid = i.indrelid
     AND c.contype = 'u'
    WHERE i.indrelid = 'public.child_instructor_relationships'::regclass
      AND i.indisunique
      AND NOT i.indisprimary
      AND NOT EXISTS (
        SELECT 1
        FROM pg_attribute a
        WHERE a.attrelid = i.indrelid
          AND a.attnum = ANY (i.indkey)
          AND a.attname = 'class_id'
      )
  LOOP
    IF r.conname IS NOT NULL THEN
      RAISE NOTICE 'Dropping unique constraint %', r.conname;
      EXECUTE format('ALTER TABLE public.child_instructor_relationships DROP CONSTRAINT %I', r.conname);
    ELSE
      RAISE NOTICE 'Dropping unique index %', r.index_name;
      EXECUTE format('DROP INDEX %s', r.index_name);
    END IF;
  END LOOP;
END;
$$;

-- Fails with a duplicate-key error if the same swimmer already has two rows for
-- one class; delete the extra row, then re-run.
CREATE UNIQUE INDEX IF NOT EXISTS cir_child_class_unique
  ON public.child_instructor_relationships (child_id, class_id)
  WHERE class_id IS NOT NULL;

-- Expect exactly one row: cir_child_class_unique.
SELECT indexrelid::regclass AS unique_index, pg_get_indexdef(indexrelid) AS definition
FROM pg_index
WHERE indrelid = 'public.child_instructor_relationships'::regclass
  AND indisunique
  AND NOT indisprimary;
