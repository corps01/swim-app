-- Course-level installment guidance. Payments remain manual and are not invoices.
BEGIN;

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS payment_schedule jsonb;

CREATE OR REPLACE FUNCTION public.validate_course_payment_schedule(p_schedule jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE item jsonb; kind text; total numeric; amount_sum numeric:=0; share_sum numeric:=0; n integer;
BEGIN
 IF p_schedule IS NULL THEN RETURN; END IF;
 IF jsonb_typeof(p_schedule)<>'object' OR jsonb_typeof(p_schedule->'stages')<>'array' THEN RAISE EXCEPTION 'Enter a valid Course payment schedule'; END IF;
 kind:=p_schedule->>'kind';
 IF kind IS NULL OR kind NOT IN ('percent','fixed') THEN RAISE EXCEPTION 'Choose percentage or fixed installment amounts'; END IF;
 IF p_schedule->>'totalAmount' IS NULL OR p_schedule->>'estimatedSessionCount' IS NULL THEN RAISE EXCEPTION 'Enter a valid estimated Course total'; END IF;
 total:=(p_schedule->>'totalAmount')::numeric;
 n:=(p_schedule->>'estimatedSessionCount')::integer;
 IF total<0 OR total::text IN ('NaN','Infinity','-Infinity') OR total<>round(total,2) OR n NOT BETWEEN 1 AND 520 THEN RAISE EXCEPTION 'Enter a valid estimated Course total'; END IF;
 IF jsonb_array_length(p_schedule->'stages') NOT BETWEEN 1 AND 6 THEN RAISE EXCEPTION 'Choose between 1 and 6 installments'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_schedule->'stages') LOOP
  IF length(btrim(coalesce(item->>'name',''))) NOT BETWEEN 1 AND 80
    OR item->>'value' IS NULL OR item->>'dueRule' IS NULL OR item->>'daysBefore' IS NULL
    OR item->>'dueRule' NOT IN ('enrollment','course_start')
    OR (item->>'daysBefore')::integer NOT IN (0,1,7)
    OR (item->>'dueRule'='enrollment' AND (item->>'daysBefore')::integer<>0) THEN RAISE EXCEPTION 'Enter valid installment names and due timing'; END IF;
  IF kind='percent' THEN
   IF item->>'value' IS NULL OR (item->>'value')::numeric<0 OR (item->>'value')::numeric<>round((item->>'value')::numeric,2) THEN RAISE EXCEPTION 'Enter valid installment percentages'; END IF;
   share_sum:=share_sum+(item->>'value')::numeric;
  ELSE
   IF item->>'value' IS NULL OR (item->>'value')::numeric<0 OR (item->>'value')::numeric<>round((item->>'value')::numeric,2) THEN RAISE EXCEPTION 'Enter valid installment amounts'; END IF;
   amount_sum:=amount_sum+(item->>'value')::numeric;
  END IF;
 END LOOP;
 IF kind='percent' AND share_sum<>100 THEN RAISE EXCEPTION 'Installment percentages must total 100'; END IF;
 IF kind='fixed' AND amount_sum<>total THEN RAISE EXCEPTION 'Fixed installment amounts must equal the estimated Course total'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.validate_course_payment_schedule(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.create_class_with_payment_schedule(
 p_name text,p_location text DEFAULT NULL,p_timezone text DEFAULT 'UTC',p_max_capacity integer DEFAULT NULL,
 p_schedule jsonb DEFAULT NULL,p_price numeric DEFAULT NULL,p_currency text DEFAULT 'USD',
 p_payment_terms_notes text DEFAULT NULL,p_payment_schedule jsonb DEFAULT NULL
) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE result json; class_id uuid;
BEGIN
 PERFORM public.validate_course_payment_schedule(p_payment_schedule);
 IF p_payment_schedule IS NOT NULL AND round(coalesce(p_price,0)*(p_payment_schedule->>'estimatedSessionCount')::numeric,2)<> (p_payment_schedule->>'totalAmount')::numeric THEN RAISE EXCEPTION 'Estimated Course total must match per-Session price and scheduled teaching days'; END IF;
 result:=public.create_class_with_pricing(p_name,p_location,p_timezone,p_max_capacity,p_schedule,p_price,p_currency,p_payment_terms_notes);
 class_id:=(result->>'id')::uuid;
 UPDATE public.classes SET payment_schedule=p_payment_schedule WHERE id=class_id AND instructor_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 SELECT row_to_json(c) INTO result FROM public.classes c WHERE c.id=class_id;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.update_class_with_payment_schedule(
 p_class_id uuid,p_name text,p_location text DEFAULT NULL,p_timezone text DEFAULT NULL,p_max_capacity integer DEFAULT NULL,
 p_schedule jsonb DEFAULT NULL,p_price numeric DEFAULT NULL,p_currency text DEFAULT 'USD',
 p_payment_terms_notes text DEFAULT NULL,p_payment_schedule jsonb DEFAULT NULL
) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE result json;
BEGIN
 PERFORM public.validate_course_payment_schedule(p_payment_schedule);
 IF p_payment_schedule IS NOT NULL AND round(coalesce(p_price,0)*(p_payment_schedule->>'estimatedSessionCount')::numeric,2)<> (p_payment_schedule->>'totalAmount')::numeric THEN RAISE EXCEPTION 'Estimated Course total must match per-Session price and scheduled teaching days'; END IF;
 result:=public.update_class_with_pricing(p_class_id,p_name,p_location,p_timezone,p_max_capacity,p_schedule,p_price,p_currency,p_payment_terms_notes);
 UPDATE public.classes SET payment_schedule=p_payment_schedule WHERE id=p_class_id AND instructor_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 SELECT row_to_json(c) INTO result FROM public.classes c WHERE c.id=p_class_id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.create_class_with_payment_schedule(text,text,text,integer,jsonb,numeric,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.update_class_with_payment_schedule(uuid,text,text,text,integer,jsonb,numeric,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_class_with_payment_schedule(text,text,text,integer,jsonb,numeric,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_class_with_payment_schedule(uuid,text,text,text,integer,jsonb,numeric,text,text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_class_by_code(p_code text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE normalized text:=upper(trim(p_code)); result json;
BEGIN
 IF normalized IS NULL OR char_length(normalized)<>6 THEN RETURN NULL; END IF;
 SELECT json_build_object('id',c.id,'instructor_id',c.instructor_id,'name',c.name,'class_code',c.class_code,
  'instructor_name',p.full_name,'location',c.location,'schedule_details',c.schedule_details,'price',c.price,'currency',c.currency,
  'payment_terms_notes',c.payment_terms_notes,'payment_schedule',c.payment_schedule,
  'max_capacity',c.max_capacity,'status',CASE WHEN c.status='open' AND c.max_capacity IS NOT NULL AND (SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending'))+(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())>=c.max_capacity THEN 'full' ELSE c.status END,
  'booked_count',(SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending')),
  'spots_left',CASE WHEN c.max_capacity IS NULL THEN NULL ELSE greatest(0,c.max_capacity-(SELECT count(*) FROM public.child_instructor_relationships e WHERE e.class_id=c.id AND e.status IN ('active','pending'))-(SELECT count(*) FROM public.course_waitlist_entries w WHERE w.class_id=c.id AND w.status='offered' AND w.offer_expires_at>now())) END,
  'booking_opens_at',c.booking_opens_at,'booking_closes_at',c.booking_closes_at,'age_min',c.age_min,'age_max',c.age_max,'waitlist_enabled',c.waitlist_enabled)
 INTO result FROM public.classes c JOIN public.profiles p ON p.id=c.instructor_id WHERE c.class_code=normalized LIMIT 1;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_class_by_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_class_by_code(text) TO anon,authenticated;

COMMIT;
