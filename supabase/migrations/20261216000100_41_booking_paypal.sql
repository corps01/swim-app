-- Requires docs/sql through 40. The existing capacity triggers (24,33) own all seat claims.
begin;
-- Explicit access for invoker-only server RPCs on projects without default service grants.
grant select on public.classes,public.profiles,public.parent_child_relationships,public.class_slot_assignments,
 public.child_instructor_relationships to service_role;
grant update on public.classes,public.child_instructor_relationships to service_role;
grant delete on public.class_slot_assignments to service_role;
alter table public.instructor_locations
 add column if not exists city text,
 add column if not exists access_notes text;
alter table public.classes drop constraint if exists classes_session_format_check;
alter table public.classes add constraint classes_session_format_check
 check (session_format in ('Private','Group','Semi-Private','ISR'));
alter table public.classes add column if not exists auto_accept boolean not null default true;
alter table public.booking_requests
 add column if not exists approved_at timestamptz,
 alter status set default 'approved', alter payment_status set default 'unpaid',
 drop constraint if exists booking_requests_payment_status_check,
 add constraint booking_requests_payment_status_check check(payment_status in ('unpaid','pending_paypal','paid','failed','refunded')),
 -- Editing a weekly schedule replaces rule IDs. Keep the original reference and receipt.
 drop constraint if exists booking_requests_slot_id_fkey,
 add column if not exists details jsonb not null default '{}';
-- Legacy approvals have no separate timestamp. Use the last recorded decision time.
update public.booking_requests set approved_at=coalesce(updated_at,created_at)
 where status in ('approved','enrolled') and approved_at is null;
create unique index if not exists booking_active_student_time
 on public.booking_requests(course_id,swimmer_id,day_of_week,slot_start_time)
 where swimmer_id is not null and status in ('pending_review','approved','enrolled') and payment_status<>'refunded';
update public.booking_requests b set details=jsonb_build_object('course',c.name,'price',c.price,'timezone',c.timezone,
 'facility',coalesce(f.name,c.location),'address',concat_ws(', ',f.address,f.city),'notes',coalesce(nullif(f.access_notes,''),f.notes),'pool_type',f.pool_type,'city',f.city,'access_notes',f.access_notes,'format',c.session_format,
 'start',r.effective_from,'end',r.effective_until,'minutes',c.slot_interval_minutes)
from public.classes c join public.class_schedule_rules r on r.class_id=c.id
left join public.instructor_locations f on f.id=coalesce(r.facility_id,c.facility_id) and f.instructor_id=c.instructor_id and f.is_public
where b.course_id=c.id and b.slot_id=r.id and b.details='{}';

create table if not exists public.payments(
 id uuid primary key default gen_random_uuid(), receipt_number text unique,
 booking_request_id uuid not null references public.booking_requests(id) on delete restrict,
 course_id uuid not null, slot_id uuid not null, facility_id uuid, instructor_id uuid not null,
 parent_user_id uuid not null, swimmer_id uuid not null,
 paypal_order_id text unique, paypal_capture_id text unique, payer_email text, payer_name text,
 gross_amount numeric(10,2) not null check(gross_amount>0), paypal_fee numeric(10,2), net_amount numeric(10,2),
 refunded_amount numeric(10,2) not null default 0, currency text not null default 'USD' check(currency='USD'),
 status text not null default 'created',
 webhook_verified boolean not null default false, webhook_event_id text,
 raw_capture_payload jsonb, raw_webhook_payload jsonb, paid_at timestamptz, refunded_at timestamptz,
 created_at timestamptz not null default now(), capture_started_at timestamptz, snapshot jsonb not null
);
-- 'pending' is the in-flight state used by the existing order writer and pending captures.
alter table public.payments
 add column if not exists payer_id text,
 add column if not exists webhook_event_type text,
 alter status set default 'created',
 drop constraint if exists payments_status_check,
 add constraint payments_status_check check(status in ('created','pending','completed','failed','refunded'));
update public.payments set webhook_event_type=raw_webhook_payload->>'event_type'
 where webhook_event_type is null and raw_webhook_payload ? 'event_type';
create unique index if not exists payment_active_attempt on public.payments(booking_request_id)
 where status in ('created','pending','completed');
drop index if exists public.payment_open_booking;
-- A sequence avoids collisions between concurrent captures. Preserve existing receipt codes.
create sequence if not exists public.booking_receipt_seq as bigint maxvalue 2176782335 no cycle;
revoke all on sequence public.booking_receipt_seq from public,anon,authenticated;
grant usage on sequence public.booking_receipt_seq to service_role;
create or replace function public.booking_receipt_number(p_paid_at timestamptz)
returns text language plpgsql volatile strict set search_path='' as $$
declare n bigint:=nextval('public.booking_receipt_seq'); suffix text:='';
begin
 for i in 1..6 loop
  suffix:=substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',(n%36)::int+1,1)||suffix;
  n:=n/36;
 end loop;
 return 'RCP-'||to_char(p_paid_at at time zone 'UTC','YYYYMMDD')||'-'||suffix;
end $$;
revoke all on function public.booking_receipt_number(timestamptz) from public,anon,authenticated;
grant execute on function public.booking_receipt_number(timestamptz) to service_role;
create index if not exists payment_parent on public.payments(parent_user_id,created_at);
create index if not exists payment_owner on public.payments(instructor_id,created_at);
create table if not exists public.paypal_events(
 event_id text primary key, payment_id uuid not null references public.payments, refund_id text unique, payload jsonb not null
);
create table if not exists public.notifications(
 id uuid primary key default gen_random_uuid(),user_id uuid not null,role text not null check(role in ('parent','instructor')),
 type text not null,title text not null,body text not null,metadata jsonb not null default '{}',
 is_read boolean not null default false,created_at timestamptz not null default now(),dedupe text unique not null
);
-- Acceptance notices are written BEFORE the booking row, so check the reference at commit.
alter table public.notifications
 add column if not exists booking_request_id uuid references public.booking_requests(id) on delete set null deferrable initially deferred,
 add column if not exists payment_id uuid references public.payments(id) on delete set null;
update public.notifications n set booking_request_id=b.id from public.booking_requests b
 where n.booking_request_id is null and n.metadata->>'booking'=b.id::text;
update public.notifications n set payment_id=p.id from public.payments p
 where n.payment_id is null and n.metadata->>'payment'=p.id::text;
create index if not exists notification_booking on public.notifications(booking_request_id);
create index if not exists notification_payment on public.notifications(payment_id);
create index if not exists notifications_feed on public.notifications(user_id,created_at desc);
alter table public.notifications enable row level security;
alter table public.payments enable row level security;
alter table public.paypal_events enable row level security;
revoke all on public.notifications,public.payments,public.paypal_events from public,anon,authenticated;
grant all on public.notifications,public.payments,public.paypal_events,public.booking_requests to service_role;
grant select,update(is_read) on public.notifications to authenticated;
grant select(id,receipt_number,booking_request_id,course_id,slot_id,facility_id,instructor_id,parent_user_id,swimmer_id,
 paypal_order_id,paypal_capture_id,payer_email,webhook_event_type,gross_amount,paypal_fee,net_amount,currency,status,webhook_verified,paid_at,
 refunded_at,refunded_amount,created_at,snapshot) on public.payments to authenticated;
drop policy if exists receipt_read on public.payments;
create policy receipt_read on public.payments for select to authenticated using ((select auth.uid()) in (parent_user_id,instructor_id));
drop policy if exists own_notifications on public.notifications;
create policy own_notifications on public.notifications to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications')
 then alter publication supabase_realtime add table public.notifications; end if;
end $$;

-- Use the same pool-local eligibility rule for discovery, reservation and manual review.
-- An undated end means an ongoing weekly schedule. Dated exceptions are finite.
create or replace function public.booking_has_session(p_rule public.class_schedule_rules,p_time time,p_zone text)
returns boolean language sql stable set search_path='' as $$
 with bounds as (
  select greatest((p_rule).effective_from,(now() at time zone p_zone)::date) as first_day
 ), first_match as (
  select first_day + (((p_rule).day_of_week::int-extract(isodow from first_day)::int+7)%7) as d from bounds
 )
 select (p_rule).effective_until is null or exists(
  select from first_match m
  cross join lateral generate_series(0,((p_rule).effective_until-m.d)/7) w
  left join public.class_schedule_exceptions x on x.class_id=(p_rule).class_id and x.exception_date=m.d+7*w
  where m.d+7*w<=(p_rule).effective_until and not coalesce(x.is_cancelled,false)
    and ((m.d+7*w+p_time+coalesce(x.override_start_time-(p_rule).start_time,interval '0')) at time zone p_zone)>now()
 )
$$;
revoke all on function public.booking_has_session(public.class_schedule_rules,time,text) from public,anon,authenticated;

create or replace function public.discover_booking_courses() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'name',c.name,'description',l.description,'format',c.session_format,
 'instructorId',p.id,'instructor',p.full_name,'about',page.bio,'headline',page.headline,'level',c.level,
 'minutes',c.slot_interval_minutes,'price',c.price,'timezone',c.timezone,'location',c.location,
 'start_date',min(r.effective_from),'end_date',case when bool_and(r.effective_until is not null) then max(r.effective_until) end,
 'duration_weeks',case when bool_and(r.effective_until is not null) then (max(r.effective_until)-min(r.effective_from))/7+1 end,
 'slots',jsonb_agg(jsonb_build_object('id',r.id,'day',r.day_of_week,'start',t::time,
 'end',(t+make_interval(mins=>c.slot_interval_minutes))::time,'from',r.effective_from,'until',r.effective_until,
 'capacity',r.max_students,'available_spots',seats.n,
 'duration_weeks',(r.effective_until-r.effective_from)/7+1,'facilityId',r.facility_id,'venue',coalesce(f.name,c.location),'address',concat_ws(', ',f.address,f.city),
 'notes',coalesce(nullif(f.access_notes,''),f.notes),'pool_type',f.pool_type,'city',f.city,'access_notes',f.access_notes,'format',c.session_format,'lat',f.lat,'lng',f.lng,'remaining',seats.n) order by r.day_of_week,t))
 from public.classes c join public.profiles p on p.id=c.instructor_id
 join public.instructor_public_pages page on page.instructor_id=p.id and page.published
 join public.public_course_listings l on l.class_id=c.id
 join public.class_schedule_rules r on r.class_id=c.id and r.is_public
 left join public.instructor_locations f on f.id=coalesce(r.facility_id,c.facility_id) and f.instructor_id=p.id and f.is_public
 cross join lateral generate_series(date '2000-01-01'+r.start_time,date '2000-01-01'+r.end_time-make_interval(mins=>c.slot_interval_minutes),make_interval(mins=>c.slot_interval_minutes)) t
 cross join lateral (select least(r.max_students-(select count(*) from public.class_slot_assignments a
 join public.child_instructor_relationships e on e.class_id=a.class_id and e.child_id=a.child_id and e.status in ('active','pending')
 where a.class_id=c.id and a.day_of_week=r.day_of_week and a.slot_start_time=t::time),
 c.max_capacity-(select count(*) from public.child_instructor_relationships where class_id=c.id and status in ('active','pending'))
 -(select count(*) from public.course_waitlist_entries where class_id=c.id and status='offered' and offer_expires_at>now())) n) seats
 where auth.uid() is not null and seats.n>0 and c.is_public and c.status='open' and c.slot_interval_minutes is not null
 and (coalesce(r.facility_id,c.facility_id) is null or f.id is not null)
 and public.booking_has_session(r,t::time,c.timezone)
 and (c.booking_opens_at is null or now()>=c.booking_opens_at) and (c.booking_closes_at is null or now()<c.booking_closes_at)
 and (c.currency='USD' or c.currency is null) and c.price is not null and c.price between 0 and 99999999.99 and c.price=round(c.price,2)
 group by c.id,p.id,page.bio,page.headline,l.description
$$;
revoke all on function public.discover_booking_courses() from public,anon;
grant execute on function public.discover_booking_courses() to authenticated;

create or replace function public.reserve_booking() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.classes; r public.class_schedule_rules; f public.instructor_locations;
begin
 if tg_op='UPDATE' and (old.status<>'pending_review' or new.status<>'approved') then
  if new.status='declined' and new.parent_user_id is not null then
   insert into public.notifications(booking_request_id,user_id,role,type,title,body,metadata,dedupe) values
    (new.id,new.parent_user_id,'parent','closed','Booking closed',new.swimmer_name,jsonb_build_object('booking',new.id),new.id||':closed') on conflict do nothing;
  end if;
  return new;
 end if;
 select * into strict c from public.classes where id=new.course_id and instructor_id=new.instructor_id and is_public and status='open' for update;
 select * into strict r from public.class_schedule_rules where id=new.slot_id and class_id=c.id and day_of_week=new.day_of_week
 and is_public and (effective_until is null or effective_until>=(now() at time zone c.timezone)::date) for update;
 if new.booking_permission_granted is not true then raise exception 'Confirm permission to book'; end if;
 if new.parent_user_id is not null and not exists(select from public.profiles where id=new.parent_user_id and role='parent')
 then raise exception 'A parent account is required'; end if;
 if not exists(select from public.instructor_public_pages page join public.public_course_listings l on l.class_id=c.id
    where page.instructor_id=c.instructor_id and page.published)
    or now()<c.booking_opens_at or now()>=c.booking_closes_at
    or not public.booking_has_session(r,new.slot_start_time,c.timezone)
 then raise exception 'This course is no longer available'; end if;
 if c.slot_interval_minutes is null or new.slot_start_time-r.start_time<interval '0'
 or r.end_time-new.slot_start_time<make_interval(mins=>c.slot_interval_minutes)
 or mod(extract(epoch from new.slot_start_time-r.start_time),c.slot_interval_minutes*60)<>0 then raise exception 'Invalid session time'; end if;
 new.facility_id:=coalesce(r.facility_id,c.facility_id);
 if new.facility_id is not null then
  select * into strict f from public.instructor_locations where id=new.facility_id and instructor_id=c.instructor_id and is_public;
 end if;
 new.details:=jsonb_build_object('course',c.name,
 'instructor',(select full_name from public.profiles where id=c.instructor_id),
 'studio',(select business_name from public.instructor_branding where instructor_id=c.instructor_id),
 'duration_weeks',(r.effective_until-r.effective_from)/7+1,'timezone',c.timezone,'facility',coalesce(f.name,c.location),
 'address',concat_ws(', ',f.address,f.city),'notes',coalesce(nullif(f.access_notes,''),f.notes),'pool_type',f.pool_type,'city',f.city,'access_notes',f.access_notes,'format',c.session_format,'start',r.effective_from,'end',r.effective_until,'minutes',c.slot_interval_minutes,'price',c.price);
 if tg_op='INSERT' and (new.parent_user_id is null or not c.auto_accept) then new.status:='pending_review'; end if;
 if new.swimmer_id is not null then
  if not exists(select from public.parent_child_relationships where parent_id=new.parent_user_id and child_id=new.swimmer_id)
  then raise exception 'A linked student is required'; end if;
  select concat_ws(' ',first_name,last_name) into new.swimmer_name from public.children where id=new.swimmer_id;
  if exists(select from public.child_instructor_relationships where child_id=new.swimmer_id and class_id=c.id and status in ('pending','active'))
  then raise exception 'Already enrolled. Open Payments to continue.'; end if;
 end if;
 new.approved_at:=null;
 if new.status<>'approved' then
  insert into public.notifications(booking_request_id,user_id,role,type,title,body,metadata,dedupe) values
   (new.id,c.instructor_id,'instructor','request','Booking request',new.swimmer_name||' · '||c.name,jsonb_build_object('booking',new.id),new.id||':request') on conflict do nothing;
  return new;
 end if;
 if c.price is null or c.price not between 0 and 99999999.99 or c.price<>round(c.price,2) or coalesce(c.currency,'USD')<>'USD'
 then raise exception 'A valid USD price is required'; end if;
 if new.swimmer_id is null then raise exception 'A linked student is required'; end if;
 new.approved_at:=now();
 delete from public.class_slot_assignments where class_id=c.id and child_id=new.swimmer_id;
 insert into public.child_instructor_relationships(class_id,child_id,instructor_id,status) values(c.id,new.swimmer_id,c.instructor_id,'active')
 on conflict(child_id,class_id) where class_id is not null do update set status='active';
 insert into public.class_slot_assignments(class_id,child_id,day_of_week,slot_start_time) values(c.id,new.swimmer_id,r.day_of_week,new.slot_start_time);
 insert into public.notifications(booking_request_id,user_id,role,type,title,body,metadata,dedupe)
 values(new.id,new.parent_user_id,'parent','accepted','Enrollment accepted',new.swimmer_name||' · '||c.name,jsonb_build_object('booking',new.id),new.id||':accepted'),
 (new.id,c.instructor_id,'instructor','accepted','New enrollment',new.swimmer_name||' · '||c.name,jsonb_build_object('booking',new.id),new.id||':new') on conflict do nothing;
 return new;
end $$;
drop trigger if exists reserve_booking on public.booking_requests;
create trigger reserve_booking before insert or update of status on public.booking_requests for each row execute function public.reserve_booking();

create or replace function public.review_booking_request(p_request_id uuid,p_action text,p_instructor_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.booking_requests;
begin
 update public.booking_requests set status=case p_action when 'approve' then 'approved' else 'declined' end,
 instructor_note=p_instructor_note,updated_at=now() where id=p_request_id and instructor_id=auth.uid()
 and status='pending_review' and p_action in ('approve','decline') returning * into strict b;
 return jsonb_build_object('id',b.id,'status',b.status);
end $$;
create or replace function public.set_booking_auto_accept(p_course uuid,p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.classes set auto_accept=p_enabled where id=p_course and instructor_id=auth.uid();
 if not found then raise exception 'Course unavailable'; end if;
end $$;
revoke all on function public.set_booking_auto_accept(uuid,boolean) from public,anon;
grant execute on function public.set_booking_auto_accept(uuid,boolean) to authenticated;

-- Keep cancelled bookings out of checkout. Never release a seat during an unresolved capture.
create or replace function public.end_booking() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status in ('pending','active') and new.status='inactive' then
  if exists(select from public.payments where course_id=new.class_id and swimmer_id=new.child_id and status in ('created','pending') and capture_started_at is not null)
  then raise exception 'Payment processing. Try later.'; end if;
  update public.booking_requests set status='declined',updated_at=now() where course_id=new.class_id and swimmer_id=new.child_id
    and status in ('approved','enrolled') and payment_status<>'refunded';
 end if;
 return new;
end $$;
drop trigger if exists end_booking on public.child_instructor_relationships;
create trigger end_booking after update of status on public.child_instructor_relationships for each row execute function public.end_booking();

create or replace function public.prepare_paypal(p_user uuid,p_booking uuid,p_order text default null)
returns public.payments language plpgsql set search_path='' as $$
declare b public.booking_requests; c public.classes; pay public.payments;
begin
 select * into strict b from public.booking_requests where id=p_booking and parent_user_id=p_user for update;
 select * into strict c from public.classes where id=b.course_id and instructor_id=b.instructor_id for update;
 if b.status not in ('approved','enrolled') or b.payment_status in ('paid','refunded') or c.status not in ('open','full')
 or not exists(select from public.profiles where id=p_user and role='parent')
 or not exists(select from public.parent_child_relationships where child_id=b.swimmer_id and parent_id=p_user)
 or not exists(select from public.class_slot_assignments a join public.child_instructor_relationships e using(class_id,child_id)
 where a.child_id=b.swimmer_id and a.class_id=b.course_id and a.day_of_week=b.day_of_week and a.slot_start_time=b.slot_start_time and e.status in ('active','pending'))
 then raise exception 'Booking unavailable'; end if;
 if coalesce(c.price,0)<=0 or coalesce(c.currency,'USD')<>'USD' or c.price<>round(c.price,2)
 or c.price is distinct from (b.details->>'price')::numeric then raise exception 'USD price required'; end if;
 select * into pay from public.payments where booking_request_id=b.id and status in ('created','pending') for update;
 if pay.id is not null and pay.capture_started_at is null and (pay.created_at<now()-interval '2 hours' or pay.gross_amount<>c.price) then
  update public.payments set status='failed' where id=pay.id;
  pay.id:=null;
 end if;
 if p_order is not null then
  if pay.id is null or pay.paypal_order_id is distinct from p_order then raise exception 'Order expired'; end if;
  update public.payments set capture_started_at=coalesce(capture_started_at,now()) where id=pay.id returning * into pay;
  update public.booking_requests set payment_status='pending_paypal' where id=b.id;
 elsif pay.id is null then
  insert into public.payments(status,booking_request_id,course_id,slot_id,facility_id,instructor_id,parent_user_id,swimmer_id,gross_amount,snapshot)
  values('pending',b.id,c.id,b.slot_id,b.facility_id,c.instructor_id,p_user,b.swimmer_id,c.price,
    b.details||jsonb_build_object('course',c.name,'swimmer',b.swimmer_name,'parent',b.parent_name,'day',b.day_of_week,'time',b.slot_start_time))
  returning * into pay;
 end if;
 return pay;
end $$;

-- Lock booking first, then attempt. Both trusted entry points use this transaction.
create or replace function public.settle_paypal(p_order text,p_capture jsonb,p_payer jsonb,p_event jsonb default null)
returns public.payments language plpgsql set search_path='' as $$
declare pay public.payments; b public.booking_requests; previous text; target text; event_type text:=p_event->>'event_type';
 breakdown jsonb:=p_capture->'seller_receivable_breakdown'; refund numeric:=0; message text; meta jsonb; stamp timestamptz;
begin
 select * into strict b from public.booking_requests where id=(select booking_request_id from public.payments where paypal_order_id=p_order) for update;
 select * into strict pay from public.payments where paypal_order_id=p_order for update;
 previous:=pay.status;
 if nullif(p_capture->>'id','') is null or (pay.paypal_capture_id is not null and pay.paypal_capture_id<>p_capture->>'id')
 or (p_capture ? 'custom_id' and p_capture->>'custom_id' is distinct from b.id::text)
 or (p_capture#>>'{amount,value}')::numeric is distinct from pay.gross_amount
 or p_capture#>>'{amount,currency_code}' is distinct from 'USD'
 then raise exception 'Invalid capture'; end if;
 if event_type='PAYMENT.CAPTURE.REFUNDED' then
  refund:=(p_event#>>'{resource,amount,value}')::numeric;
  if coalesce(refund,0)<=0 or p_event#>>'{resource,amount,currency_code}' is distinct from 'USD'
  or p_event#>>'{resource,id}' is null then raise exception 'Invalid refund'; end if;
 end if;
 if p_event is not null then
  insert into public.paypal_events(event_id,payment_id,refund_id,payload) values(p_event->>'id',pay.id,
    case when refund>0 then p_event#>>'{resource,id}' end,p_event) on conflict do nothing;
  if not found then return pay; end if;
 end if;
 if pay.refunded_amount+refund>pay.gross_amount then raise exception 'Refund exceeds capture amount'; end if;
 target:=case when pay.refunded_amount+refund>=pay.gross_amount then 'refunded'
  when previous='completed' or refund>0 or p_capture->>'status' in ('COMPLETED','REFUNDED','PARTIALLY_REFUNDED') then 'completed'
  when previous='failed' or p_capture->>'status' in ('DENIED','DECLINED','FAILED') then 'failed' else 'pending' end;
 if previous='failed' and exists(select from public.payments where booking_request_id=b.id and created_at>pay.created_at) then return pay; end if;
 stamp:=coalesce((p_capture->>'create_time')::timestamptz,now());
 update public.payments set status=target,paypal_capture_id=p_capture->>'id',
 receipt_number=case when target in ('completed','refunded') then coalesce(receipt_number,public.booking_receipt_number(stamp)) end,
 paid_at=case when target in ('completed','refunded') then coalesce(paid_at,stamp) end,
 refunded_amount=refunded_amount+refund,refunded_at=case when refund>0 then coalesce((p_event->>'create_time')::timestamptz,now()) else refunded_at end,
 payer_id=coalesce(nullif(p_payer->>'payer_id',''),payer_id),
 webhook_event_type=coalesce(event_type,webhook_event_type),
 payer_email=coalesce(p_payer->>'email_address',payer_email),
 payer_name=coalesce(nullif(concat_ws(' ',p_payer#>>'{name,given_name}',p_payer#>>'{name,surname}'),''),payer_name),
 paypal_fee=coalesce((breakdown#>>'{paypal_fee,value}')::numeric,paypal_fee),
 net_amount=coalesce((breakdown#>>'{net_amount,value}')::numeric,net_amount),
 webhook_verified=webhook_verified or p_event is not null,webhook_event_id=coalesce(p_event->>'id',webhook_event_id),
 raw_capture_payload=case when p_event is null then p_capture else coalesce(raw_capture_payload,p_capture) end,
 raw_webhook_payload=coalesce(p_event,raw_webhook_payload) where id=pay.id returning * into pay;
 if target=previous and refund=0 then return pay; end if;
 update public.booking_requests set payment_status=case target when 'completed' then 'paid' when 'failed' then 'failed'
 when 'refunded' then 'refunded' else 'pending_paypal' end, updated_at=now() where id=b.id;
 if target='refunded' and previous<>'refunded' and b.status in ('approved','enrolled') then
  delete from public.class_slot_assignments where class_id=b.course_id and child_id=b.swimmer_id and day_of_week=b.day_of_week and slot_start_time=b.slot_start_time;
  if found and not exists(select from public.class_slot_assignments where class_id=b.course_id and child_id=b.swimmer_id) then
   update public.child_instructor_relationships set status='inactive' where class_id=b.course_id and child_id=b.swimmer_id;
  end if;
 elsif target='completed' and previous in ('created','pending') then
  update public.child_instructor_relationships set status='active' where class_id=b.course_id and child_id=b.swimmer_id and status='pending';
 end if;
 meta:=jsonb_build_object('booking',b.id,'payment',pay.id,'receipt',pay.receipt_number);
 message:=b.swimmer_name||' in '||(pay.snapshot->>'course');
 if target='failed' then
  insert into public.notifications(booking_request_id,payment_id,user_id,role,type,title,body,metadata,dedupe)
  values(b.id,pay.id,pay.parent_user_id,'parent','failed','Payment failed. Please retry in Payments.',message,meta,pay.id||':failed') on conflict do nothing;
 elsif refund>0 then
  insert into public.notifications(booking_request_id,payment_id,user_id,role,type,title,body,metadata,dedupe)
  select b.id,pay.id,uid,kind,'refund','Refund issued · $'||refund,message,meta,(p_event->>'id')||kind
  from (values(b.id,pay.id,pay.parent_user_id,'parent'),(pay.instructor_id,'instructor')) u(uid,kind) on conflict do nothing;
 elsif target='completed' then
  insert into public.notifications(booking_request_id,payment_id,user_id,role,type,title,body,metadata,dedupe) values
  (b.id,pay.id,pay.parent_user_id,'parent','receipt','Enrollment & Payment Confirmed — Receipt #'||pay.receipt_number,message,meta,pay.id||':receipt'),
  (b.id,pay.id,pay.instructor_id,'instructor','paid','New Paid Enrollment: '||message,pay.receipt_number,meta,pay.id||':paid') on conflict do nothing;
 end if;
 return pay;
end $$;
revoke all on function public.prepare_paypal(uuid,uuid,text),public.settle_paypal(text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.prepare_paypal(uuid,uuid,text),public.settle_paypal(text,jsonb,jsonb,jsonb) to service_role;
commit;
