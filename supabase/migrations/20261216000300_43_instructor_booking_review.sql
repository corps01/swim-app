-- Public bookings require a decision. Preserve all existing decisions and receipts.
alter table public.booking_requests alter column status set default 'pending_review';
alter table public.classes alter column auto_accept set default false;

-- Runs before reserve_booking. Identity and status come from the server even for older clients.
create or replace function public.require_booking_policy()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or new.parent_user_id is distinct from auth.uid() or new.swimmer_id is null then
   raise exception 'Sign in as a parent and choose your student.';
 end if;
 if new.waivers_acknowledged->'booking_policy_v1' is distinct from 'true'::jsonb then
   raise exception 'Review and accept the booking policy to continue.';
 end if;
 select u.email,coalesce(nullif(btrim(p.full_name),''),split_part(u.email,'@',1))
 into new.parent_email,new.parent_name
 from auth.users u join public.profiles p on p.id=u.id
 where u.id=auth.uid() and p.role='parent' and u.deleted_at is null;
 if new.parent_email is null then raise exception 'A parent account with an email is required.'; end if;
 new.status:='pending_review';
 new.payment_status:='unpaid';
 new.approved_at:=null;
 new.sms_opt_in:=false;
 new.waivers_acknowledged:=jsonb_build_object('booking_policy_v1',true,'accepted_at',now());
 return new;
end $$;
revoke all on function public.require_booking_policy() from public,anon,authenticated;

create or replace function public.request_course_booking(
 p_course uuid,p_rule uuid,p_time time,p_student uuid,p_expected_price numeric,p_accepted boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.classes; r public.class_schedule_rules; existing public.booking_requests;
 email_address text; account_name text;
begin
 if auth.uid() is null or p_accepted is not true or p_time is null or p_student is null or
    not public.auth_user_is_parent_of_child(p_student) then raise exception 'Choose your student and accept the booking policy.'; end if;
 select u.email,coalesce(nullif(btrim(p.full_name),''),split_part(u.email,'@',1)) into email_address,account_name from auth.users u join public.profiles p on p.id=u.id
 where u.id=auth.uid() and p.role='parent';
 if email_address is null then raise exception 'Sign in as a parent.'; end if;
 select * into c from public.classes where id=p_course and is_public for update;
 if not found then raise exception 'This course is no longer available.'; end if;
 select * into existing from public.booking_requests where parent_user_id=auth.uid() and course_id=c.id
 and swimmer_id=p_student and slot_id=p_rule and slot_start_time=p_time
 and status in ('pending_review','approved','enrolled') and payment_status<>'refunded' limit 1;
 if found then return jsonb_build_object('id',existing.id,'status',existing.status); end if;
 if c.price is null or c.price is distinct from p_expected_price or coalesce(c.currency,'USD')<>'USD' then
   raise exception 'Pricing changed. Review the course again.';
 end if;
 select * into r from public.class_schedule_rules where id=p_rule and class_id=c.id and is_public for update;
 if not found then raise exception 'The schedule changed. Choose a new time.'; end if;
 return public.create_booking_request(p_instructor_id=>c.instructor_id,p_course_id=>c.id,p_slot_id=>r.id,
    p_facility_id=>r.facility_id,p_day_of_week=>r.day_of_week::integer,p_slot_start=>p_time,
    p_swimmer_id=>p_student,p_parent_name=>account_name,p_parent_email=>email_address,
    p_booking_permission_granted=>true,p_waivers_acknowledged=>jsonb_build_object('booking_policy_v1',true));
end $$;
revoke all on function public.request_course_booking(uuid,uuid,time,uuid,numeric,boolean) from public,anon;
grant execute on function public.request_course_booking(uuid,uuid,time,uuid,numeric,boolean) to authenticated;

-- The existing reservation trigger locks capacity and assignments at acceptance.
-- Reject changed terms in that same transaction instead of silently changing the parent's selection.
create or replace function public.check_booking_decision()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.status='pending_review' and new.status='approved' then
   if auth.uid() is distinct from old.instructor_id then raise exception 'Instructor approval required.'; end if;
   if new.facility_id is distinct from old.facility_id or
     (new.details->'price',new.details->'minutes',new.details->'timezone',new.details->'start',new.details->'end')
     is distinct from (old.details->'price',old.details->'minutes',old.details->'timezone',old.details->'start',old.details->'end')
   then raise exception 'The course terms changed. Decline this request and ask the parent to book again.'; end if;
 end if;
 return new;
end $$;
revoke all on function public.check_booking_decision() from public,anon,authenticated;
drop trigger if exists check_booking_decision on public.booking_requests;
create trigger check_booking_decision after update of status on public.booking_requests
 for each row execute function public.check_booking_decision();

-- Only authenticated owners receive changes through the existing booking SELECT policies.
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='booking_requests')
 then alter publication supabase_realtime add table public.booking_requests; end if;
end $$;
