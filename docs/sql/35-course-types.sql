BEGIN;

CREATE TABLE IF NOT EXISTS public.course_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 5 AND 60),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$ BEGIN
  ALTER TABLE public.course_types ADD CONSTRAINT course_types_id_instructor_unique UNIQUE (id, instructor_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS course_types_instructor_name_unique
  ON public.course_types (instructor_id, lower(btrim(name)));

ALTER TABLE public.course_types ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_types FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_types TO authenticated;

DROP POLICY IF EXISTS course_types_select_own ON public.course_types;
CREATE POLICY course_types_select_own ON public.course_types
  FOR SELECT TO authenticated USING (instructor_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS course_types_insert_own ON public.course_types;
CREATE POLICY course_types_insert_own ON public.course_types
  FOR INSERT TO authenticated WITH CHECK (instructor_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS course_types_update_own ON public.course_types;
CREATE POLICY course_types_update_own ON public.course_types
  FOR UPDATE TO authenticated USING (instructor_id = (SELECT auth.uid()))
  WITH CHECK (instructor_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS course_types_delete_own ON public.course_types;
CREATE POLICY course_types_delete_own ON public.course_types
  FOR DELETE TO authenticated USING (instructor_id = (SELECT auth.uid()));

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS course_type_id uuid;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS course_type_name text;
CREATE INDEX IF NOT EXISTS classes_course_type_id_idx ON public.classes(course_type_id);
DO $$ BEGIN
  ALTER TABLE public.classes ADD CONSTRAINT classes_course_type_owner_fk
    FOREIGN KEY (course_type_id, instructor_id)
    REFERENCES public.course_types(id, instructor_id) ON DELETE SET NULL (course_type_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.sync_course_type_name()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  UPDATE public.classes SET course_type_name=NEW.name WHERE course_type_id=NEW.id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.sync_course_type_name() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS course_types_sync_name ON public.course_types;
CREATE TRIGGER course_types_sync_name AFTER UPDATE OF name ON public.course_types
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name)
  EXECUTE FUNCTION public.sync_course_type_name();

CREATE OR REPLACE FUNCTION public.create_class_with_course_type(
 p_name text,p_location text DEFAULT NULL,p_timezone text DEFAULT 'UTC',p_max_capacity integer DEFAULT NULL,
 p_schedule jsonb DEFAULT NULL,p_price numeric DEFAULT NULL,p_currency text DEFAULT 'USD',
 p_payment_terms_notes text DEFAULT NULL,p_payment_schedule jsonb DEFAULT NULL,p_course_type_id uuid DEFAULT NULL
) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE result json; class_id uuid;
BEGIN
 IF p_course_type_id IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM public.course_types WHERE id=p_course_type_id AND instructor_id=(SELECT auth.uid())
 ) THEN RAISE EXCEPTION 'Choose one of your saved Course types'; END IF;
 result:=public.create_class_with_payment_schedule(p_name,p_location,p_timezone,p_max_capacity,p_schedule,p_price,p_currency,p_payment_terms_notes,p_payment_schedule);
 class_id:=(result->>'id')::uuid;
 UPDATE public.classes SET course_type_id=p_course_type_id,
   course_type_name=(SELECT name FROM public.course_types WHERE id=p_course_type_id)
 WHERE id=class_id AND instructor_id=(SELECT auth.uid());
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 SELECT row_to_json(c) INTO result FROM public.classes c WHERE c.id=class_id;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.update_class_with_course_type(
 p_class_id uuid,p_name text,p_location text DEFAULT NULL,p_timezone text DEFAULT NULL,p_max_capacity integer DEFAULT NULL,
 p_schedule jsonb DEFAULT NULL,p_price numeric DEFAULT NULL,p_currency text DEFAULT 'USD',
 p_payment_terms_notes text DEFAULT NULL,p_payment_schedule jsonb DEFAULT NULL,p_course_type_id uuid DEFAULT NULL
) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE result json;
BEGIN
 IF p_course_type_id IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM public.course_types WHERE id=p_course_type_id AND instructor_id=(SELECT auth.uid())
 ) THEN RAISE EXCEPTION 'Choose one of your saved Course types'; END IF;
 result:=public.update_class_with_payment_schedule(p_class_id,p_name,p_location,p_timezone,p_max_capacity,p_schedule,p_price,p_currency,p_payment_terms_notes,p_payment_schedule);
 UPDATE public.classes SET course_type_id=p_course_type_id,
   course_type_name=(SELECT name FROM public.course_types WHERE id=p_course_type_id)
 WHERE id=p_class_id AND instructor_id=(SELECT auth.uid());
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 SELECT row_to_json(c) INTO result FROM public.classes c WHERE c.id=p_class_id;
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.create_class_with_course_type(text,text,text,integer,jsonb,numeric,text,text,jsonb,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.update_class_with_course_type(uuid,text,text,text,integer,jsonb,numeric,text,text,jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_class_with_course_type(text,text,text,integer,jsonb,numeric,text,text,jsonb,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_class_with_course_type(uuid,text,text,text,integer,jsonb,numeric,text,text,jsonb,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_class_by_code(p_code text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE normalized text:=upper(trim(p_code)); result json;
BEGIN
 IF normalized IS NULL OR char_length(normalized)<>6 THEN RETURN NULL; END IF;
 SELECT json_build_object('id',c.id,'instructor_id',c.instructor_id,'name',c.name,'class_code',c.class_code,
  'instructor_name',p.full_name,'location',c.location,'schedule_details',c.schedule_details,'price',c.price,'currency',c.currency,
  'payment_terms_notes',c.payment_terms_notes,'payment_schedule',c.payment_schedule,
  'course_type_name',coalesce(c.course_type_name,ct.name),
  'max_capacity',c.max_capacity,'status',CASE WHEN c.status='open' AND c.max_capacity IS NOT NULL AND (SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending'))+(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())>=c.max_capacity THEN 'full' ELSE c.status END,
  'booked_count',(SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending')),
  'spots_left',CASE WHEN c.max_capacity IS NULL THEN NULL ELSE greatest(0,c.max_capacity-(SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending'))-(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())) END,
  'booking_opens_at',c.booking_opens_at,'booking_closes_at',c.booking_closes_at,'age_min',c.age_min,'age_max',c.age_max,'waitlist_enabled',c.waitlist_enabled)
 INTO result FROM public.classes c JOIN public.profiles p ON p.id=c.instructor_id
 LEFT JOIN public.course_types ct ON ct.id=c.course_type_id WHERE c.class_code=normalized LIMIT 1;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_class_by_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_class_by_code(text) TO anon,authenticated;

COMMIT;
