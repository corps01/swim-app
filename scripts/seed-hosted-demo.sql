-- SplashPass hosted demo reset + seed for the connected Supabase project.
-- Destructive: removes non-system application records and Auth users other than the two named accounts.
-- Existing Auth IDs, identities, and passwords for those accounts are preserved.

BEGIN;
SET LOCAL search_path = public, extensions, auth, pg_catalog;

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL OR to_regclass('public.children') IS NULL
     OR to_regclass('public.parent_child_relationships') IS NULL
     OR to_regclass('public.child_instructor_relationships') IS NULL
     OR to_regclass('public.classes') IS NULL THEN
    RAISE EXCEPTION 'Core SplashPass tables are missing from the connected database.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='classes' AND column_name='course_type_id'
  ) OR to_regclass('public.course_types') IS NULL THEN
    RAISE EXCEPTION 'Course type schema is missing (classes.course_type_id). Apply docs/sql/35-course-types.sql.';
  END IF;
  IF to_regclass('public.course_waitlist_entries') IS NULL OR to_regclass('public.payment_receipts') IS NULL
     OR to_regclass('public.form_submissions') IS NULL OR to_regclass('public.class_slot_assignments') IS NULL
     OR to_regclass('public.instructor_locations') IS NULL OR to_regclass('public.question_bank') IS NULL THEN
    RAISE EXCEPTION 'Required schema is incomplete. Apply docs/sql/29–36 after the base migrations.';
  END IF;
  IF (SELECT count(*) FROM public.question_bank WHERE category='isr_buds')<5 THEN
    RAISE EXCEPTION 'The ISR BUDS question bank is missing. Apply docs/sql/07-questionnaire-engine.sql and docs/sql/10-buds-fitness.sql.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='payment_methods') THEN
    RAISE EXCEPTION 'Instructor payment_methods is missing. Apply docs/sql/13-payment-methods.sql.';
  END IF;
END $$;

CREATE TEMP TABLE _demo_accounts ON COMMIT DROP AS
SELECT CASE lower(email)
         WHEN 'feyey61013@aminavin.com' THEN 'instructor'
         WHEN 'gamitoy236@aminavin.com' THEN 'parent'
       END AS kind, id
FROM auth.users
WHERE lower(email) IN ('feyey61013@aminavin.com','gamitoy236@aminavin.com');
DO $$ BEGIN
  IF (SELECT count(*) FROM _demo_accounts) <> 2 THEN
    RAISE EXCEPTION 'Both requested Auth accounts must exist before this hosted seed runs.';
  END IF;
END $$;
CREATE TEMP TABLE _demo_timezone ON COMMIT DROP AS
SELECT coalesce(
  (SELECT c.timezone FROM public.classes c
   WHERE c.instructor_id=(SELECT id FROM _demo_accounts WHERE kind='instructor')
     AND nullif(btrim(c.timezone),'') IS NOT NULL
   ORDER BY c.created_at DESC LIMIT 1),
  current_setting('TimeZone')
) AS name;

-- Child-to-parent dependency order. System question-bank rows are retained.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'payment_receipts','payment_records','payment_provider_events','payment_obligations','billing_history','billing_plans','enrollment_pricing','payment_document_settings',
    'schedule_change_notifications','course_booking_outbox','course_waitlist_audit','course_waitlist_entries',
    'form_submissions','class_forms','form_template_questions','form_templates',
    'attendance_logs','form_reminders_log','buds_deck_overrides','progress_log_cheers','progress_logs',
    'class_slot_assignments','class_slot_open_days','class_schedule_exceptions','class_schedule_rules','enrollment_requests',
    'public_course_listings','instructor_public_pages','notification_preferences',
    'child_instructor_relationships','parent_child_relationships','classes','children','course_types','instructor_locations','instructor_branding'
  ] LOOP
    IF to_regclass(format('public.%I',t)) IS NOT NULL THEN
      EXECUTE format('DELETE FROM public.%I',t);
    END IF;
  END LOOP;
  DELETE FROM public.question_bank WHERE instructor_id IS NOT NULL;
END $$;

-- Keep only the two requested Auth accounts and their profile records.
DELETE FROM public.profiles
WHERE id NOT IN (SELECT id FROM _demo_accounts);
DELETE FROM auth.users
WHERE id NOT IN (SELECT id FROM _demo_accounts);

INSERT INTO public.profiles (id,role,full_name,phone,payment_methods,preferred_locale)
SELECT id,'instructor','Maya Bennett','+1 212-555-0148',
  '[{"provider":"paypal","account_identifier":"https://paypal.me/AminavinSwimDemo","instructions":"Include the student name and Course code.","is_active":true},{"provider":"venmo","account_identifier":"@AminavinSwimDemo","instructions":"Add the student name and Session date.","is_active":true},{"provider":"cashapp","account_identifier":"$AminavinDemo","instructions":"Use the student name in the note.","is_active":true}]'::jsonb,'en'
FROM _demo_accounts WHERE kind='instructor'
ON CONFLICT (id) DO UPDATE SET role=excluded.role,full_name=excluded.full_name,phone=excluded.phone,payment_methods=excluded.payment_methods,preferred_locale=excluded.preferred_locale;
INSERT INTO public.profiles (id,role,full_name,phone,preferred_locale)
SELECT id,'parent','Jordan Bennett','+1 718-555-0192','en'
FROM _demo_accounts WHERE kind='parent'
ON CONFLICT (id) DO UPDATE SET role=excluded.role,full_name=excluded.full_name,phone=excluded.phone,preferred_locale=excluded.preferred_locale;

INSERT INTO public.notification_preferences (user_id)
SELECT id FROM _demo_accounts ON CONFLICT (user_id) DO NOTHING;
INSERT INTO public.instructor_branding (instructor_id,business_name,student_term_singular,student_term_plural)
SELECT id,'Aminavin Swim Studio','student','students' FROM _demo_accounts WHERE kind='instructor'
ON CONFLICT (instructor_id) DO UPDATE SET business_name=excluded.business_name,student_term_singular=excluded.student_term_singular,student_term_plural=excluded.student_term_plural,updated_at=now();
INSERT INTO public.payment_document_settings (instructor_id,settings)
SELECT id,'{}'::jsonb FROM _demo_accounts WHERE kind='instructor'
ON CONFLICT (instructor_id) DO UPDATE SET settings=excluded.settings,updated_at=now();

INSERT INTO public.children (id,first_name,last_name,date_of_birth,notes) VALUES
 ('a1111111-1111-4111-8111-111111111111','Sofia','Bennett','2019-05-14','Comfortable with supported floats; practicing independent back floats and calm wall returns.'),
 ('a2222222-2222-4222-8222-222222222222','Leo','Bennett','2022-09-02','Enjoys water play; building comfort with face wetting and supported front floats.')
ON CONFLICT (id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,date_of_birth=excluded.date_of_birth,notes=excluded.notes;
INSERT INTO public.parent_child_relationships (parent_id,child_id,relationship)
SELECT p.id,c.id,'Parent'
FROM _demo_accounts p CROSS JOIN public.children c
WHERE p.kind='parent' AND c.id IN ('a1111111-1111-4111-8111-111111111111','a2222222-2222-4222-8222-222222222222');

INSERT INTO public.instructor_locations (id,instructor_id,name,address,notes,lat,lng)
SELECT 'e1111111-1111-4111-8111-111111111111',id,'East River Aquatic Center','Upper East Side, New York, NY','Meet at the east entrance; use the shallow teaching pool.',40.7681,-73.9562 FROM _demo_accounts WHERE kind='instructor';
INSERT INTO public.instructor_locations (id,instructor_id,name,address,notes,lat,lng)
SELECT 'e2222222-2222-4222-8222-222222222222',id,'Brooklyn Community Pool','Prospect Heights, Brooklyn, NY','Check in at the front desk; family seating is beside the lap pool.',40.6778,-73.9680 FROM _demo_accounts WHERE kind='instructor';

INSERT INTO public.course_types (id,instructor_id,name,duration_minutes,notes)
SELECT 'd1111111-1111-4111-8111-111111111111',id,'ISR Full Session',30,'Full foundational course with daily safety and self-rescue practice.' FROM _demo_accounts WHERE kind='instructor';
INSERT INTO public.course_types (id,instructor_id,name,duration_minutes,notes)
SELECT 'd2222222-2222-4222-8222-222222222222',id,'ISR Refresher',30,'Short refresher course for returning students.' FROM _demo_accounts WHERE kind='instructor';

CREATE TEMP TABLE _demo_dates ON COMMIT DROP AS
SELECT (now() AT TIME ZONE (SELECT name FROM _demo_timezone))::date AS local_today,
       extract(isodow FROM (now() AT TIME ZONE (SELECT name FROM _demo_timezone))::date)::int AS local_isodow,
       ((now() AT TIME ZONE (SELECT name FROM _demo_timezone))::date +
         (7 + ((5 - extract(isodow FROM (now() AT TIME ZONE (SELECT name FROM _demo_timezone))::date)::int + 7) % 7)))::date AS next_friday,
       ((now() AT TIME ZONE (SELECT name FROM _demo_timezone))::date - 30)::date AS effective_from,
       ((now() AT TIME ZONE (SELECT name FROM _demo_timezone))::date + 180)::date AS effective_until;

INSERT INTO public.classes (
 id,instructor_id,name,location,schedule_details,class_code,max_capacity,timezone,slot_interval_minutes,
 price,currency,payment_terms_notes,payment_schedule,course_type_id,course_type_name,status,waitlist_enabled,
 booking_opens_at,booking_closes_at,cancellation_cutoff_hours,age_min,age_max
)
SELECT 'c1111111-1111-4111-8111-111111111111',p.id,'ISR Full Session · Weekday Afternoons',
 'East River Aquatic Center','Weekdays · 4:00–5:00 PM','FYE610',4,(SELECT name FROM _demo_timezone),30,50.00,'USD',
 '50% at enrollment; 50% one week before the Course starts.',
 '{"kind":"percent","totalAmount":600,"estimatedSessionCount":12,"stages":[{"name":"Enrollment deposit","value":50,"dueRule":"enrollment","daysBefore":0},{"name":"Before Course start","value":50,"dueRule":"course_start","daysBefore":7}]}',
 'd1111111-1111-4111-8111-111111111111','ISR Full Session','open',true,now()-interval '1 day',now()+interval '180 days',24,3,12
FROM _demo_accounts p WHERE p.kind='instructor';
INSERT INTO public.classes (
 id,instructor_id,name,location,schedule_details,class_code,max_capacity,timezone,slot_interval_minutes,
 price,currency,payment_terms_notes,payment_schedule,course_type_id,course_type_name,status,waitlist_enabled,
 booking_opens_at,booking_closes_at,cancellation_cutoff_hours,age_min,age_max
)
SELECT 'c2222222-2222-4222-8222-222222222222',p.id,'ISR Refresher · Saturday Mornings',
 'Brooklyn Community Pool','Sat · 10:00–10:30 AM','GAM236',1,(SELECT name FROM _demo_timezone),30,55.00,'USD',
 '50% at enrollment; remaining balance due before the first Session.',
 '{"kind":"percent","totalAmount":220,"estimatedSessionCount":4,"stages":[{"name":"Enrollment deposit","value":50,"dueRule":"enrollment","daysBefore":0},{"name":"Before first Session","value":50,"dueRule":"course_start","daysBefore":1}]}',
 'd2222222-2222-4222-8222-222222222222','ISR Refresher','open',true,now()-interval '1 day',now()+interval '180 days',24,3,12
FROM _demo_accounts p WHERE p.kind='instructor';

INSERT INTO public.class_schedule_rules (class_id,day_of_week,start_time,end_time,location_detail,effective_from,effective_until,max_students)
SELECT 'c1111111-1111-4111-8111-111111111111',d.day,'16:00','17:00','Shallow teaching pool',ds.effective_from,ds.effective_until,2
FROM (SELECT generate_series(1,5) AS day UNION SELECT local_isodow FROM _demo_dates WHERE local_isodow IN (6,7)) d
CROSS JOIN _demo_dates ds;
INSERT INTO public.class_schedule_rules (class_id,day_of_week,start_time,end_time,location_detail,effective_from,effective_until,max_students)
SELECT 'c2222222-2222-4222-8222-222222222222',6,'10:00','10:30','Teaching pool, lane 1',effective_from,effective_until,1 FROM _demo_dates;

INSERT INTO public.child_instructor_relationships (id,child_id,instructor_id,status,class_id,slot_start_time)
SELECT 'b1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111111',p.id,'active','c1111111-1111-4111-8111-111111111111',NULL FROM _demo_accounts p WHERE p.kind='instructor';
INSERT INTO public.child_instructor_relationships (id,child_id,instructor_id,status,class_id,slot_start_time)
SELECT 'b2222222-2222-4222-8222-222222222222','a2222222-2222-4222-8222-222222222222',p.id,'active','c1111111-1111-4111-8111-111111111111',NULL FROM _demo_accounts p WHERE p.kind='instructor';
INSERT INTO public.child_instructor_relationships (id,child_id,instructor_id,status,class_id,slot_start_time)
SELECT 'b3333333-3333-4333-8333-333333333333','a1111111-1111-4111-8111-111111111111',p.id,'active','c2222222-2222-4222-8222-222222222222',NULL FROM _demo_accounts p WHERE p.kind='instructor';
UPDATE public.classes SET status='full' WHERE id='c2222222-2222-4222-8222-222222222222';

INSERT INTO public.class_slot_assignments (class_id,child_id,day_of_week,slot_start_time)
SELECT 'c1111111-1111-4111-8111-111111111111'::uuid,'a1111111-1111-4111-8111-111111111111'::uuid,day_of_week,'16:00'::time
FROM public.class_schedule_rules WHERE class_id='c1111111-1111-4111-8111-111111111111'
UNION ALL
SELECT 'c2222222-2222-4222-8222-222222222222'::uuid,'a1111111-1111-4111-8111-111111111111'::uuid,6,'10:00'::time;

INSERT INTO public.course_waitlist_entries (id,class_id,parent_id,child_id,request_id,position,status)
SELECT 'f1111111-1111-4111-8111-111111111111','c2222222-2222-4222-8222-222222222222',p.id,
 'a2222222-2222-4222-8222-222222222222','f2222222-2222-4222-8222-222222222222',1,'waiting'
FROM _demo_accounts p WHERE p.kind='parent';

INSERT INTO public.form_templates (id,instructor_id,title,description,is_active)
SELECT '11111111-1111-4111-8111-111111111224',id,'Daily BUDS Check-in','Required daily health and readiness questions for each scheduled Session.',true
FROM _demo_accounts WHERE kind='instructor';
INSERT INTO public.form_template_questions (template_id,question_id,sort_order,is_required)
SELECT '11111111-1111-4111-8111-111111111224',id,coalesce(bank_order,100),true
FROM public.question_bank WHERE category='isr_buds';
INSERT INTO public.class_forms (class_id,template_id,is_mandatory_for_enrollment) VALUES
 ('c1111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111224',true),
 ('c2222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111224',true);

INSERT INTO public.question_bank (id,instructor_id,category,question_text,input_type,options,bank_order,required_by_default) VALUES
 ('11111111-1111-4111-8111-111111111225',(SELECT id FROM _demo_accounts WHERE kind='instructor'),'legal','I have reviewed the Course safety and participation information.','yes_no',NULL,1,true),
 ('11111111-1111-4111-8111-111111111226',(SELECT id FROM _demo_accounts WHERE kind='instructor'),'legal','Emergency contact updates or notes','textarea',NULL,2,false)
ON CONFLICT (id) DO UPDATE SET instructor_id=excluded.instructor_id,category=excluded.category,question_text=excluded.question_text,input_type=excluded.input_type,options=excluded.options,bank_order=excluded.bank_order,required_by_default=excluded.required_by_default;
INSERT INTO public.form_templates (id,instructor_id,title,description,is_active)
SELECT '11111111-1111-4111-8111-111111111227',id,'Seasonal Participation Waiver','Please review and confirm before the first Course Session.',true FROM _demo_accounts WHERE kind='instructor';
INSERT INTO public.form_template_questions (template_id,question_id,sort_order,is_required) VALUES
 ('11111111-1111-4111-8111-111111111227','11111111-1111-4111-8111-111111111225',1,true),
 ('11111111-1111-4111-8111-111111111227','11111111-1111-4111-8111-111111111226',2,false);
INSERT INTO public.class_forms (class_id,template_id,is_mandatory_for_enrollment) VALUES
 ('c1111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111227',true);

INSERT INTO public.form_submissions (id,child_id,class_id,template_id,signed_by,answers_json,legal_text_snapshot,signature_data_url,signed_at,session_date)
SELECT '77777777-7777-4777-8777-777777777777','a1111111-1111-4111-8111-111111111111','c1111111-1111-4111-8111-111111111111',
 '11111111-1111-4111-8111-111111111224',p.id,
 (SELECT jsonb_agg(jsonb_build_object('question_text',q.question_text,'input_type',q.input_type,'answer',
   CASE WHEN q.question_text='Fever since the last lesson?' OR q.question_text='Vomiting since the last lesson?' OR q.question_text='Diarrhea since the last lesson?' THEN 'no'
        WHEN q.question_text ILIKE 'Time of last meal%' THEN '11:00 AM'
        WHEN q.question_text ILIKE 'Hours of sleep%' THEN '9'
        WHEN q.input_type='yes_no' THEN 'no'
        WHEN q.input_type='select' THEN coalesce(q.options->>0,'No concerns')
        ELSE 'No concerns reported' END) ORDER BY ftq.sort_order)
  FROM public.form_template_questions ftq JOIN public.question_bank q ON q.id=ftq.question_id WHERE ftq.template_id='11111111-1111-4111-8111-111111111224'),
 'I confirm these answers are accurate for today’s Session.',
 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="220" height="60"%3E%3Cpath d="M10 40 Q45 5 75 35 T140 30 T205 25" fill="none" stroke="%23111" stroke-width="3"/%3E%3C/svg%3E',
 now(),ds.local_today
FROM _demo_accounts p CROSS JOIN _demo_dates ds WHERE p.kind='parent';
INSERT INTO public.form_submissions (id,child_id,class_id,template_id,signed_by,answers_json,legal_text_snapshot,signature_data_url,signed_at)
SELECT '88888888-8888-4888-8888-888888888888','a1111111-1111-4111-8111-111111111111','c1111111-1111-4111-8111-111111111111',
 '11111111-1111-4111-8111-111111111227',p.id,
 '[{"question_text":"I have reviewed the Course safety and participation information.","input_type":"yes_no","answer":"yes"},{"question_text":"Emergency contact updates or notes","input_type":"textarea","answer":"No changes."}]'::jsonb,
 'I have reviewed the Course safety and participation information.',
 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="220" height="60"%3E%3Cpath d="M10 40 Q45 5 75 35 T140 30 T205 25" fill="none" stroke="%23111" stroke-width="3"/%3E%3C/svg%3E',now()
FROM _demo_accounts p WHERE p.kind='parent';

INSERT INTO public.class_schedule_exceptions (class_id,exception_date,is_cancelled,override_start_time,override_end_time,note)
SELECT 'c1111111-1111-4111-8111-111111111111',next_friday,false,'16:30','17:30','Pool maintenance: next Friday Session starts 30 minutes later.' FROM _demo_dates;
INSERT INTO public.attendance_logs (class_id,child_id,session_date,mark,marked_by)
SELECT 'c1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111111',local_today,'present',i.id FROM _demo_dates CROSS JOIN _demo_accounts i WHERE i.kind='instructor';
INSERT INTO public.attendance_logs (class_id,child_id,session_date,mark,marked_by)
SELECT 'c1111111-1111-4111-8111-111111111111','a2222222-2222-4222-8222-222222222222',local_today,'absent',i.id FROM _demo_dates CROSS JOIN _demo_accounts i WHERE i.kind='instructor';

-- Sample manual payment plan and recorded payment. The app generates payment-record PDFs from these rows.
INSERT INTO public.billing_plans (id,enrollment_id,session_date,stages,revision,base_price,base_currency,effective_amount,currency)
SELECT '22222222-2222-4222-8222-222222222222','b1111111-1111-4111-8111-111111111111',ds.next_friday,
 '[{"name":"Session deposit","kind":"percent","value":50,"dueRule":"enrollment","daysBefore":0},{"name":"Before Session","kind":"percent","value":50,"dueRule":"first_session","daysBefore":1}]'::jsonb,
 1,50.00,'USD',50.00,'USD' FROM _demo_dates ds;
INSERT INTO public.payment_obligations (id,plan_id,position,name,amount,currency,due_date,revision,superseded) VALUES
 ('33333333-3333-4333-8333-333333333333','22222222-2222-4222-8222-222222222222',1,'Session deposit',25.00,'USD',(SELECT local_today FROM _demo_dates),1,false),
 ('33333333-3333-4333-8333-333333333334','22222222-2222-4222-8222-222222222222',2,'Before Session',25.00,'USD',(SELECT next_friday-1 FROM _demo_dates),1,false);
INSERT INTO public.payment_records (id,obligation_id,status,note,actor_id)
SELECT '44444444-4444-4444-8444-444444444444','33333333-3333-4333-8333-333333333333','recorded','Demo payment record for an external payment app; no money processed.',id FROM _demo_accounts WHERE kind='instructor';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.classes WHERE instructor_id=(SELECT id FROM _demo_accounts WHERE kind='instructor'))<>2
     OR (SELECT count(*) FROM public.children)<>2
     OR (SELECT count(*) FROM public.child_instructor_relationships WHERE class_id='c1111111-1111-4111-8111-111111111111' AND status='active')<>2
     OR (SELECT count(*) FROM public.course_waitlist_entries WHERE status='waiting')<>1
     OR (SELECT count(*) FROM public.form_submissions WHERE template_id='11111111-1111-4111-8111-111111111224' AND session_date=(SELECT local_today FROM _demo_dates))<>1
     OR EXISTS (SELECT 1 FROM public.form_submissions WHERE child_id='a2222222-2222-4222-8222-222222222222' AND template_id='11111111-1111-4111-8111-111111111224' AND session_date=(SELECT local_today FROM _demo_dates)) THEN
    RAISE EXCEPTION 'Seed verification failed; transaction will roll back.';
  END IF;
END $$;

COMMIT;

SELECT 'hosted demo seed complete' AS status,
  (SELECT count(*) FROM public.classes WHERE instructor_id=(SELECT id FROM auth.users WHERE lower(email)='feyey61013@aminavin.com')) AS courses,
  (SELECT count(*) FROM public.children) AS children,
  (SELECT count(*) FROM public.form_submissions WHERE session_date IS NOT NULL) AS daily_buds_submissions,
  (SELECT count(*) FROM public.course_waitlist_entries WHERE status='waiting') AS waiting_entries;
