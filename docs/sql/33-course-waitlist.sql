-- Course booking controls and a FIFO waitlist layered on existing Course enrollment.
-- Apply after 32-course-payment-schedules.sql; 35-course-types.sql installs the final resolver.
-- A confirmed booking remains child_instructor_relationships; waitlist offers reserve capacity.
BEGIN;

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS booking_opens_at timestamptz;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS booking_closes_at timestamptz;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS cancellation_cutoff_hours integer NOT NULL DEFAULT 24;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS age_min integer;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS age_max integer;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open';
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS waitlist_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_locale text NOT NULL DEFAULT 'en';
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_preferred_locale_valid;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_preferred_locale_valid CHECK(preferred_locale IN ('en','es'));
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_booking_rules_valid;
ALTER TABLE public.classes ADD CONSTRAINT classes_booking_rules_valid CHECK (
 cancellation_cutoff_hours BETWEEN 0 AND 8760 AND
 (age_min IS NULL OR age_min BETWEEN 0 AND 120) AND
 (age_max IS NULL OR age_max BETWEEN 0 AND 120) AND
 (age_min IS NULL OR age_max IS NULL OR age_min<=age_max) AND
 (booking_opens_at IS NULL OR booking_closes_at IS NULL OR booking_opens_at<booking_closes_at) AND
 status IN ('draft','open','full','cancelled','completed')
);

CREATE TABLE IF NOT EXISTS public.course_waitlist_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
 parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 child_id uuid NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 position integer,
 status text NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','offered','accepted','expired','declined','removed')),
 offered_at timestamptz,
 offer_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(parent_id,request_id),
 CHECK(status<>'offered' OR (offered_at IS NOT NULL AND offer_expires_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS course_waitlist_one_active_child
 ON public.course_waitlist_entries(class_id,child_id) WHERE status IN ('waiting','offered');
CREATE INDEX IF NOT EXISTS course_waitlist_class_status_created_idx
 ON public.course_waitlist_entries(class_id,status,created_at,id);
CREATE INDEX IF NOT EXISTS course_waitlist_parent_status_idx
 ON public.course_waitlist_entries(parent_id,status,created_at DESC);

CREATE OR REPLACE FUNCTION public.course_waitlist_reindex(p_class_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 WITH ordered AS (SELECT id,row_number() OVER(ORDER BY position NULLS LAST,created_at,id)::integer AS n FROM public.course_waitlist_entries WHERE class_id=p_class_id AND status='waiting')
 UPDATE public.course_waitlist_entries e SET position=ordered.n,updated_at=now() FROM ordered WHERE e.id=ordered.id AND e.position IS DISTINCT FROM ordered.n;
$$;
REVOKE ALL ON FUNCTION public.course_waitlist_reindex(uuid) FROM PUBLIC,anon,authenticated;

-- Recheck all existing enrollment entry points against status, dates, age and reserved offers.
CREATE OR REPLACE FUNCTION public.enforce_class_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; current_count integer; held integer; accepted_offer boolean:=false; dob date;
BEGIN
 IF NEW.class_id IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO c FROM public.classes WHERE id=NEW.class_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 IF TG_OP='UPDATE' AND NEW.class_id IS DISTINCT FROM OLD.class_id AND OLD.status IN ('active','pending') THEN RAISE EXCEPTION 'Move enrollments through the booking flow'; END IF;
 IF NEW.instructor_id IS DISTINCT FROM c.instructor_id THEN RAISE EXCEPTION 'Course instructor does not match'; END IF;
 IF NEW.status NOT IN ('active','pending') OR (TG_OP='UPDATE' AND OLD.status IN ('active','pending') AND OLD.class_id=NEW.class_id) THEN RETURN NEW; END IF;
 IF c.status NOT IN ('open','full') THEN RAISE EXCEPTION 'Course is not accepting bookings'; END IF;
 IF c.booking_opens_at IS NOT NULL AND now()<c.booking_opens_at THEN RAISE EXCEPTION 'Booking is not open yet'; END IF;
 IF c.booking_closes_at IS NOT NULL AND now()>=c.booking_closes_at THEN RAISE EXCEPTION 'Booking is closed'; END IF;
 SELECT date_of_birth INTO dob FROM public.children WHERE id=NEW.child_id;
 IF c.age_min IS NOT NULL AND date_part('year',age((now() AT TIME ZONE c.timezone)::date,dob))<c.age_min THEN RAISE EXCEPTION 'Student does not meet the Course age range'; END IF;
 IF c.age_max IS NOT NULL AND date_part('year',age((now() AT TIME ZONE c.timezone)::date,dob))>c.age_max THEN RAISE EXCEPTION 'Student does not meet the Course age range'; END IF;
 SELECT count(*) INTO current_count FROM public.child_instructor_relationships WHERE class_id=NEW.class_id AND status IN ('active','pending') AND child_id IS DISTINCT FROM NEW.child_id;
 SELECT count(*) INTO held FROM public.course_waitlist_entries WHERE class_id=NEW.class_id AND status='offered' AND offer_expires_at>now();
 SELECT EXISTS(SELECT 1 FROM public.course_waitlist_entries WHERE class_id=NEW.class_id AND child_id=NEW.child_id AND status='accepted' AND parent_id=auth.uid()) INTO accepted_offer;
 IF c.status='full' AND NOT accepted_offer THEN RAISE EXCEPTION 'CLASS_FULL'; END IF;
 IF c.max_capacity IS NOT NULL AND current_count+held>=c.max_capacity AND NOT accepted_offer THEN RAISE EXCEPTION 'CLASS_FULL'; END IF;
 RETURN NEW;
END $$;

CREATE TABLE IF NOT EXISTS public.course_waitlist_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid REFERENCES public.course_waitlist_entries(id) ON DELETE SET NULL,
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL REFERENCES public.profiles(id), action text NOT NULL,
 before_value jsonb, after_value jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS course_waitlist_audit_class_created_idx ON public.course_waitlist_audit(class_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.course_booking_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
 entry_id uuid REFERENCES public.course_waitlist_entries(id) ON DELETE SET NULL,
 event_type text NOT NULL CHECK(event_type IN ('waitlist_joined','spot_offered','offer_expired','booking_confirmed','booking_cancelled','course_cancelled','course_changed')),
 locale text NOT NULL DEFAULT 'en' CHECK(locale IN ('en','es')),
 payload jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(),
 processed_at timestamptz, attempts integer NOT NULL DEFAULT 0, last_error text, claimed_at timestamptz
);
CREATE INDEX IF NOT EXISTS course_booking_outbox_pending_idx ON public.course_booking_outbox(created_at) WHERE processed_at IS NULL;

CREATE OR REPLACE FUNCTION public.claim_course_booking_notifications() RETURNS TABLE(
 id uuid,recipient_id uuid,event_type text,locale text,payload jsonb,onesignal_player_id text
) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 RETURN QUERY WITH due AS (
  SELECT q.id FROM public.course_booking_outbox q WHERE q.processed_at IS NULL AND q.attempts<6 AND (q.claimed_at IS NULL OR q.claimed_at<now()-interval '10 minutes') ORDER BY q.created_at FOR UPDATE SKIP LOCKED LIMIT 100
 ), claimed AS (
  UPDATE public.course_booking_outbox q SET claimed_at=now(),attempts=attempts+1 FROM due WHERE q.id=due.id RETURNING q.id,q.recipient_id,q.event_type,q.locale,q.payload
 ) SELECT c.id,c.recipient_id,c.event_type,c.locale,c.payload,p.onesignal_player_id FROM claimed c JOIN public.profiles p ON p.id=c.recipient_id;
END $$;
REVOKE ALL ON FUNCTION public.claim_course_booking_notifications() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_course_booking_notifications() TO service_role;

CREATE OR REPLACE FUNCTION public.finish_course_booking_notification(p_id uuid,p_success boolean,p_error text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 UPDATE public.course_booking_outbox SET processed_at=CASE WHEN p_success OR attempts>=6 THEN now() ELSE NULL END,claimed_at=NULL,
  last_error=CASE WHEN p_success THEN NULL ELSE left(coalesce(p_error,'Push delivery failed'),500) END WHERE id=p_id AND processed_at IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.finish_course_booking_notification(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_course_booking_notification(uuid,boolean,text) TO service_role;

ALTER TABLE public.course_waitlist_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_waitlist_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_booking_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_waitlist_entries,public.course_waitlist_audit,public.course_booking_outbox FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.course_waitlist_offer_next(p_class_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; candidate public.course_waitlist_entries%ROWTYPE;
 cap integer; booked integer; reserved integer; next_session timestamptz; expiry timestamptz;
BEGIN
 SELECT * INTO c FROM public.classes WHERE id=p_class_id FOR UPDATE;
 IF NOT FOUND OR NOT c.waitlist_enabled OR c.status IN ('draft','cancelled','completed') THEN RETURN; END IF;
 cap:=c.max_capacity;
 IF cap IS NULL THEN RETURN; END IF;
 LOOP
  SELECT count(*) INTO booked FROM public.child_instructor_relationships WHERE class_id=p_class_id AND status IN ('active','pending');
  SELECT count(*) INTO reserved FROM public.course_waitlist_entries WHERE class_id=p_class_id AND status='offered' AND offer_expires_at>now();
  EXIT WHEN booked+reserved>=cap;
  SELECT e.* INTO candidate FROM public.course_waitlist_entries e WHERE e.class_id=p_class_id AND e.status='waiting'
   ORDER BY e.created_at,e.id FOR UPDATE SKIP LOCKED LIMIT 1;
  EXIT WHEN NOT FOUND;
  SELECT min(((d.day::date+r.start_time) AT TIME ZONE c.timezone)) INTO next_session
  FROM public.class_schedule_rules r
  CROSS JOIN LATERAL generate_series((now() AT TIME ZONE c.timezone)::date, (now() AT TIME ZONE c.timezone)::date+13, interval '1 day') d(day)
  WHERE r.class_id=p_class_id AND extract(isodow FROM d.day)=r.day_of_week AND (d.day::date+r.start_time) AT TIME ZONE c.timezone>now()
   AND d.day::date>=r.effective_from AND (r.effective_until IS NULL OR d.day::date<=r.effective_until)
   AND NOT EXISTS(SELECT 1 FROM public.class_schedule_exceptions x WHERE x.class_id=p_class_id AND x.exception_date=d.day::date AND x.is_cancelled);
  expiry:=least(now()+interval '24 hours',coalesce(next_session,now()+interval '24 hours'));
  UPDATE public.course_waitlist_entries SET status='offered',offered_at=now(),offer_expires_at=expiry,updated_at=now() WHERE id=candidate.id;
  PERFORM public.course_waitlist_reindex(p_class_id);
  INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
   SELECT candidate.parent_id,p_class_id,candidate.id,'spot_offered',coalesce(p.preferred_locale,'en'),jsonb_build_object('course_name',c.name,'expires_at',expiry,'child_id',candidate.child_id)
   FROM public.profiles p WHERE p.id=candidate.parent_id;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.course_waitlist_offer_next(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.course_waitlist_expire_offers() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE row record; expired_count integer:=0; changed integer:=0;
BEGIN
 FOR row IN SELECT DISTINCT class_id FROM public.course_waitlist_entries WHERE status='offered' AND offer_expires_at<=now() ORDER BY class_id LOOP
  WITH expired AS (
   UPDATE public.course_waitlist_entries SET status='expired',updated_at=now() WHERE class_id=row.class_id AND status='offered' AND offer_expires_at<=now()
   RETURNING id,parent_id,class_id,child_id
  ) INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
    SELECT expired.parent_id,expired.class_id,expired.id,'offer_expired',coalesce(p.preferred_locale,'en'),jsonb_build_object('child_id',expired.child_id,'course_name',c.name)
    FROM expired JOIN public.profiles p ON p.id=expired.parent_id JOIN public.classes c ON c.id=expired.class_id;
  GET DIAGNOSTICS changed=ROW_COUNT;
  expired_count:=expired_count+changed;
  PERFORM public.course_waitlist_reindex(row.class_id);
  PERFORM public.course_waitlist_offer_next(row.class_id);
 END LOOP;
 RETURN expired_count;
END $$;
REVOKE ALL ON FUNCTION public.course_waitlist_expire_offers() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.course_waitlist_expire_offers() TO service_role;

CREATE OR REPLACE FUNCTION public.course_waitlist_after_enrollment_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.status IN ('active','pending') AND NEW.status NOT IN ('active','pending') AND NEW.class_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM public.classes c WHERE c.id=NEW.class_id AND c.status='cancelled') THEN
  INSERT INTO public.course_booking_outbox(recipient_id,class_id,event_type,locale,payload)
   SELECT p.parent_id,NEW.class_id,'booking_cancelled',coalesce(pf.preferred_locale,'en'),jsonb_build_object('child_id',NEW.child_id)
   FROM public.parent_child_relationships p JOIN public.profiles pf ON pf.id=p.parent_id WHERE p.child_id=NEW.child_id AND auth.uid() IS DISTINCT FROM p.parent_id;
  PERFORM public.course_waitlist_offer_next(NEW.class_id);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS course_waitlist_after_enrollment ON public.child_instructor_relationships;
CREATE TRIGGER course_waitlist_after_enrollment AFTER UPDATE OF status ON public.child_instructor_relationships
 FOR EACH ROW EXECUTE FUNCTION public.course_waitlist_after_enrollment_change();

CREATE OR REPLACE FUNCTION public.course_waitlist_after_capacity_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 IF NEW.max_capacity IS DISTINCT FROM OLD.max_capacity AND NEW.max_capacity>coalesce(OLD.max_capacity,0) THEN PERFORM public.course_waitlist_offer_next(NEW.id); END IF;
 IF NEW.status='cancelled' AND OLD.status IS DISTINCT FROM NEW.status THEN
  INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
   SELECT e.parent_id,NEW.id,e.id,'course_cancelled',coalesce(p.preferred_locale,'en'),jsonb_build_object('course_name',NEW.name)
   FROM public.course_waitlist_entries e JOIN public.profiles p ON p.id=e.parent_id WHERE e.class_id=NEW.id AND e.status IN ('waiting','offered');
  UPDATE public.course_waitlist_entries SET status='removed',updated_at=now() WHERE class_id=NEW.id AND status IN ('waiting','offered');
  WITH retired AS (
   UPDATE public.child_instructor_relationships SET status='inactive'
   WHERE class_id=NEW.id AND status IN ('active','pending')
   RETURNING child_id
  )
  INSERT INTO public.course_booking_outbox(recipient_id,class_id,event_type,locale,payload)
   SELECT DISTINCT p.parent_id,NEW.id,'course_cancelled',coalesce(pf.preferred_locale,'en'),jsonb_build_object('course_name',NEW.name)
   FROM retired r JOIN public.parent_child_relationships p ON p.child_id=r.child_id
   JOIN public.profiles pf ON pf.id=p.parent_id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS course_waitlist_after_capacity ON public.classes;
CREATE TRIGGER course_waitlist_after_capacity AFTER UPDATE OF max_capacity,status ON public.classes
 FOR EACH ROW EXECUTE FUNCTION public.course_waitlist_after_capacity_change();

CREATE OR REPLACE FUNCTION public.course_booking_notify_course_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 IF NEW.name IS NOT DISTINCT FROM OLD.name AND NEW.location IS NOT DISTINCT FROM OLD.location AND NEW.schedule_details IS NOT DISTINCT FROM OLD.schedule_details AND NEW.price IS NOT DISTINCT FROM OLD.price AND NEW.currency IS NOT DISTINCT FROM OLD.currency THEN RETURN NEW; END IF;
 INSERT INTO public.course_booking_outbox(recipient_id,class_id,event_type,locale,payload)
  SELECT DISTINCT p.parent_id,NEW.id,'course_changed',coalesce(pf.preferred_locale,'en'),jsonb_build_object('course_name',NEW.name)
  FROM public.child_instructor_relationships e JOIN public.parent_child_relationships p ON p.child_id=e.child_id JOIN public.profiles pf ON pf.id=p.parent_id
  WHERE e.class_id=NEW.id AND e.status IN ('active','pending');
 INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
  SELECT e.parent_id,NEW.id,e.id,'course_changed',coalesce(pf.preferred_locale,'en'),jsonb_build_object('course_name',NEW.name)
  FROM public.course_waitlist_entries e JOIN public.profiles pf ON pf.id=e.parent_id WHERE e.class_id=NEW.id AND e.status IN ('waiting','offered');
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS course_booking_course_change ON public.classes;
CREATE TRIGGER course_booking_course_change AFTER UPDATE OF name,location,schedule_details,price,currency ON public.classes
 FOR EACH ROW EXECUTE FUNCTION public.course_booking_notify_course_change();

CREATE OR REPLACE FUNCTION public.course_waitlist_protect_capacity_reduction() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE committed integer; held integer;
BEGIN
 IF NEW.max_capacity IS NULL OR NEW.max_capacity IS NOT DISTINCT FROM OLD.max_capacity THEN RETURN NEW; END IF;
 SELECT count(*) INTO committed FROM public.child_instructor_relationships WHERE class_id=NEW.id AND status IN ('active','pending');
 SELECT count(*) INTO held FROM public.course_waitlist_entries WHERE class_id=NEW.id AND status='offered' AND offer_expires_at>now();
 IF committed+held>NEW.max_capacity THEN RAISE EXCEPTION 'Capacity cannot be lower than confirmed bookings and live waitlist offers'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS course_waitlist_capacity_reduction ON public.classes;
CREATE TRIGGER course_waitlist_capacity_reduction BEFORE UPDATE OF max_capacity ON public.classes
 FOR EACH ROW EXECUTE FUNCTION public.course_waitlist_protect_capacity_reduction();

CREATE OR REPLACE FUNCTION public.join_course_waitlist(p_class_id uuid,p_child_id uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; prior public.course_waitlist_entries%ROWTYPE; e public.course_waitlist_entries%ROWTYPE; total integer;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='parent') THEN RAISE EXCEPTION 'Sign in with your parent account' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Request id is required'; END IF;
 IF NOT public.auth_user_is_parent_of_child(p_child_id) THEN RAISE EXCEPTION 'Student not found or access denied'; END IF;
 SELECT * INTO c FROM public.classes WHERE id=p_class_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 SELECT * INTO prior FROM public.course_waitlist_entries WHERE parent_id=auth.uid() AND request_id=p_request_id;
 IF FOUND THEN IF prior.class_id<>p_class_id OR prior.child_id<>p_child_id THEN RAISE EXCEPTION 'Waitlist request changed; start a new request'; END IF; RETURN jsonb_build_object('id',prior.id,'status',prior.status,'position',prior.position); END IF;
 IF NOT c.waitlist_enabled THEN RAISE EXCEPTION 'WAITLIST_DISABLED'; END IF;
 IF c.status NOT IN ('open','full') OR (c.booking_opens_at IS NOT NULL AND now()<c.booking_opens_at) OR (c.booking_closes_at IS NOT NULL AND now()>=c.booking_closes_at) THEN RAISE EXCEPTION 'Booking is not open'; END IF;
 IF EXISTS(SELECT 1 FROM public.child_instructor_relationships WHERE class_id=p_class_id AND child_id=p_child_id AND status IN ('active','pending')) THEN RAISE EXCEPTION 'ALREADY_BOOKED'; END IF;
 SELECT * INTO e FROM public.course_waitlist_entries WHERE class_id=p_class_id AND child_id=p_child_id AND status IN ('waiting','offered');
 IF FOUND THEN RETURN jsonb_build_object('id',e.id,'status',e.status,'position',e.position); END IF;
 IF c.age_min IS NOT NULL OR c.age_max IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.children ch WHERE ch.id=p_child_id AND (c.age_min IS NULL OR date_part('year',age(current_date,ch.date_of_birth))>=c.age_min) AND (c.age_max IS NULL OR date_part('year',age(current_date,ch.date_of_birth))<=c.age_max)) THEN RAISE EXCEPTION 'Student does not meet the Course age range'; END IF;
 END IF;
 SELECT count(*) INTO total FROM public.child_instructor_relationships WHERE class_id=p_class_id AND status IN ('active','pending');
 IF c.max_capacity IS NULL OR (c.status<>'full' AND total+(SELECT count(*) FROM public.course_waitlist_entries WHERE class_id=p_class_id AND status='offered' AND offer_expires_at>now())<c.max_capacity) THEN RAISE EXCEPTION 'Course has places available or no enrollment limit; enroll directly'; END IF;
 SELECT count(*)+1 INTO total FROM public.course_waitlist_entries WHERE class_id=p_class_id AND status='waiting';
 INSERT INTO public.course_waitlist_entries(class_id,parent_id,child_id,request_id,position) VALUES(p_class_id,auth.uid(),p_child_id,p_request_id,total) RETURNING * INTO e;
 INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
  SELECT auth.uid(),p_class_id,e.id,'waitlist_joined',coalesce(preferred_locale,'en'),jsonb_build_object('course_name',c.name,'position',total) FROM public.profiles WHERE id=auth.uid();
 RETURN jsonb_build_object('id',e.id,'status',e.status,'position',total);
END $$;
REVOKE ALL ON FUNCTION public.join_course_waitlist(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.join_course_waitlist(uuid,uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_course_waitlist() RETURNS TABLE(
 id uuid,class_id uuid,child_id uuid,child_name text,course_name text,instructor_name text,location text,status text,"position" bigint,offer_expires_at timestamptz,created_at timestamptz
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT e.id,e.class_id,e.child_id,ch.first_name||' '||ch.last_name,c.name,p.full_name,c.location,e.status,
  e.position,
  e.offer_expires_at,e.created_at
 FROM public.course_waitlist_entries e JOIN public.children ch ON ch.id=e.child_id JOIN public.classes c ON c.id=e.class_id JOIN public.profiles p ON p.id=c.instructor_id
 WHERE e.parent_id=auth.uid() AND e.status IN ('waiting','offered') ORDER BY e.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.get_my_course_waitlist() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_course_waitlist() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_course_waitlist(p_class_id uuid) RETURNS TABLE(
 id uuid,parent_id uuid,child_id uuid,child_name text,parent_name text,status text,"position" bigint,offered_at timestamptz,offer_expires_at timestamptz,created_at timestamptz
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT e.id,e.parent_id,e.child_id,ch.first_name||' '||ch.last_name,pp.full_name,e.status,
  e.position,
  e.offered_at,e.offer_expires_at,e.created_at
 FROM public.course_waitlist_entries e JOIN public.classes c ON c.id=e.class_id JOIN public.children ch ON ch.id=e.child_id JOIN public.profiles pp ON pp.id=e.parent_id
 WHERE e.class_id=p_class_id AND c.instructor_id=auth.uid() AND e.status IN ('waiting','offered') ORDER BY e.created_at,e.id;
$$;
REVOKE ALL ON FUNCTION public.get_course_waitlist(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_course_waitlist(uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.get_course_waitlist_settings(uuid);
CREATE FUNCTION public.get_course_waitlist_settings(p_class_id uuid) RETURNS TABLE(waitlist_enabled boolean,course_status text,booked_count bigint,capacity integer,booking_opens_at timestamptz,booking_closes_at timestamptz,cancellation_cutoff_hours integer,age_min integer,age_max integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT c.waitlist_enabled,CASE WHEN c.status='open' AND c.max_capacity IS NOT NULL AND count(e.id)+(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())>=c.max_capacity THEN 'full' ELSE c.status END,
  count(e.id),c.max_capacity,c.booking_opens_at,c.booking_closes_at,c.cancellation_cutoff_hours,c.age_min,c.age_max FROM public.classes c LEFT JOIN public.child_instructor_relationships e ON e.class_id=c.id AND e.status IN ('active','pending')
 WHERE c.id=p_class_id AND c.instructor_id=auth.uid() GROUP BY c.id;
$$;
REVOKE ALL ON FUNCTION public.get_course_waitlist_settings(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_course_waitlist_settings(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_course_waitlist_enabled(p_class_id uuid,p_enabled boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 UPDATE public.classes SET waitlist_enabled=p_enabled WHERE id=p_class_id AND instructor_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found or access denied'; END IF;
 IF p_enabled THEN PERFORM public.course_waitlist_offer_next(p_class_id); END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_course_waitlist_enabled(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_course_waitlist_enabled(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_course_booking_rules(p_class_id uuid,p_opens timestamptz,p_closes timestamptz,p_cutoff integer,p_age_min integer,p_age_max integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 IF NOT public.auth_user_is_instructor() OR p_cutoff NOT BETWEEN 0 AND 8760 OR (p_age_min IS NOT NULL AND p_age_min NOT BETWEEN 0 AND 120) OR (p_age_max IS NOT NULL AND p_age_max NOT BETWEEN 0 AND 120) OR (p_age_min IS NOT NULL AND p_age_max IS NOT NULL AND p_age_min>p_age_max) OR (p_opens IS NOT NULL AND p_closes IS NOT NULL AND p_opens>=p_closes) THEN RAISE EXCEPTION 'Enter valid Course booking settings'; END IF;
 UPDATE public.classes SET booking_opens_at=p_opens,booking_closes_at=p_closes,cancellation_cutoff_hours=p_cutoff,age_min=p_age_min,age_max=p_age_max WHERE id=p_class_id AND instructor_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found or access denied'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_course_booking_rules(uuid,timestamptz,timestamptz,integer,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_course_booking_rules(uuid,timestamptz,timestamptz,integer,integer,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_course_booking_status(p_class_id uuid,p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 IF p_status NOT IN ('draft','open','cancelled','completed') THEN RAISE EXCEPTION 'Invalid Course status'; END IF;
 UPDATE public.classes SET status=p_status WHERE id=p_class_id AND instructor_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found or access denied'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_course_booking_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_course_booking_status(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_course_waitlist(p_entry_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE;
BEGIN
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id AND parent_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR e.status NOT IN ('waiting','offered') THEN RETURN; END IF;
 UPDATE public.course_waitlist_entries SET status='removed',updated_at=now() WHERE id=e.id;
 PERFORM public.course_waitlist_reindex(e.class_id);
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'parent_removed',to_jsonb(e),jsonb_build_object('status','removed'));
 PERFORM public.course_waitlist_offer_next(e.class_id);
END $$;
REVOKE ALL ON FUNCTION public.leave_course_waitlist(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.leave_course_waitlist(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_course_waitlist_offer(p_entry_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE; c public.classes%ROWTYPE; eid uuid;
BEGIN
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id AND parent_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Offer not found'; END IF;
 IF e.status='accepted' THEN SELECT id INTO eid FROM public.child_instructor_relationships WHERE class_id=e.class_id AND child_id=e.child_id; RETURN jsonb_build_object('enrollment_id',eid,'class_id',e.class_id,'child_id',e.child_id,'already_accepted',true); END IF;
 IF e.status<>'offered' OR e.offer_expires_at<=now() THEN RAISE EXCEPTION 'OFFER_EXPIRED'; END IF;
 SELECT * INTO c FROM public.classes WHERE id=e.class_id FOR UPDATE;
 IF c.status IN ('cancelled','completed','draft') THEN RAISE EXCEPTION 'Course is not accepting bookings'; END IF;
 IF c.booking_closes_at IS NOT NULL AND now()>=c.booking_closes_at THEN RAISE EXCEPTION 'Booking is closed'; END IF;
 UPDATE public.course_waitlist_entries SET status='accepted',updated_at=now() WHERE id=e.id;
 PERFORM public.course_waitlist_reindex(e.class_id);
 INSERT INTO public.child_instructor_relationships(child_id,instructor_id,class_id,status)
  VALUES(e.child_id,c.instructor_id,c.id,'active')
  ON CONFLICT(child_id,class_id) WHERE class_id IS NOT NULL DO UPDATE SET status='active'
  RETURNING id INTO eid;
 INSERT INTO public.course_booking_outbox(recipient_id,class_id,entry_id,event_type,locale,payload)
  SELECT e.parent_id,e.class_id,e.id,'booking_confirmed',coalesce(preferred_locale,'en'),jsonb_build_object('course_name',c.name,'child_id',e.child_id) FROM public.profiles WHERE id=e.parent_id;
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'offer_accepted',to_jsonb(e),jsonb_build_object('status','accepted'));
 RETURN jsonb_build_object('enrollment_id',eid,'class_id',e.class_id,'child_id',e.child_id,'already_accepted',false);
END $$;
REVOKE ALL ON FUNCTION public.accept_course_waitlist_offer(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accept_course_waitlist_offer(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.decline_course_waitlist_offer(p_entry_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE;
BEGIN
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id AND parent_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR e.status<>'offered' THEN RETURN; END IF;
 UPDATE public.course_waitlist_entries SET status='declined',updated_at=now() WHERE id=e.id;
 PERFORM public.course_waitlist_reindex(e.class_id);
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'offer_declined',to_jsonb(e),jsonb_build_object('status','declined'));
 PERFORM public.course_waitlist_offer_next(e.class_id);
END $$;
REVOKE ALL ON FUNCTION public.decline_course_waitlist_offer(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.decline_course_waitlist_offer(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.manage_course_waitlist(p_entry_id uuid,p_action text,p_position integer DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.course_waitlist_entries%ROWTYPE; old_entry jsonb; current_position integer;
BEGIN
 SELECT w.* INTO e FROM public.course_waitlist_entries w JOIN public.classes c ON c.id=w.class_id WHERE w.id=p_entry_id AND c.instructor_id=auth.uid() FOR UPDATE OF w;
 IF NOT FOUND OR e.status NOT IN ('waiting','offered') THEN RAISE EXCEPTION 'Waitlist entry not found'; END IF;
 old_entry:=to_jsonb(e);
 IF p_action='remove' THEN UPDATE public.course_waitlist_entries SET status='removed',updated_at=now() WHERE id=e.id;
 ELSIF p_action='promote' THEN
  UPDATE public.course_waitlist_entries SET status='waiting',position=1,offered_at=NULL,offer_expires_at=NULL WHERE id=e.id;
  UPDATE public.course_waitlist_entries SET position=position+1 WHERE class_id=e.class_id AND status='waiting' AND id<>e.id;
  PERFORM public.course_waitlist_offer_next(e.class_id);
 ELSIF p_action='reorder' THEN
  IF e.status<>'waiting' OR p_position IS NULL OR p_position<1 THEN RAISE EXCEPTION 'Choose a valid waitlist position'; END IF;
  SELECT position INTO current_position FROM public.course_waitlist_entries WHERE id=e.id;
  SELECT count(*) INTO current_position FROM public.course_waitlist_entries WHERE class_id=e.class_id AND status='waiting';
  IF p_position>current_position THEN RAISE EXCEPTION 'Position must be between 1 and %',current_position; END IF;
  SELECT position INTO current_position FROM public.course_waitlist_entries WHERE id=e.id;
  IF p_position<current_position THEN
   UPDATE public.course_waitlist_entries SET position=position+1 WHERE class_id=e.class_id AND status='waiting' AND position>=p_position AND position<current_position;
  ELSIF p_position>current_position THEN
   UPDATE public.course_waitlist_entries SET position=position-1 WHERE class_id=e.class_id AND status='waiting' AND position>current_position AND position<=p_position;
  END IF;
  UPDATE public.course_waitlist_entries SET position=p_position,updated_at=now() WHERE id=e.id;
 ELSE RAISE EXCEPTION 'Unknown waitlist action'; END IF;
 SELECT * INTO e FROM public.course_waitlist_entries WHERE id=p_entry_id;
 INSERT INTO public.course_waitlist_audit(entry_id,class_id,actor_id,action,before_value,after_value) VALUES(e.id,e.class_id,auth.uid(),'instructor_'||p_action,old_entry,to_jsonb(e));
 IF p_action='remove' THEN PERFORM public.course_waitlist_offer_next(e.class_id); END IF;
 PERFORM public.course_waitlist_reindex(e.class_id);
END $$;
REVOKE ALL ON FUNCTION public.manage_course_waitlist(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_course_waitlist(uuid,text,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.parent_cancel_course_booking(p_class_id uuid,p_child_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE c public.classes%ROWTYPE; e public.child_instructor_relationships%ROWTYPE; local_start timestamptz;
BEGIN
 IF NOT public.auth_user_is_parent_of_child(p_child_id) THEN RAISE EXCEPTION 'Student not found or access denied'; END IF;
 SELECT * INTO c FROM public.classes WHERE id=p_class_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 SELECT * INTO e FROM public.child_instructor_relationships WHERE class_id=p_class_id AND child_id=p_child_id AND status IN ('active','pending') FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF c.cancellation_cutoff_hours>0 THEN
  SELECT min((d.day::date+r.start_time) AT TIME ZONE c.timezone) INTO local_start FROM public.class_schedule_rules r CROSS JOIN LATERAL generate_series((now() AT TIME ZONE c.timezone)::date,(now() AT TIME ZONE c.timezone)::date+13,interval '1 day') d(day)
   WHERE r.class_id=c.id AND extract(isodow FROM d.day)=r.day_of_week AND (d.day::date+r.start_time) AT TIME ZONE c.timezone>now() AND (r.effective_until IS NULL OR d.day::date<=r.effective_until);
  IF local_start IS NOT NULL AND local_start-now()<make_interval(hours=>c.cancellation_cutoff_hours) THEN RAISE EXCEPTION 'Cancellation cutoff has passed'; END IF;
 END IF;
 DELETE FROM public.class_slot_assignments WHERE class_id=p_class_id AND child_id=p_child_id;
 UPDATE public.child_instructor_relationships SET status='inactive' WHERE id=e.id;
 INSERT INTO public.course_waitlist_audit(class_id,actor_id,action,before_value,after_value) VALUES(p_class_id,auth.uid(),'parent_cancelled_booking',to_jsonb(e),jsonb_build_object('status','inactive'));
END $$;
REVOKE ALL ON FUNCTION public.parent_cancel_course_booking(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.parent_cancel_course_booking(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_course_bookings() RETURNS TABLE(
 enrollment_id uuid,class_id uuid,child_id uuid,child_name text,course_name text,instructor_name text,location text,
 schedule_details text,enrollment_status text,course_status text,cancellation_cutoff_hours integer,next_session timestamptz
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT e.id,c.id,ch.id,ch.first_name||' '||ch.last_name,c.name,p.full_name,c.location,c.schedule_details,e.status,c.status,c.cancellation_cutoff_hours,
  (SELECT min((d.day::date+r.start_time) AT TIME ZONE c.timezone) FROM public.class_schedule_rules r
   CROSS JOIN LATERAL generate_series((now() AT TIME ZONE c.timezone)::date,(now() AT TIME ZONE c.timezone)::date+13,interval '1 day') d(day)
   WHERE r.class_id=c.id AND extract(isodow FROM d.day)=r.day_of_week AND d.day::date>=r.effective_from AND (r.effective_until IS NULL OR d.day::date<=r.effective_until)
    AND (d.day::date+r.start_time) AT TIME ZONE c.timezone>now()
    AND NOT EXISTS(SELECT 1 FROM public.class_schedule_exceptions x WHERE x.class_id=c.id AND x.exception_date=d.day::date AND x.is_cancelled))
 FROM public.child_instructor_relationships e JOIN public.classes c ON c.id=e.class_id JOIN public.children ch ON ch.id=e.child_id JOIN public.profiles p ON p.id=c.instructor_id
 WHERE public.auth_user_is_parent_of_child(e.child_id) ORDER BY (e.status IN ('active','pending')) DESC,c.name,ch.first_name;
$$;
REVOKE ALL ON FUNCTION public.get_my_course_bookings() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_course_bookings() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_class_by_code(p_code text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE normalized text:=upper(trim(p_code)); result json;
BEGIN
 IF normalized IS NULL OR char_length(normalized)<>6 THEN RETURN NULL; END IF;
 SELECT json_build_object('id',c.id,'instructor_id',c.instructor_id,'name',c.name,'class_code',c.class_code,
  'instructor_name',p.full_name,'location',c.location,'schedule_details',c.schedule_details,'price',c.price,'currency',c.currency,
  'payment_terms_notes',c.payment_terms_notes,'payment_schedule',c.payment_schedule,'max_capacity',c.max_capacity,'status',CASE WHEN c.status='open' AND c.max_capacity IS NOT NULL AND (SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending'))+(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())>=c.max_capacity THEN 'full' ELSE c.status END,
  'booked_count',(SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending')),
  'spots_left',CASE WHEN c.max_capacity IS NULL THEN NULL ELSE greatest(0,c.max_capacity-(SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending'))-(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())) END,
  'booking_opens_at',c.booking_opens_at,'booking_closes_at',c.booking_closes_at,'age_min',c.age_min,'age_max',c.age_max,'waitlist_enabled',c.waitlist_enabled)
 INTO result FROM public.classes c JOIN public.profiles p ON p.id=c.instructor_id WHERE c.class_code=normalized LIMIT 1;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_class_by_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_class_by_code(text) TO anon,authenticated;

COMMIT;
