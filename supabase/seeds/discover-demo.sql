-- Opt-in seed. Run in the intended project as a database administrator.
-- The reserved .invalid addresses and absent passwords make these display-only Auth records.
-- Requires 41. Republishes only the seeded demo listings and venues.
DO $seed$
DECLARE
  teacher record;
  venue record;
  course record;
  teacher_email text;
  teacher_id uuid;
  course_id uuid;
  course_type_id uuid;
  created_course json;
  listings jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('splashpass.discover-demo.v1'));

  FOR teacher IN SELECT * FROM (VALUES
    ('maya', 'Maya Chen', 'Water confidence for young swimmers'),
    ('jordan', 'Jordan Ellis', 'Stroke technique and swimming for fitness'),
    ('leo', 'Leo Martinez', 'Small-group instruction for beginners')
  ) AS t(slug, name, headline)
  LOOP
    teacher_email := 'splashpass-discover-' || teacher.slug || '@example.invalid';
    SELECT id INTO teacher_id FROM auth.users
    WHERE email = teacher_email AND raw_app_meta_data->>'splashpass_seed' = 'discover-demo-v1';

    IF teacher_id IS NULL THEN
      IF EXISTS (SELECT 1 FROM auth.users WHERE email = teacher_email) THEN
        RAISE EXCEPTION 'Reserved demo address already belongs to another account';
      END IF;
      teacher_id := gen_random_uuid();
      INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      VALUES (teacher_id, 'authenticated', 'authenticated', teacher_email,
        jsonb_build_object('splashpass_seed', 'discover-demo-v1'),
        jsonb_build_object('role', 'instructor', 'full_name', teacher.name), now(), now());
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = teacher_id AND role = 'instructor') THEN
      RAISE EXCEPTION 'Instructor profile was not created by the Auth trigger';
    END IF;

    FOR venue IN SELECT * FROM (VALUES
      ('maya', 'Cedar Pool', 'Central Columbus', 39.984, -83.006),
      ('maya', 'Willow Swim Studio', 'South Columbus', 39.931, -83.013),
      ('jordan', 'Willow Swim Studio', 'South Columbus', 39.931, -83.013),
      ('jordan', 'Oak Aquatic Center', 'East Columbus', 39.969, -82.950),
      ('leo', 'Oak Aquatic Center', 'East Columbus', 39.969, -82.950)
    ) AS v(slug, name, area, lat, lng) WHERE slug = teacher.slug
    LOOP
      INSERT INTO public.instructor_locations (instructor_id, name, notes, lat, lng)
      SELECT teacher_id, venue.name, 'Fictional demo venue · ' || venue.area, venue.lat, venue.lng
      WHERE NOT EXISTS (SELECT 1 FROM public.instructor_locations AS l WHERE l.instructor_id = teacher_id AND l.name = venue.name);
    END LOOP;

    PERFORM set_config('request.jwt.claim.sub', teacher_id::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', teacher_id, 'role', 'authenticated')::text, true);
    listings := '[]'::jsonb;

    FOR course IN SELECT * FROM (VALUES
      ('maya', 'Water confidence', 'Cedar Pool', 20, 35, 1, 2, '16:00', '17:00', 'Private Sessions for kids'),
      ('maya', 'First strokes', 'Willow Swim Studio', 30, 24, 4, 6, '10:00', '11:00', 'Small group Sessions for kids'),
      ('jordan', 'Stroke clinic', 'Oak Aquatic Center', 45, 48, 4, 6, '11:00', '12:30', 'Group technique Sessions for teens'),
      ('jordan', 'Adult technique', 'Willow Swim Studio', 30, 60, 1, 3, '18:00', '19:00', 'Private technique Sessions for adults'),
      ('leo', 'Swim basics', 'Oak Aquatic Center', 30, 28, 4, 6, '09:00', '10:00', 'Small group Sessions for kids')
    ) AS c(slug, name, venue_name, minutes, price, capacity, weekday, starts, ends, description)
    WHERE slug = teacher.slug
    LOOP
      SELECT c.id INTO course_id FROM public.classes c
      WHERE c.instructor_id = teacher_id AND c.name = course.name || ' (Demo)'
      ORDER BY c.created_at LIMIT 1;

      IF course_id IS NULL THEN
        INSERT INTO public.course_types (instructor_id, name, duration_minutes)
        VALUES (teacher_id, course.name, course.minutes)
        ON CONFLICT DO NOTHING;
        SELECT t.id INTO STRICT course_type_id FROM public.course_types t
        WHERE t.instructor_id = teacher_id AND lower(btrim(t.name)) = lower(course.name);

        created_course := public.create_class_with_course_type(
          p_name := course.name || ' (Demo)',
          p_location := course.venue_name,
          p_timezone := 'America/New_York',
          p_max_capacity := course.capacity * 2,
          p_price := course.price,
          p_course_type_id := course_type_id,
          p_schedule := jsonb_build_object(
            'days_of_week', jsonb_build_array(course.weekday),
            'start_time', course.starts, 'end_time', course.ends,
            'slot_interval_minutes', course.minutes,
            'effective_from', '2027-06-01', 'effective_until', '2027-07-31',
            'capacity_by_day', jsonb_build_object(course.weekday::text, course.capacity)
          )
        );
        course_id := (created_course->>'id')::uuid;
      END IF;

      UPDATE public.instructor_locations f SET is_public=true,city='Columbus',
        address=coalesce(f.address,'100 Demo Lane (fictional)')
        WHERE f.instructor_id=teacher_id AND f.name=course.venue_name;
      UPDATE public.classes SET is_public=true,session_format=CASE WHEN course.capacity>1 THEN 'Group' ELSE 'Private' END,
        facility_id=(SELECT f.id FROM public.instructor_locations f WHERE f.instructor_id=teacher_id AND f.name=course.venue_name LIMIT 1)
        WHERE id=course_id AND instructor_id=teacher_id;
      UPDATE public.class_schedule_rules r SET is_public=true,facility_id=c.facility_id
        FROM public.classes c WHERE c.id=course_id AND r.class_id=c.id AND c.instructor_id=teacher_id;

      listings := listings || jsonb_build_array(jsonb_build_object(
        'class_id', course_id, 'description', 'Fictional demo offering. ' || course.description || '.'
      ));
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM public.instructor_public_pages WHERE instructor_id = teacher_id) THEN
      PERFORM public.save_instructor_public_page(
        'Demo instructor · ' || teacher.headline,
        'Fictional Columbus instructor for the SplashPass demo.',
        true,
        listings
      );
    END IF;
  END LOOP;
END;
$seed$;
