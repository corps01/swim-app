-- After 24. Provider-neutral billing. No card data, capture, or automatic reconciliation.
BEGIN;
CREATE TABLE IF NOT EXISTS public.enrollment_pricing (
 enrollment_id uuid PRIMARY KEY REFERENCES public.child_instructor_relationships(id),
 amount numeric(12,2) CHECK(amount>=0 AND amount::text NOT IN ('NaN','Infinity','-Infinity')),
 currency text NOT NULL DEFAULT 'USD' CHECK(currency IN ('USD','EUR','GBP')),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=500), revision int NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.billing_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid NOT NULL REFERENCES public.child_instructor_relationships(id),
 session_date date NOT NULL, stages jsonb NOT NULL, revision int NOT NULL DEFAULT 1,
 UNIQUE(enrollment_id,session_date)
);
ALTER TABLE public.billing_plans ADD COLUMN IF NOT EXISTS base_price numeric;
ALTER TABLE public.billing_plans ADD COLUMN IF NOT EXISTS base_currency text;
ALTER TABLE public.billing_plans ADD COLUMN IF NOT EXISTS effective_amount numeric;
ALTER TABLE public.billing_plans ADD COLUMN IF NOT EXISTS currency text;
CREATE TABLE IF NOT EXISTS public.payment_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), plan_id uuid NOT NULL REFERENCES public.billing_plans(id),
 position int NOT NULL, name text NOT NULL, amount numeric(12,2) NOT NULL CHECK(amount>=0), currency text NOT NULL,
 due_date date NOT NULL, revision int NOT NULL, superseded boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(plan_id,revision,position)
);
CREATE TABLE IF NOT EXISTS public.payment_records (
 id uuid PRIMARY KEY, obligation_id uuid NOT NULL REFERENCES public.payment_obligations(id),
 status text NOT NULL CHECK(status IN ('recorded','awaiting_provider')), note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
 actor_id uuid NOT NULL REFERENCES public.profiles(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.payment_provider_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), obligation_id uuid NOT NULL REFERENCES public.payment_obligations(id),
 provider text NOT NULL CHECK(provider IN ('paypal','square')), reference text NOT NULL,
 status text NOT NULL CHECK(status IN ('confirmed','declined','refunded')),
 amount numeric(12,2) NOT NULL CHECK(amount>=0), currency text NOT NULL,
 verified_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(provider,reference)
);
CREATE TABLE IF NOT EXISTS public.payment_receipts (
 id uuid PRIMARY KEY, obligation_id uuid NOT NULL REFERENCES public.payment_obligations(id), path text NOT NULL UNIQUE,
 name text NOT NULL CHECK(length(name)<=200), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.payment_document_settings (
 instructor_id uuid PRIMARY KEY REFERENCES public.profiles(id), settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.billing_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid REFERENCES public.child_instructor_relationships(id),
 instructor_id uuid NOT NULL REFERENCES public.profiles(id), actor_id uuid NOT NULL REFERENCES public.profiles(id),
 action text NOT NULL, before_value jsonb, after_value jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION public.can_read_billing(eid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT EXISTS(SELECT 1 FROM public.child_instructor_relationships e JOIN public.classes c ON c.id=e.class_id
 WHERE e.id=eid AND (c.instructor_id=auth.uid() OR public.auth_user_is_parent_of_child(e.child_id)));
$$;
CREATE OR REPLACE FUNCTION public.owns_billing(eid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT EXISTS(SELECT 1 FROM public.child_instructor_relationships e JOIN public.classes c ON c.id=e.class_id WHERE e.id=eid AND c.instructor_id=auth.uid());
$$;
REVOKE ALL ON FUNCTION public.can_read_billing(uuid),public.owns_billing(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_billing(uuid),public.owns_billing(uuid) TO authenticated;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['enrollment_pricing','billing_plans','payment_obligations','payment_records','payment_provider_events','payment_receipts','payment_document_settings','billing_history'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
 EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
 END LOOP;
END $$;
DROP POLICY IF EXISTS billing_read ON public.enrollment_pricing;
CREATE POLICY billing_read ON public.enrollment_pricing FOR SELECT TO authenticated USING(public.can_read_billing(enrollment_id));
DROP POLICY IF EXISTS billing_read ON public.billing_plans;
CREATE POLICY billing_read ON public.billing_plans FOR SELECT TO authenticated USING(public.can_read_billing(enrollment_id));
DROP POLICY IF EXISTS billing_read ON public.payment_obligations;
CREATE POLICY billing_read ON public.payment_obligations FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.billing_plans p WHERE p.id=plan_id));
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['payment_records','payment_provider_events','payment_receipts'] LOOP
 EXECUTE format('DROP POLICY IF EXISTS billing_read ON public.%I',t);
 EXECUTE format('CREATE POLICY billing_read ON public.%I FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.payment_obligations o WHERE o.id=obligation_id))',t);
 END LOOP;
END $$;
DROP POLICY IF EXISTS billing_read ON public.billing_history;
CREATE POLICY billing_read ON public.billing_history FOR SELECT TO authenticated USING(instructor_id=auth.uid() OR public.can_read_billing(enrollment_id));
DROP POLICY IF EXISTS billing_read ON public.payment_document_settings;
CREATE POLICY billing_read ON public.payment_document_settings FOR SELECT TO authenticated USING(instructor_id=auth.uid() OR EXISTS(SELECT 1 FROM public.child_instructor_relationships e WHERE e.instructor_id=payment_document_settings.instructor_id AND public.can_read_billing(e.id)));

-- Issued plan snapshots are replaced only if every stage is future and untouched.
CREATE OR REPLACE FUNCTION public.billing_plan_stages(eid uuid, session_day date, stages jsonb)
RETURNS TABLE("position" int,name text,amount numeric,currency text,due_date date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE e public.child_instructor_relationships%ROWTYPE; c public.classes%ROWTYPE; effective numeric; curr text;
 first_day date; enrolled_day date; s jsonb; mode text; total numeric:=0; running numeric:=0; n int:=0; val numeric; due date;
BEGIN
 IF NOT public.can_read_billing(eid) THEN RAISE EXCEPTION 'Enrollment not found or access denied'; END IF;
 SELECT * INTO e FROM public.child_instructor_relationships WHERE id=eid;
 SELECT * INTO c FROM public.classes WHERE id=e.class_id;
 SELECT coalesce(p.amount,c.price),CASE WHEN p.amount IS NULL THEN c.currency ELSE p.currency END INTO effective,curr
 FROM (SELECT 1) dummy LEFT JOIN public.enrollment_pricing p ON p.enrollment_id=eid;
 IF effective IS NULL THEN RAISE EXCEPTION 'Set the Course base price or student price first'; END IF;
 IF curr NOT IN ('USD','EUR','GBP') OR round(effective,2)<>effective THEN RAISE EXCEPTION 'Billing supports USD, EUR and GBP with two decimal places'; END IF;
 enrolled_day:=(e.created_at AT TIME ZONE c.timezone)::date;
 SELECT min(day::date) INTO first_day FROM public.class_schedule_rules r
 CROSS JOIN LATERAL generate_series(greatest(r.effective_from,enrolled_day)::timestamp, greatest(r.effective_from,enrolled_day)::timestamp+interval '370 days',interval '1 day') day
 WHERE r.class_id=c.id AND extract(isodow FROM day)=r.day_of_week AND (r.effective_until IS NULL OR day::date<=r.effective_until)
 AND NOT EXISTS(SELECT 1 FROM public.class_schedule_exceptions x WHERE x.class_id=c.id AND x.exception_date=day::date AND x.is_cancelled);
 IF session_day IS NULL OR session_day<enrolled_day OR NOT EXISTS(SELECT 1 FROM public.class_schedule_rules r WHERE r.class_id=c.id AND r.day_of_week=extract(isodow FROM session_day) AND session_day>=r.effective_from AND (r.effective_until IS NULL OR session_day<=r.effective_until))
 OR EXISTS(SELECT 1 FROM public.class_schedule_exceptions x WHERE x.class_id=c.id AND x.exception_date=session_day AND x.is_cancelled) THEN RAISE EXCEPTION 'Choose a scheduled, non-cancelled Session on or after enrollment'; END IF;
 IF stages IS NULL OR jsonb_typeof(stages)<>'array' OR jsonb_array_length(stages) NOT BETWEEN 1 AND 12 THEN RAISE EXCEPTION 'Add 1–12 payment stages'; END IF;
 mode:=stages->0->>'kind';
 FOR s IN SELECT value FROM jsonb_array_elements(stages) LOOP
  val:=(s->>'value')::numeric;
  IF mode IS NULL OR mode NOT IN ('percent','fixed') OR s->>'kind' IS DISTINCT FROM mode OR val IS NULL OR val<0 OR val::text IN ('NaN','Infinity','-Infinity') OR val<>round(val,2)
    OR (s->>'dueRule'='enrollment' AND (s->>'daysBefore')::int<>0)
    OR length(btrim(coalesce(s->>'name',''))) NOT BETWEEN 1 AND 100 OR coalesce((s->>'daysBefore')::int,-1) NOT BETWEEN 0 AND 365
    OR s->>'dueRule' NOT IN ('enrollment','first_session','selected_session') OR s->>'dueRule' IS NULL THEN RAISE EXCEPTION 'Enter valid stage names, amounts and due-date rules'; END IF;
  total:=total+val;
 END LOOP;
 IF (mode='percent' AND total<>100) OR (mode='fixed' AND total<>effective) THEN RAISE EXCEPTION 'Percentages must total 100; fixed amounts must equal the effective Session price'; END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(stages) LOOP
  n:=n+1;
  due:=CASE s->>'dueRule' WHEN 'enrollment' THEN enrolled_day WHEN 'first_session' THEN first_day-(s->>'daysBefore')::int ELSE session_day-(s->>'daysBefore')::int END;
  IF due IS NULL THEN RAISE EXCEPTION 'Due date could not be resolved'; END IF;
  val:=CASE WHEN mode='fixed' THEN (s->>'value')::numeric WHEN n=jsonb_array_length(stages) THEN effective-running ELSE trunc(effective*(s->>'value')::numeric/100,2) END;
  running:=running+val;
  "position":=n; name:=btrim(s->>'name'); amount:=val; currency:=curr; due_date:=due; RETURN NEXT;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.billing_plan_stages(uuid,date,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.billing_plan_stages(uuid,date,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_billing_plan(eid uuid, session_day date, stages jsonb, expected_revision int) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE p public.billing_plans%ROWTYPE; today date; prev jsonb;
BEGIN
 IF NOT public.owns_billing(eid) THEN RAISE EXCEPTION 'Enrollment not found or access denied'; END IF;
 PERFORM 1 FROM public.child_instructor_relationships WHERE id=eid AND status IN ('active','pending') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enrollment is inactive; retained invoices are read-only'; END IF;
 PERFORM * FROM public.billing_plan_stages(eid,session_day,stages);
 SELECT * INTO p FROM public.billing_plans WHERE enrollment_id=eid AND session_date=session_day FOR UPDATE;
 IF coalesce(p.revision,0)<>expected_revision THEN RAISE EXCEPTION 'Plan changed on another device. Reload before saving.'; END IF;
 SELECT (now() AT TIME ZONE c.timezone)::date INTO today FROM public.classes c JOIN public.child_instructor_relationships e ON e.class_id=c.id WHERE e.id=eid;
 IF p.id IS NOT NULL AND EXISTS(SELECT 1 FROM public.payment_obligations o WHERE o.plan_id=p.id AND NOT o.superseded AND (o.due_date<today OR EXISTS(SELECT 1 FROM public.payment_records r WHERE r.obligation_id=o.id) OR EXISTS(SELECT 1 FROM public.payment_provider_events v WHERE v.obligation_id=o.id) OR EXISTS(SELECT 1 FROM public.payment_receipts f WHERE f.obligation_id=o.id))) THEN
 RAISE EXCEPTION 'This Session invoice has historical or recorded activity. Keep it unchanged and configure a future Session.'; END IF;
 prev:=to_jsonb(p);
 INSERT INTO public.billing_plans(enrollment_id,session_date,stages) VALUES(eid,session_day,stages)
 ON CONFLICT(enrollment_id,session_date) DO UPDATE SET stages=excluded.stages,revision=billing_plans.revision+1 RETURNING * INTO p;
 UPDATE public.billing_plans bp SET base_price=c.price,base_currency=c.currency,effective_amount=coalesce(ep.amount,c.price),currency=CASE WHEN ep.amount IS NULL THEN c.currency ELSE ep.currency END
 FROM public.child_instructor_relationships e JOIN public.classes c ON c.id=e.class_id LEFT JOIN public.enrollment_pricing ep ON ep.enrollment_id=e.id WHERE bp.id=p.id AND e.id=eid;
 UPDATE public.payment_obligations SET superseded=true WHERE plan_id=p.id AND NOT superseded;
 INSERT INTO public.payment_obligations(plan_id,position,name,amount,currency,due_date,revision)
 SELECT p.id,s.position,s.name,s.amount,s.currency,s.due_date,p.revision FROM public.billing_plan_stages(eid,session_day,stages) s;
 SELECT * INTO p FROM public.billing_plans WHERE id=p.id;
 INSERT INTO public.billing_history(enrollment_id,instructor_id,actor_id,action,before_value,after_value) VALUES(eid,auth.uid(),auth.uid(),'plan_saved',prev,to_jsonb(p));
 RETURN p.id;
END $$;
REVOKE ALL ON FUNCTION public.save_billing_plan(uuid,date,jsonb,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_billing_plan(uuid,date,jsonb,int) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_student_price(eid uuid, price numeric, curr text, reason text, expected_revision int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE prev jsonb; p public.billing_plans%ROWTYPE; today date;
BEGIN
 IF NOT public.owns_billing(eid) THEN RAISE EXCEPTION 'Enrollment not found or access denied'; END IF;
 PERFORM 1 FROM public.child_instructor_relationships WHERE id=eid FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.child_instructor_relationships WHERE id=eid AND status IN ('active','pending')) THEN RAISE EXCEPTION 'Enrollment is inactive'; END IF;
 SELECT to_jsonb(ep) INTO prev FROM public.enrollment_pricing ep WHERE enrollment_id=eid;
 IF coalesce((prev->>'revision')::int,0)<>expected_revision THEN RAISE EXCEPTION 'Price changed on another device. Reload before saving.'; END IF;
 INSERT INTO public.enrollment_pricing(enrollment_id,amount,currency,note) VALUES(eid,price,curr,btrim(reason))
 ON CONFLICT(enrollment_id) DO UPDATE SET amount=excluded.amount,currency=excluded.currency,note=excluded.note,revision=enrollment_pricing.revision+1,updated_at=now();
 SELECT (now() AT TIME ZONE c.timezone)::date INTO today FROM public.classes c JOIN public.child_instructor_relationships e ON e.class_id=c.id WHERE e.id=eid;
 FOR p IN SELECT * FROM public.billing_plans bp WHERE bp.enrollment_id=eid AND bp.session_date>=today LOOP
  IF NOT EXISTS(SELECT 1 FROM public.payment_obligations o WHERE o.plan_id=p.id AND NOT o.superseded AND (o.due_date<today OR EXISTS(SELECT 1 FROM public.payment_records r WHERE r.obligation_id=o.id) OR EXISTS(SELECT 1 FROM public.payment_provider_events v WHERE v.obligation_id=o.id) OR EXISTS(SELECT 1 FROM public.payment_receipts f WHERE f.obligation_id=o.id))) THEN
   PERFORM public.save_billing_plan(eid,p.session_date,p.stages,p.revision);
  END IF;
 END LOOP;
 INSERT INTO public.billing_history(enrollment_id,instructor_id,actor_id,action,before_value,after_value)
 VALUES(eid,auth.uid(),auth.uid(),'price_saved',prev,jsonb_build_object('amount',price,'currency',curr,'note',reason));
END $$;
REVOKE ALL ON FUNCTION public.save_student_price(uuid,numeric,text,text,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_student_price(uuid,numeric,text,text,int) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_payment(oid uuid, request_id uuid, record_status text, record_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE eid uuid; existing public.payment_records%ROWTYPE;
BEGIN
 SELECT p.enrollment_id INTO eid FROM public.billing_plans p JOIN public.payment_obligations o ON o.plan_id=p.id WHERE o.id=oid;
 IF NOT public.owns_billing(eid) THEN RAISE EXCEPTION 'Payment not found or access denied'; END IF;
 PERFORM 1 FROM public.child_instructor_relationships WHERE id=eid FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.payment_obligations WHERE id=oid AND superseded) THEN RAISE EXCEPTION 'Reload this invoice before recording'; END IF;
 INSERT INTO public.payment_records VALUES(request_id,oid,record_status,btrim(record_note),auth.uid(),now()) ON CONFLICT(id) DO NOTHING;
 SELECT * INTO existing FROM public.payment_records WHERE id=request_id;
 IF existing.obligation_id<>oid OR existing.status<>record_status OR existing.note<>btrim(record_note) THEN RAISE EXCEPTION 'Request changed. Reload and retry.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.record_payment(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid,uuid,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_payment_document_settings(config jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE k text; prev jsonb;
BEGIN
 IF NOT public.auth_user_is_instructor() THEN RAISE EXCEPTION 'Instructor account required'; END IF;
 IF jsonb_typeof(config)<>'object' THEN RAISE EXCEPTION 'Document settings must be structured fields'; END IF;
 FOR k IN SELECT jsonb_object_keys(config) LOOP
  IF k NOT IN ('displayName','invoiceTitle','receiptTitle','amountLabel','dueLabel','studentLabel','contact','footer','showLogo','showStudent','showCourse','showDue','showReference','showBasePrice')
  OR length(config->>k)>1000 THEN RAISE EXCEPTION 'Invalid document field'; END IF;
  IF k NOT LIKE 'show%' AND jsonb_typeof(config->k)<>'string' THEN RAISE EXCEPTION 'Document text fields must be text'; END IF;
  IF k IN ('invoiceTitle','receiptTitle','amountLabel','dueLabel','studentLabel') AND length(btrim(config->>k)) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Enter a document title or label (1–100 characters)'; END IF;
  IF k='displayName' AND length(config->>k)>120 THEN RAISE EXCEPTION 'Display name must be at most 120 characters'; END IF;
  IF k LIKE 'show%' AND jsonb_typeof(config->k)<>'boolean' THEN RAISE EXCEPTION 'Visibility fields must be true or false'; END IF;
 END LOOP;
 SELECT settings INTO prev FROM public.payment_document_settings WHERE instructor_id=auth.uid() FOR UPDATE;
 INSERT INTO public.payment_document_settings VALUES(auth.uid(),config,now()) ON CONFLICT(instructor_id) DO UPDATE SET settings=excluded.settings,updated_at=now();
 INSERT INTO public.billing_history(instructor_id,actor_id,action,before_value,after_value) VALUES(auth.uid(),auth.uid(),'document_settings_saved',prev,config);
END $$;
REVOKE ALL ON FUNCTION public.save_payment_document_settings(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_payment_document_settings(jsonb) TO authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('payment-receipts','payment-receipts',false,10485760,ARRAY['application/pdf','image/png','image/jpeg'])
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
DROP POLICY IF EXISTS receipt_read ON storage.objects;
CREATE POLICY receipt_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='payment-receipts' AND EXISTS(SELECT 1 FROM public.payment_receipts r WHERE r.path=storage.objects.name));
DROP POLICY IF EXISTS receipt_write ON storage.objects;
CREATE POLICY receipt_write ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='payment-receipts' AND EXISTS(SELECT 1 FROM public.child_instructor_relationships e WHERE e.id::text=(storage.foldername(name))[1] AND public.owns_billing(e.id)));
DROP POLICY IF EXISTS receipt_cleanup ON storage.objects;
CREATE POLICY receipt_cleanup ON storage.objects FOR DELETE TO authenticated USING(bucket_id='payment-receipts' AND NOT EXISTS(SELECT 1 FROM public.payment_receipts r WHERE r.path=storage.objects.name) AND EXISTS(SELECT 1 FROM public.child_instructor_relationships e WHERE e.id::text=(storage.foldername(name))[1] AND public.owns_billing(e.id)));
CREATE OR REPLACE FUNCTION public.attach_payment_receipt(oid uuid,rid uuid,file_path text,file_name text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE eid uuid;
BEGIN
 SELECT p.enrollment_id INTO eid FROM public.billing_plans p JOIN public.payment_obligations o ON o.plan_id=p.id WHERE o.id=oid;
 IF NOT public.owns_billing(eid) THEN RAISE EXCEPTION 'Payment not found or access denied'; END IF;
 PERFORM 1 FROM public.child_instructor_relationships WHERE id=eid FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.payment_obligations WHERE id=oid AND superseded) THEN RAISE EXCEPTION 'Reload this invoice'; END IF;
 IF split_part(file_path,'/',1)<>eid::text OR split_part(file_path,'/',2)<>rid::text OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='payment-receipts' AND name=file_path) THEN RAISE EXCEPTION 'Private receipt upload not found'; END IF;
 INSERT INTO public.payment_receipts VALUES(rid,oid,file_path,file_name,now()) ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.payment_receipts WHERE id=rid AND obligation_id=oid AND path=file_path AND name=file_name) THEN RAISE EXCEPTION 'Receipt request changed'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.attach_payment_receipt(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.attach_payment_receipt(uuid,uuid,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.get_billing_workspace(eid uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public SET row_security=off AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object(
 'id',e.id,'childId',e.child_id,'studentName',ch.first_name||' '||ch.last_name,'courseId',c.id,'courseName',c.name,'instructorId',c.instructor_id,'timezone',c.timezone,'enrolledAt',e.created_at,
 'enrollmentStatus',e.status,'basePrice',c.price,'baseCurrency',c.currency,'pricing',(SELECT to_jsonb(p) FROM public.enrollment_pricing p WHERE p.enrollment_id=e.id),
 'plans',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('obligations',coalesce((SELECT jsonb_agg(to_jsonb(o)||jsonb_build_object(
 'records',coalesce((SELECT jsonb_agg(r ORDER BY r.created_at,r.id) FROM public.payment_records r WHERE r.obligation_id=o.id),'[]'::jsonb),
 'events',coalesce((SELECT jsonb_agg(v ORDER BY v.created_at,v.id) FROM public.payment_provider_events v WHERE v.obligation_id=o.id),'[]'::jsonb),
 'receipts',coalesce((SELECT jsonb_agg(f ORDER BY f.created_at,f.id) FROM public.payment_receipts f WHERE f.obligation_id=o.id),'[]'::jsonb)) ORDER BY o.position) FROM public.payment_obligations o WHERE o.plan_id=p.id AND NOT o.superseded),'[]'::jsonb)) ORDER BY p.session_date) FROM public.billing_plans p WHERE p.enrollment_id=e.id),'[]'::jsonb),
 'history',coalesce((SELECT jsonb_agg(h ORDER BY h.created_at DESC,h.id) FROM public.billing_history h WHERE h.enrollment_id=e.id),'[]'::jsonb)
 ) ORDER BY c.name,ch.first_name,e.id),'[]'::jsonb)
 FROM public.child_instructor_relationships e JOIN public.classes c ON c.id=e.class_id JOIN public.children ch ON ch.id=e.child_id
 WHERE public.can_read_billing(e.id) AND (eid IS NULL OR eid=e.id) AND (e.status IN ('active','pending') OR EXISTS(SELECT 1 FROM public.billing_plans bp WHERE bp.enrollment_id=e.id));
$$;
REVOKE ALL ON FUNCTION public.get_billing_workspace(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_billing_workspace(uuid) TO authenticated;
-- Course defaults refresh only untouched future invoices without a student override.
CREATE OR REPLACE FUNCTION public.refresh_course_billing() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE p public.billing_plans%ROWTYPE; today date := (now() AT TIME ZONE NEW.timezone)::date;
BEGIN
 IF NEW.price IS NOT DISTINCT FROM OLD.price AND NEW.currency IS NOT DISTINCT FROM OLD.currency THEN RETURN NEW; END IF;
 FOR p IN SELECT bp.* FROM public.billing_plans bp JOIN public.child_instructor_relationships e ON e.id=bp.enrollment_id LEFT JOIN public.enrollment_pricing ep ON ep.enrollment_id=e.id
 WHERE e.class_id=NEW.id AND ep.amount IS NULL AND bp.session_date>=today LOOP
 IF NOT EXISTS(SELECT 1 FROM public.payment_obligations o WHERE o.plan_id=p.id AND NOT o.superseded AND (o.due_date<today OR EXISTS(SELECT 1 FROM public.payment_records r WHERE r.obligation_id=o.id) OR EXISTS(SELECT 1 FROM public.payment_provider_events v WHERE v.obligation_id=o.id) OR EXISTS(SELECT 1 FROM public.payment_receipts f WHERE f.obligation_id=o.id))) THEN
 PERFORM public.save_billing_plan(p.enrollment_id,p.session_date,p.stages,p.revision);
 END IF;
 END LOOP;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS refresh_course_billing ON public.classes;
CREATE TRIGGER refresh_course_billing AFTER UPDATE OF price,currency ON public.classes FOR EACH ROW EXECUTE FUNCTION public.refresh_course_billing();
-- A parent with a historical invoice can still obtain the relevant business identity.
DROP POLICY IF EXISTS instructor_branding_read ON public.instructor_branding;
CREATE POLICY instructor_branding_read ON public.instructor_branding FOR SELECT TO authenticated USING(instructor_id=auth.uid() OR EXISTS(SELECT 1 FROM public.child_instructor_relationships e WHERE e.instructor_id=instructor_branding.instructor_id AND public.can_read_billing(e.id)));
DROP POLICY IF EXISTS instructor_branding_logo_read ON storage.objects;
CREATE POLICY instructor_branding_logo_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='instructor-branding' AND ((storage.foldername(name))[1]=auth.uid()::text OR EXISTS(SELECT 1 FROM public.child_instructor_relationships e WHERE e.instructor_id::text=(storage.foldername(name))[1] AND public.can_read_billing(e.id))));
CREATE OR REPLACE FUNCTION public.retire_course_enrollment(cid uuid, child uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE eid uuid;
BEGIN
 PERFORM 1 FROM public.classes WHERE id=cid AND instructor_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found or access denied'; END IF;
 SELECT id INTO eid FROM public.child_instructor_relationships WHERE class_id=cid AND child_id=child FOR UPDATE;
 IF eid IS NULL THEN RETURN; END IF;
 DELETE FROM public.class_slot_assignments WHERE class_id=cid AND child_id=child;
 UPDATE public.child_instructor_relationships SET status='inactive',slot_start_time=NULL WHERE id=eid;
 INSERT INTO public.billing_history(enrollment_id,instructor_id,actor_id,action) VALUES(eid,auth.uid(),auth.uid(),'enrollment_retired');
END $$;
REVOKE ALL ON FUNCTION public.retire_course_enrollment(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.retire_course_enrollment(uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.protect_billing_enrollment_identity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
BEGIN
 IF (NEW.class_id IS DISTINCT FROM OLD.class_id OR NEW.child_id IS DISTINCT FROM OLD.child_id OR NEW.instructor_id IS DISTINCT FROM OLD.instructor_id)
 AND (EXISTS(SELECT 1 FROM public.enrollment_pricing WHERE enrollment_id=OLD.id) OR EXISTS(SELECT 1 FROM public.billing_plans WHERE enrollment_id=OLD.id)) THEN RAISE EXCEPTION 'Billing enrollment identity is immutable'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_billing_enrollment_identity ON public.child_instructor_relationships;
CREATE TRIGGER protect_billing_enrollment_identity BEFORE UPDATE ON public.child_instructor_relationships FOR EACH ROW EXECUTE FUNCTION public.protect_billing_enrollment_identity();
-- Keep trigger helpers inaccessible through the Data API.
REVOKE ALL ON FUNCTION public.refresh_course_billing(), public.protect_billing_enrollment_identity() FROM PUBLIC,anon,authenticated;
-- Foreign keys are not indexed automatically; these support scoped reads and audit history.
CREATE INDEX IF NOT EXISTS payment_records_obligation_idx ON public.payment_records(obligation_id,created_at,id);
CREATE INDEX IF NOT EXISTS payment_records_actor_idx ON public.payment_records(actor_id);
CREATE INDEX IF NOT EXISTS payment_provider_events_obligation_idx ON public.payment_provider_events(obligation_id,created_at,id);
CREATE INDEX IF NOT EXISTS payment_receipts_obligation_idx ON public.payment_receipts(obligation_id,created_at,id);
CREATE INDEX IF NOT EXISTS billing_history_enrollment_idx ON public.billing_history(enrollment_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS billing_history_instructor_idx ON public.billing_history(instructor_id);
CREATE INDEX IF NOT EXISTS billing_history_actor_idx ON public.billing_history(actor_id);
NOTIFY pgrst, 'reload schema';
COMMIT;
