-- Public instructor previews. Run after 12-class-pricing, 12-class-slots and 16.
-- Re-runnable. Only explicitly published profiles and selected courses are exposed.
BEGIN;
CREATE TABLE IF NOT EXISTS public.instructor_public_pages (
  instructor_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  headline text NOT NULL DEFAULT '' CHECK (length(headline) <= 120),
  bio text NOT NULL DEFAULT '' CHECK (length(bio) <= 3000),
  published boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS public.public_course_listings (
  class_id uuid PRIMARY KEY REFERENCES public.classes(id) ON DELETE CASCADE,
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 3000)
);
ALTER TABLE public.instructor_public_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_course_listings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.instructor_public_pages, public.public_course_listings FROM anon, authenticated;
GRANT SELECT ON public.instructor_public_pages, public.public_course_listings TO authenticated;
DROP POLICY IF EXISTS public_page_owner_read ON public.instructor_public_pages;
CREATE POLICY public_page_owner_read ON public.instructor_public_pages FOR SELECT TO authenticated
  USING (instructor_id = auth.uid());
DROP POLICY IF EXISTS public_course_owner_read ON public.public_course_listings;
CREATE POLICY public_course_owner_read ON public.public_course_listings FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.instructor_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.save_instructor_public_page(p_headline text, p_bio text, p_published boolean, p_courses jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'instructor') THEN
    RAISE EXCEPTION 'An instructor account is required';
  END IF;
  -- Serialize edits from multiple devices before replacing the selected courses.
  PERFORM 1 FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF p_courses IS NULL OR jsonb_typeof(p_courses) <> 'array' THEN
    RAISE EXCEPTION 'Courses must be an array';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_courses) item
    WHERE NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = (item->>'class_id')::uuid AND c.instructor_id = auth.uid())
  ) THEN RAISE EXCEPTION 'Only your own courses can be published'; END IF;
  INSERT INTO public.instructor_public_pages (instructor_id, headline, bio, published)
  VALUES (auth.uid(), btrim(p_headline), btrim(p_bio), p_published)
  ON CONFLICT (instructor_id) DO UPDATE SET headline = EXCLUDED.headline, bio = EXCLUDED.bio, published = EXCLUDED.published;
  DELETE FROM public.public_course_listings l USING public.classes c
  WHERE l.class_id = c.id AND c.instructor_id = auth.uid();
  INSERT INTO public.public_course_listings (class_id, description)
  SELECT (item->>'class_id')::uuid, coalesce(item->>'description', '') FROM jsonb_array_elements(p_courses) item;
END;
$$;
REVOKE ALL ON FUNCTION public.save_instructor_public_page(text, text, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_instructor_public_page(text, text, boolean, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_instructor_page(p_instructor_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'instructor_id', p.id, 'name', p.full_name, 'headline', page.headline, 'bio', page.bio,
    'courses', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'description', listing.description,
        'class_code', c.class_code, 'location', c.location, 'timezone', c.timezone,
        'price', c.price, 'currency', c.currency, 'payment_terms', c.payment_terms_notes,
        'slot_minutes', c.slot_interval_minutes,
        'full', c.max_capacity IS NOT NULL AND c.max_capacity <= (
          SELECT count(*) FROM public.child_instructor_relationships cir
          WHERE cir.class_id = c.id AND cir.status IN ('active', 'pending')),
        'schedule', coalesce((
          SELECT jsonb_agg(jsonb_build_object('day', r.day_of_week, 'start', r.start_time,
            'end', r.end_time, 'from', r.effective_from, 'until', r.effective_until)
            ORDER BY r.day_of_week, r.start_time)
          FROM public.class_schedule_rules r WHERE r.class_id = c.id
            AND (r.effective_until IS NULL OR r.effective_until >= (now() AT TIME ZONE c.timezone)::date)
        ), '[]'::jsonb),
        'slots', coalesce((
          SELECT jsonb_agg(jsonb_build_object('start', slots.start_time, 'days', slots.days) ORDER BY slots.start_time)
          FROM (
            SELECT tick::time AS start_time, array_agg(DISTINCT r.day_of_week ORDER BY r.day_of_week) AS days
            FROM public.class_schedule_rules r
            CROSS JOIN LATERAL generate_series(
              date '2000-01-01' + r.start_time,
              date '2000-01-01' + r.end_time - make_interval(mins => c.slot_interval_minutes),
              make_interval(mins => c.slot_interval_minutes)
            ) tick
            WHERE r.class_id = c.id AND c.slot_interval_minutes IS NOT NULL
              AND (r.effective_until IS NULL OR r.effective_until >= (now() AT TIME ZONE c.timezone)::date)
              AND NOT EXISTS (SELECT 1 FROM public.class_slot_assignments a
                WHERE a.class_id = c.id AND a.day_of_week = r.day_of_week AND a.slot_start_time = tick::time)
            GROUP BY tick::time
          ) slots
        ), '[]'::jsonb)
      ) ORDER BY c.name, c.id)
      FROM public.public_course_listings listing JOIN public.classes c ON c.id = listing.class_id
      WHERE c.instructor_id = p.id
    ), '[]'::jsonb)
  )
  FROM public.instructor_public_pages page JOIN public.profiles p ON p.id = page.instructor_id
  WHERE page.instructor_id = p_instructor_id AND page.published AND p.role = 'instructor';
$$;
REVOKE ALL ON FUNCTION public.get_public_instructor_page(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_instructor_page(uuid) TO anon, authenticated;
-- Keep invite rechecks and claims aligned with the preview's current/future rules.
CREATE OR REPLACE FUNCTION public.class_slot_valid_days(p_class_id uuid, p_slot_start time)
RETURNS SETOF integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public SET row_security = off AS $$
  SELECT DISTINCT r.day_of_week::integer
  FROM public.class_schedule_rules r JOIN public.classes c ON c.id = r.class_id
  WHERE r.class_id = p_class_id AND c.slot_interval_minutes IS NOT NULL
    AND (r.effective_until IS NULL OR r.effective_until >= (now() AT TIME ZONE c.timezone)::date)
    AND p_slot_start >= r.start_time
    AND (p_slot_start + make_interval(mins => c.slot_interval_minutes)) <= r.end_time
    AND MOD(EXTRACT(EPOCH FROM (p_slot_start - r.start_time))::integer, c.slot_interval_minutes * 60) = 0
  ORDER BY 1;
$$;
REVOKE ALL ON FUNCTION public.class_slot_valid_days(uuid, time) FROM PUBLIC, anon, authenticated;
COMMIT;
