-- Requires 64. One delivery path for every notice: templates, preferences, quiet hours, reminders, announcements,
-- retries and an instructor's delivery history. Extends 47 and 49. Safe to replay.
-- Never replay 09, 33, 47 or 49 afterwards: they restore the older senders and triggers.
-- The Edge Functions notification-worker and send-form-reminders must be deployed with this migration. Both drain
-- the same queue, and only that queue: the older push queues below are closed here.
begin;

-- ---------------------------------------------------------------- what each kind may do
-- Mirrors supabase/functions/_shared/notificationEvents.ts, which owns wording and links. scripts/verification/messages.mjs compares them.
create table if not exists private.message_kinds(
  kind text primary key, roles text[] not null, channels text[] not null, required boolean not null,
  -- Default family template. Kinds without one use the registry copy.
  title text, body text, title_es text, body_es text
);
alter table private.message_kinds enable row level security;
revoke all on private.message_kinds from public,anon,authenticated;
insert into private.message_kinds(kind,roles,channels,required) values
  ('request','{instructor}','{in_app,push,email}',true),
  ('accepted','{parent,instructor}','{in_app,push,email}',true),
  ('closed','{parent}','{in_app,push,email}',true),
  ('receipt','{parent}','{in_app,push,email}',true),
  ('paid','{instructor}','{in_app,push,email}',true),
  ('failed','{parent}','{in_app,push,email}',true),
  ('refund','{parent,instructor}','{in_app,push,email}',true),
  ('enrollment_pending','{parent,instructor}','{in_app,push}',true),
  ('booking_confirmed','{parent,instructor}','{in_app,push,email}',true),
  ('booking_cancelled','{parent,instructor}','{in_app,push,email}',true),
  ('instructor_opening','{parent}','{in_app,push,email}',false),
  ('waitlist_joined','{parent,instructor}','{in_app,push}',false),
  ('spot_offered','{parent}','{in_app,push,email,sms}',true),
  ('offer_expired','{parent,instructor}','{in_app,push}',true),
  ('offer_accepted','{instructor}','{in_app,push}',true),
  ('offer_declined','{instructor}','{in_app,push}',true),
  ('waitlist_removed','{parent}','{in_app,push}',true),
  ('plan_changed','{parent}','{in_app,push,email}',true),
  ('invoice_issued','{parent}','{in_app,push,email}',true),
  ('balance_due','{parent}','{in_app,push,email,sms}',true),
  ('overdue','{parent,instructor}','{in_app,push,email}',true),
  ('record_updated','{parent}','{in_app}',false),
  ('document_ready','{parent}','{in_app}',false),
  ('seller_changed','{instructor}','{in_app,push,email}',true),
  ('course_changed','{parent}','{in_app,push,email}',true),
  ('course_cancelled','{parent}','{in_app,push,email,sms}',true),
  ('session_reminder','{parent}','{in_app,push,email,sms}',false),
  ('entry_ready','{parent}','{in_app,push,email}',false),
  ('weekly_time_changed','{parent}','{in_app,push,email}',true),
  ('schedule_requested','{instructor}','{in_app,push,email}',true),
  ('schedule_declined','{parent}','{in_app,push,email}',true),
  ('session_booked','{parent}','{in_app,push,email}',true),
  ('session_moved','{parent}','{in_app,push,email,sms}',true),
  ('booking_session_cancelled','{parent,instructor}','{in_app,push,email,sms}',true),
  ('no_show','{parent}','{in_app,push,email}',true),
  ('no_show_corrected','{parent}','{in_app,push,email}',true),
  ('billing_review','{instructor}','{in_app,push,email}',true),
  ('announcement','{parent}','{in_app,push,email,sms}',false),
  ('announcement_test','{instructor}','{in_app,push,email,sms}',true),
  ('digest','{parent,instructor}','{in_app,push}',false),
  ('session_changed','{parent}','{in_app,push,email,sms}',true),
  ('location_changed','{parent}','{in_app,push,email,sms}',true),
  ('session_cancelled','{parent}','{in_app,push,email,sms}',true),
  ('session_restored','{parent}','{in_app,push,email}',true),
  ('student_time_changed','{parent,instructor}','{in_app,push}',true),
  ('student_time_unassigned','{parent,instructor}','{in_app,push,email}',true),
  ('waiver_required','{parent}','{in_app,push,email}',true),
  ('waiver_completed','{parent,instructor}','{in_app}',false),
  ('buds_due','{parent}','{in_app,push,email,sms}',true),
  ('buds_completed','{instructor}','{in_app}',false),
  ('attendance','{parent}','{in_app}',false),
  ('progress','{parent}','{in_app,push}',false),
  ('cheer','{instructor}','{in_app}',false),
  ('account_changed','{parent,instructor}','{in_app,push,email}',true),
  ('security_changed','{parent,instructor}','{in_app,push,email}',true),
  ('message','{parent,instructor}','{in_app,push}',true),
  ('review','{instructor}','{in_app,push}',false)
on conflict(kind) do update set roles=excluded.roles,channels=excluded.channels,required=excluded.required;

update private.message_kinds k set title=t.title,body=t.body,title_es=t.title_es,body_es=t.body_es from (values
  ('session_reminder','{course}: {date} at {time}',
   E'{student} has a Session on {date} at {time}.\nWhere: {location}\nAddress: {address}\nParking: {parking}\nBring: {what_to_bring}\n{entry_note}',
   '{course}: {date}, {time}',E'{student} tiene una sesión el {date} a las {time}.\nLugar: {location}\nDirección: {address}\nEstacionamiento: {parking}\nLlevar: {what_to_bring}\n{entry_note}'),
  ('entry_ready','Entry details are ready',E'{student}: {course} on {date} at {time}.\nOpen the Session in Deep Goal to see them.',
   'Datos de entrada disponibles',E'{student}: {course}, {date} a las {time}.\nAbre la sesión en Deep Goal para verlos.'),
  ('weekly_time_changed','Weekly time confirmed',E'{student}: {course} is now on {date} at {time}{more}.\nWhere: {location}\nParking: {parking}',
   'Horario semanal confirmado',E'{student}: {course} es ahora los {date} a las {time}{more}.\nLugar: {location}\nEstacionamiento: {parking}'),
  ('session_booked','Session booked',E'{student}: {course} on {date} at {time}{more}.\nWhere: {location}\nParking: {parking}\nBring: {what_to_bring}',
   'Sesión reservada',E'{student}: {course}, {date} a las {time}{more}.\nLugar: {location}\nEstacionamiento: {parking}\nLlevar: {what_to_bring}'),
  ('session_moved','Session moved',E'{student}: {course} is now on {date} at {time}.\nWhere: {location}\nParking: {parking}',
   'Cambió la sesión',E'{student}: {course} es ahora el {date} a las {time}.\nLugar: {location}\nEstacionamiento: {parking}'),
  ('session_changed','Session time changed',E'{student}: {course} on {date} has a new time.\nTime: {time}\nWhere: {location}',
   'Cambió el horario de la sesión',E'{student}: {course}, {date}, tiene un nuevo horario.\nHora: {time}\nLugar: {location}'),
  ('session_cancelled','Session cancelled',E'{student}: {course} on {date} is cancelled.','Sesión cancelada',E'{student}: {course}, {date}, fue cancelada.'),
  ('booking_session_cancelled','Booked Session cancelled',E'{student}: {course} on {date} at {time} is cancelled.',
   'Sesión reservada cancelada',E'{student}: {course}, {date} a las {time}, fue cancelada.'),
  ('booking_confirmed','Enrollment confirmed',E'{student} is enrolled in {course}.\nWhere: {location}\nParking: {parking}\nBring: {what_to_bring}',
   'Inscripción confirmada',E'La inscripción de {student} en {course} está confirmada.\nLugar: {location}\nEstacionamiento: {parking}\nLlevar: {what_to_bring}'),
  ('accepted','Booking approved',E'{student} has a place in {course}.\nWhere: {location}\nParking: {parking}\nBring: {what_to_bring}',
   'Reserva aprobada',E'{student} tiene un lugar en {course}.\nLugar: {location}\nEstacionamiento: {parking}\nLlevar: {what_to_bring}'),
  ('schedule_declined','Schedule request declined',E'{student}: your request for {course} was declined. Your current Sessions stay as they are.',
   'Solicitud de horario rechazada',E'{student}: tu solicitud para {course} fue rechazada. Tus sesiones actuales no cambian.')
) t(kind,title,body,title_es,body_es) where t.kind=k.kind;

-- ---------------------------------------------------------------- preferences and consent
alter table public.notification_preferences
  add column if not exists email_consent_at timestamptz,
  add column if not exists sms_consent_at timestamptz,
  add column if not exists quiet_timezone text;
-- A person's choices for single kinds. Null follows the account-wide switch.
create table if not exists public.notification_kind_preferences(
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, in_app boolean, push boolean, email boolean, sms boolean,
  updated_at timestamptz not null default now(), primary key(user_id,kind)
);

-- Consent is stamped by the server when a channel is turned on. Clients cannot choose the time.
create or replace function private.stamp_message_consent() returns trigger language plpgsql security definer set search_path='' as $$
declare was public.notification_preferences;
begin
  if tg_op='UPDATE' then was:=old; end if;
  new.email_consent_at:=case when not new.email_enabled then null when coalesce(was.email_enabled,false) then was.email_consent_at else now() end;
  new.sms_consent_at:=case when not new.sms_enabled or new.sms_phone is null then null
    when coalesce(was.sms_enabled,false) and was.sms_phone=new.sms_phone then was.sms_consent_at else now() end;
  return new;
end $$;
drop trigger if exists stamp_message_consent on public.notification_preferences;
create trigger stamp_message_consent before insert or update on public.notification_preferences for each row execute function private.stamp_message_consent();

create or replace function private.message_channel_on(p_user uuid, p_kind text, p_channel text) returns boolean
language sql stable security definer set search_path='' as $$
  select case p_channel
    when 'in_app' then coalesce(k.required,true) or (coalesce(p.in_app_enabled,true) and coalesce(o.in_app,true))
    when 'push' then coalesce(p.push_notifications_enabled,true) and coalesce(o.push,true)
    when 'email' then coalesce(p.email_enabled and p.email_consent_at is not null,false) and coalesce(o.email,true)
    when 'sms' then coalesce(p.sms_enabled and p.sms_consent_at is not null,false) and coalesce(o.sms,true) else false end
  from (select 1) one left join private.message_kinds k on k.kind=p_kind
  left join public.notification_preferences p on p.user_id=p_user
  left join public.notification_kind_preferences o on o.user_id=p_user and o.kind=p_kind
$$;
-- Only addresses Supabase Auth has confirmed, and for texts only the number the person agreed to.
create or replace function private.message_contact(p_user uuid, p_channel text) returns text
language sql stable security definer set search_path='' as $$
  select case p_channel when 'email' then case when u.email_confirmed_at is not null then nullif(u.email,'') end
    when 'sms' then (select p.sms_phone from public.notification_preferences p where p.user_id=u.id and u.phone_confirmed_at is not null
      and p.sms_phone='+'||regexp_replace(u.phone,'\D','','g')) end
  from auth.users u where u.id=p_user
$$;
-- When quiet hours end, or null outside them. Equal times mean no quiet hours.
create or replace function private.quiet_until(p_start time, p_end time, p_zone text, p_now timestamptz) returns timestamptz
language sql stable set search_path='' as $$
  select case when p_start=p_end then null
    when p_start<p_end and l.t>=p_start and l.t<p_end then (l.d+p_end) at time zone p_zone
    when p_start>p_end and l.t>=p_start then (l.d+1+p_end) at time zone p_zone
    when p_start>p_end and l.t<p_end then (l.d+p_end) at time zone p_zone end
  from (select (p_now at time zone p_zone)::date d,(p_now at time zone p_zone)::time t) l
$$;

-- ---------------------------------------------------------------- deliveries
alter table public.notifications add column if not exists instructor_id uuid references public.profiles(id) on delete set null;
create index if not exists notifications_instructor on public.notifications(instructor_id,created_at desc,id desc) where role='parent';
update public.notifications n set instructor_id=coalesce((select c.instructor_id from public.classes c where c.id::text=n.metadata->>'class_id'),
    (select b.instructor_id from public.booking_requests b where b.id=n.booking_request_id),(select p.instructor_id from public.payments p where p.id=n.payment_id))
  where n.instructor_id is null and (n.metadata ? 'class_id' or n.booking_request_id is not null or n.payment_id is not null);

alter table public.notification_deliveries
  add column if not exists attempts integer not null default 0,
  add column if not exists claim_id uuid,
  add column if not exists reason text,
  add column if not exists provider_message_id text,
  add column if not exists sent_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists check_at timestamptz,
  add column if not exists checks integer not null default 0;
comment on column public.notification_deliveries.available_at is 'Next attempt. Moves forward for quiet hours and for each retry.';
alter table public.notification_deliveries drop constraint if exists notification_deliveries_status_check;
alter table public.notification_deliveries add constraint notification_deliveries_status_check check(status in
  ('queued','sending','sent','delivered','disabled_by_user','skipped_no_token','skipped_no_contact','skipped_unconfigured','skipped_policy','skipped_expired','cancelled','failed'));
create index if not exists notifications_reminders on public.notifications((metadata->>'class_id')) where type='session_reminder';
create index if not exists notification_checks on public.notification_deliveries(check_at) where check_at is not null;
create index if not exists notification_provider on public.notification_deliveries(provider_message_id) where provider_message_id is not null;

-- A family's history follows the sender, so announcements to several courses or chosen families are in it.
select private.patch_function('public.get_family_messages(uuid,timestamp with time zone,uuid)',
  $x$case when n.metadata->>'instructor_id' is not null$x$,$x$case when n.instructor_id is not null then n.instructor_id=auth.uid() when n.metadata->>'instructor_id' is not null$x$);

create or replace function private.delivery_group(p_status text) returns text language sql immutable set search_path='' as $$
  select case when p_status in ('queued','sending') then 'pending' when p_status in ('sent','delivered','failed','cancelled') then p_status else 'skipped' end
$$;

-- ---------------------------------------------------------------- templates
-- One instructor's wording and choice of channel per kind. Null text keeps the default.
create table if not exists public.message_templates(
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, channel text not null check(channel in ('in_app','push','email','sms')),
  enabled boolean not null default true, title text check(char_length(title)<=120), body text check(char_length(body)<=1500),
  updated_at timestamptz not null default now(), primary key(instructor_id,kind,channel)
);
create table if not exists public.message_settings(
  instructor_id uuid primary key references public.profiles(id) on delete cascade,
  reminder_7d boolean not null default true, reminder_24h boolean not null default true, updated_at timestamptz not null default now()
);

create or replace function private.message_placeholders() returns text[] language sql immutable set search_path='' as $$
  select array['student','course','instructor','date','time','location','address','parking','directions','what_to_bring','entry_note','more']
$$;
-- Refuses unknown placeholders, and any saved gate code: messages say that entry details are ready, never what they are.
create or replace function private.check_message_text(p_instructor uuid, p_text text, p_placeholders boolean) returns void
language plpgsql stable security definer set search_path='' as $$
declare word text;
begin
  if p_placeholders then
    select m[1] into word from regexp_matches(p_text,'\{([^{}]*)\}','g') m where not m[1]=any(private.message_placeholders()) limit 1;
    if found then raise exception 'Unknown placeholder {%}. Use one from the list.',word; end if;
    if regexp_replace(p_text,'\{[^{}]*\}','','g') ~ '[{}]' then raise exception 'Close each placeholder with { and }.'; end if;
  end if;
  if exists(select from private.location_access a join public.instructor_locations l on l.id=a.location_id
    where l.instructor_id=p_instructor and char_length(regexp_replace(a.gate_code,'[^[:alnum:]]','','g'))>=4
      -- The code on its own, also with spaces or dashes inside. 10:30 is a time, not code 1030.
      and lower(p_text) ~ ('(^|[^[:alnum:]])'||array_to_string(regexp_split_to_array(regexp_replace(lower(a.gate_code),'[^[:alnum:]]','','g'),''),'[ -]*')||'($|[^[:alnum:]])')) then
    raise exception 'Remove the gate code. Families see it on their Session page.'; end if;
end $$;
-- A note on a moved Session goes out in messages too.
select private.patch_function('public.move_session(uuid,date,time without time zone,date,time without time zone,uuid,text,boolean)',
  $x$  if p_new_date is null or p_new_start is null then$x$,$x$  if p_note is not null then perform private.check_message_text(auth.uid(),p_note,false); end if;
  if p_new_date is null or p_new_start is null then$x$);

-- Facts for one notice, in the course's own time. Location fields are those a booked family may see, without entry details.
create or replace function private.message_values(p_meta jsonb, p_es boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b public.booking_requests; c public.classes; s record; place jsonb; d date; t time; a private.location_access; child uuid; day text; days text[];
begin
  if p_meta ? 'booking' then select * into b from public.booking_requests where id=(p_meta->>'booking')::uuid; end if;
  select * into c from public.classes where id=coalesce((p_meta->>'class_id')::uuid,b.course_id);
  select * into s from private.find_session(c.id,(p_meta#>>'{session,date}')::date,(p_meta#>>'{session,start}')::time);
  d:=coalesce(s.session_date,(p_meta->>'date')::date); t:=coalesce(s.start_time,(p_meta->>'start')::time);
  child:=coalesce((p_meta->>'child_id')::uuid,b.swimmer_id);
  -- Fields kept for booked families stay out of a message to a family without a place. A preview has no student.
  place:=private.location_card(coalesce(s.facility_id,(select facility_id from public.class_schedule_rules where class_id=c.id and day_of_week=(p_meta->>'day')::int limit 1),c.facility_id),
    child is null or exists(select from public.child_instructor_relationships e where e.class_id=c.id and e.child_id=child and e.status in ('active','pending')));
  if p_meta ? 'day' then
    days:=case when p_es then array['lunes','martes','miércoles','jueves','viernes','sábados','domingos'] else array['Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays','Sundays'] end;
    day:=days[(p_meta->>'day')::int]; end if;
  if s.starts_at>now() then select * into a from private.location_access where location_id=s.facility_id and coalesce(gate_code,entry_instructions) is not null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'student',(select first_name from public.children where id=coalesce((p_meta->>'child_id')::uuid,b.swimmer_id)),
    'course',c.name,'instructor',(select coalesce(nullif(btrim(g.business_name),''),p.full_name) from public.profiles p left join public.instructor_branding g on g.instructor_id=p.id where p.id=c.instructor_id),
    'date',coalesce(day,to_char(d,case when p_es then 'FMDD/FMMM/YYYY' else 'FMDy, FMMon FMDD' end)),'time',to_char(coalesce(d,current_date)+t,'FMHH12:MI AM'),
    'location',coalesce(place->>'name',c.location),'address',place->>'address','parking',place->>'parking','directions',place->>'directions','what_to_bring',place->>'what_to_bring',
    'entry_note',case when a.location_id is null then null
      when now()>=s.starts_at-make_interval(hours=>a.release_hours) then case when p_es then 'Los datos de entrada están en la página de la sesión.' else 'Entry details are ready on the Session page.' end
      when p_es then format('Los datos de entrada aparecen en la página de la sesión %s horas antes.',a.release_hours)
      else format('Entry details appear on the Session page %s hours before.',a.release_hours) end,
    'more',case when day is not null then case when p_meta#>>'{from,day}' is not null then format(case when p_es then ' (antes %s a las %s)' else ' (was %s at %s)' end,
        concat_ws(' ',nullif(p_meta#>>'{from,course}',c.name),days[(p_meta#>>'{from,day}')::int]),to_char(current_date+(p_meta#>>'{from,start}')::time,'FMHH12:MI AM')) end
      when (p_meta->>'count')::int>1 then case when p_es then format(' y %s fechas más',(p_meta->>'count')::int-1)
      else format(' and %s more %s',(p_meta->>'count')::int-1,case when (p_meta->>'count')::int=2 then 'date' else 'dates' end) end end));
end $$;
-- A line whose placeholders are all empty is left out, so "Parking: " never appears alone.
create or replace function private.render_message(p_text text, p_values jsonb) returns text
language plpgsql immutable set search_path='' as $$
declare line text; word text; words text[]; kept text[]:='{}';
begin
  foreach line in array string_to_array(replace(p_text,E'\r',''),E'\n') loop
    select array_agg(m[1]) into words from regexp_matches(line,'\{([a-z_]+)\}','g') m;
    if words is not null and not exists(select from unnest(words) w where nullif(btrim(p_values->>w),'') is not null) then continue; end if;
    foreach word in array coalesce(words,'{}') loop line:=replace(line,'{'||word||'}',coalesce(p_values->>word,'')); end loop;
    kept:=kept||line;
  end loop;
  return btrim(array_to_string(kept,E'\n'),E' \n\t');
end $$;
-- The text for one notice and channel: the instructor's wording, then the default. Null when the kind has no template.
create or replace function private.message_text(n public.notifications, p_channel text, p_custom_only boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare k private.message_kinds; t public.message_templates; es boolean; facts jsonb;
begin
  select * into k from private.message_kinds where kind=n.type and title is not null;
  if not found or (n.role<>'parent' and n.type<>'booking_session_cancelled') then return null; end if;
  if n.role='parent' then select * into t from public.message_templates where instructor_id=n.instructor_id and kind=n.type and channel=p_channel; end if;
  if p_custom_only and coalesce(t.title,t.body) is null then return null; end if;
  es:=coalesce((select preferred_locale='es' from public.profiles where id=n.user_id),false);
  facts:=private.message_values(n.metadata,es);
  return jsonb_build_object('title',regexp_replace(private.render_message(coalesce(t.title,case when es then k.title_es end,k.title),facts),'\s+',' ','g'),
    'body',private.render_message(coalesce(t.body,case when es then k.body_es end,k.body),facts));
end $$;

-- ---------------------------------------------------------------- writing a notice
-- Runs for every notice, whoever writes it: sender, Session link, text and inbox visibility.
create or replace function private.notification_visibility() returns trigger
language plpgsql security definer set search_path='' as $$
declare link jsonb; copy jsonb; course uuid; child uuid;
begin
  new.in_app_visible:=true;
  begin
    course:=(new.metadata->>'class_id')::uuid; child:=(new.metadata->>'child_id')::uuid;
    new.instructor_id:=coalesce(new.instructor_id,(select instructor_id from public.classes where id=course),
      (select instructor_id from public.booking_requests where id=new.booking_request_id),(select instructor_id from public.payments where id=new.payment_id));
    -- Name the Session by where the weekly schedule first put it, so the link survives another move.
    if child is not null and course is not null and not new.metadata ? 'session' and new.type in ('session_booked','session_moved','session_changed','session_restored','no_show','no_show_corrected') then
      if new.metadata ? 'request' then
        select jsonb_build_object('date',base_date,'start',to_char(base_start,'HH24:MI')) into link from public.session_request_items
          where request_id=(new.metadata->>'request')::uuid and child_id=child and base_date is not null order by base_date limit 1;
      elsif new.metadata#>'{from,base_date}' is not null then link:=jsonb_build_object('date',new.metadata#>>'{from,base_date}','start',new.metadata#>>'{from,base_start}');
      else select jsonb_build_object('date',base_date,'start',to_char(base_start,'HH24:MI')) into link
        from private.student_sessions(course,(new.metadata->>'date')::date,(new.metadata->>'date')::date,child) order by starts_at limit 1; end if;
      if link is not null then new.metadata:=new.metadata||jsonb_build_object('session',link); end if;
    end if;
    copy:=private.message_text(new,'in_app',new.metadata->>'delivery' is distinct from 'in_app');
    if copy is not null then
      -- Without this marker the inbox shows the stored text instead of the registry copy.
      new.title:=copy->>'title'; new.body:=copy->>'body'; new.metadata:=new.metadata-'delivery';
    end if;
  exception when others then raise warning 'Notice text unavailable for % (%)',new.type,sqlstate; end;
  new.in_app_visible:=private.message_channel_on(new.user_id,new.type,'in_app');
  return new;
exception when others then
  new.in_app_visible:=true;
  raise warning 'Notification visibility unavailable (%)',sqlstate;
  return new;
end $$;

create or replace function private.queue_notification() returns trigger
language plpgsql security definer set search_path='' as $$
declare ch text; eligible text[];
begin
  select channels into eligible from private.message_kinds where kind=new.type;
  foreach ch in array coalesce(eligible,'{in_app}') loop
    -- Channels the instructor turned off for this kind, or left out of an announcement.
    if ch<>'in_app' and ((new.metadata ? 'channels' and not new.metadata->'channels' ? ch)
      or (new.role='parent' and exists(select from public.message_templates t where t.instructor_id=new.instructor_id and t.kind=new.type and t.channel=ch and not t.enabled))) then continue; end if;
    insert into public.notification_deliveries(notification_id,channel,status,reason,sent_at)
    select new.id,ch,s.status,case when s.status='disabled_by_user' then 'Off in their settings' end,case when s.status='sent' then now() end
    from (select case when ch='in_app' then case when new.in_app_visible then 'sent' else 'disabled_by_user' end
      when private.message_channel_on(new.user_id,new.type,ch) then 'queued' else 'disabled_by_user' end) s(status)
    on conflict do nothing;
  end loop;
  return new;
exception when others then
  raise warning 'Notification queue unavailable (%)',sqlstate;
  return new;
end $$;
drop trigger if exists queue_notification on public.notifications;
create trigger queue_notification after insert on public.notifications for each row execute function private.queue_notification();

-- The marker now only means "show the registry copy". External channels follow the kind and the person's preferences.
create or replace function private.inbox_notice(recipient uuid, recipient_role text, kind text, occurrence text, course uuid, child uuid, extra jsonb default '{}')
returns void language plpgsql security definer set search_path='' as $$
begin
  if recipient is null then return; end if;
  insert into public.notifications(user_id,role,type,title,body,metadata,dedupe)
  values(recipient,recipient_role,kind,'New update',coalesce((select name from public.classes where id=course),''),
    jsonb_strip_nulls(jsonb_build_object('delivery','in_app','class_id',course,'child_id',child)||extra),concat_ws(':','inbox',kind,recipient,occurrence))
  on conflict(dedupe) do nothing;
  if kind in ('session_moved','session_changed','session_cancelled','session_restored','booking_session_cancelled','student_time_changed','student_time_unassigned')
    or (kind in ('booking_cancelled','course_changed','course_cancelled') and current_setting('app.reminders_checked',true) is distinct from course||':'||kind) then
    -- Course-wide notices go to many families in one transaction. One check covers them all.
    if child is null then perform set_config('app.reminders_checked',course||':'||kind,true); end if;
    perform private.drop_obsolete_reminders(course,child); end if;
end $$;
select private.patch_function('private.publish_inbox_event()',$x$'buds_due',occurrence,new.class_id,new.child_id);$x$,
  $x$'buds_due',occurrence,new.class_id,new.child_id,jsonb_build_object('date',new.session_date));$x$);

-- A student who only holds single Sessions is told about each Session, not also about an enrollment starting or ending.
select private.patch_function('private.publish_inbox_event()',$x$if pg_trigger_depth()>1 or new.class_id is null$x$,$x$if pg_trigger_depth()>1 or new.dated_only or new.class_id is null$x$);
select private.patch_function('public.course_waitlist_after_enrollment_change()',$x$WHERE p.child_id=NEW.child_id AND auth.uid()$x$,$x$WHERE p.child_id=NEW.child_id AND NOT NEW.dated_only AND auth.uid()$x$);

-- ---------------------------------------------------------------- reminders
-- Why a waiting notice no longer describes the schedule, or null while it does.
create or replace function private.notice_obsolete(n public.notifications) returns text
language plpgsql stable security definer set search_path='' as $$
declare s record; course uuid:=(n.metadata->>'class_id')::uuid; child uuid:=(n.metadata->>'child_id')::uuid; day date:=(n.metadata#>>'{session,date}')::date; at_ time:=(n.metadata#>>'{session,start}')::time;
begin
  if n.type in ('session_reminder','entry_ready','session_moved','session_booked') and day is not null and coalesce((n.metadata->>'count')::int,1)=1 then
    select b.* into s from private.find_session(course,day,at_) f cross join lateral private.student_sessions(course,f.session_date,f.session_date,child) b where b.base_date=day and b.base_start=at_;
    if s.base_date is null then return 'The student is no longer booked in this Session'; end if;
    if s.cancelled then return 'The Session was cancelled'; end if;
    if (to_char(s.session_date,'YYYY-MM-DD'),to_char(s.start_time,'HH24:MI')) is distinct from (n.metadata->>'date',n.metadata->>'start')
      or s.starts_at<>coalesce((n.metadata->>'starts_at')::timestamptz,s.starts_at) then return 'The Session moved'; end if;
    if n.type in ('session_reminder','entry_ready') and s.starts_at<=now() then return 'The Session already started'; end if;
    if n.type='entry_ready' and not exists(select from private.location_access where location_id=s.facility_id and coalesce(gate_code,entry_instructions) is not null) then return 'There are no entry details'; end if;
  -- Held overnight, only the latest change to a date is still news.
  elsif n.type in ('session_changed','session_cancelled','session_restored') and n.metadata ? 'schedule_id' then
    if exists(select from public.schedule_change_notifications x join public.schedule_change_notifications y on (y.parent_id,y.child_id,y.class_id,y.session_date)=(x.parent_id,x.child_id,x.class_id,x.session_date)
      and y.created_at>x.created_at where x.id=(n.metadata->>'schedule_id')::uuid) then return 'A newer change replaced this'; end if;
  elsif n.type='booking_session_cancelled' and n.role='parent' then
    if exists(select from private.student_sessions(course,(n.metadata->>'date')::date,(n.metadata->>'date')::date,child) b where not b.cancelled and to_char(b.start_time,'HH24:MI')=n.metadata->>'start') then return 'The student is booked again'; end if;
  elsif n.type='weekly_time_changed' then
    if not exists(select from public.class_slot_assignments a where a.class_id=course and a.child_id=child and a.day_of_week=(n.metadata->>'day')::int and a.slot_start_time=(n.metadata->>'start')::time) then return 'The weekly time changed again'; end if;
  elsif n.type='instructor_opening' and n.metadata ? 'rule_id' then
    if not exists(select from public.class_schedule_rules r where r.id=(n.metadata->>'rule_id')::uuid and public.booking_places(r.class_id,r.day_of_week,(n.metadata->>'start')::time)>0) then return 'The place was taken'; end if;
  elsif n.type='buds_due' and n.metadata ? 'date' then
    if not exists(select from private.checkins_due(course,now(),interval '1 day') d where d.child_id=child and d.session_date=(n.metadata->>'date')::date) then return 'No check-in is due'; end if;
  elsif n.type='spot_offered' then
    if not exists(select from public.course_waitlist_entries where class_id=course and parent_id=n.user_id and status='offered' and offer_expires_at>now()) then return 'The offer ended'; end if;
  end if;
  return null;
end $$;

create or replace function private.checkins_due(p_course uuid, p_now timestamptz, p_ahead interval) returns table(child_id uuid, session_date date)
language sql stable security definer set search_path='' as $$
  select distinct s.child_id,s.session_date from public.classes c
  cross join lateral private.student_sessions(c.id,(p_now at time zone c.timezone)::date,((p_now+p_ahead) at time zone c.timezone)::date) s
  join public.child_instructor_relationships e on e.class_id=c.id and e.child_id=s.child_id and e.status='active'
  where c.id=p_course and not s.cancelled and s.starts_at>p_now and s.starts_at<=p_now+p_ahead and exists(
    select from public.class_forms f join public.form_templates t on t.id=f.template_id and t.is_active where f.class_id=c.id
      and exists(select from public.form_template_questions q join public.question_bank b on b.id=q.question_id where q.template_id=t.id and b.category='isr_buds')
      and not exists(select from public.form_submissions x where x.class_id=c.id and x.child_id=s.child_id and x.template_id=t.id
        and coalesce(x.session_date,(x.signed_at at time zone c.timezone)::date)=s.session_date))
$$;

-- A reminder that is still waiting when its Session changes is cancelled and taken out of the inbox.
create or replace function private.drop_obsolete_reminders(p_course uuid default null, p_child uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare n public.notifications; why text;
begin
  for n in select * from public.notifications x where x.type in ('session_reminder','entry_ready') and x.in_app_visible and x.created_at>now()-interval '9 days'
    and (p_course is null or x.metadata->>'class_id'=p_course::text) and (p_child is null or x.metadata->>'child_id'=p_child::text)
    -- The scheduled run only needs the ones still waiting to go out.
    and exists(select from public.notification_deliveries d where d.notification_id=x.id and (d.status='queued' or (p_course is not null and d.channel='in_app' and d.status='sent')))
    and (x.metadata->>'starts_at')::timestamptz>now() loop
    why:=private.notice_obsolete(n); if why is null then continue; end if;
    update public.notification_deliveries set status='cancelled',reason=why,updated_at=now() where notification_id=n.id and (status='queued' or (channel='in_app' and status='sent'));
    -- If nothing left the app, a Session that returns to this time may be reminded about again.
    update public.notifications set in_app_visible=false,dedupe=case when exists(select from public.notification_deliveries
      where notification_id=n.id and channel<>'in_app' and status in ('sending','sent','delivered')) then dedupe else dedupe||':replaced:'||id end where id=n.id;
  end loop;
end $$;

-- Writes each reminder once, when it comes due: 7 days (same local time) and 24 hours before, and open check-ins 2 hours before.
-- The window after the due moment covers a late scheduler run. Someone who booked after it has just had a confirmation.
create or replace function private.queue_reminders(p_now timestamptz) returns integer
language plpgsql security definer set search_path='' as $$
declare c public.classes; made integer:=0; n integer;
begin
  perform private.drop_obsolete_reminders();
  for c in select k.* from public.classes k where k.status in ('open','full') and exists(select from public.child_instructor_relationships e where e.class_id=k.id and e.status in ('active','pending')) order by k.id loop
    begin
      insert into public.notifications(user_id,role,type,title,body,metadata,dedupe)
      select link.parent_id,'parent','session_reminder','Upcoming Session',c.name,
        jsonb_build_object('delivery','in_app','class_id',c.id,'child_id',s.child_id,'session',jsonb_build_object('date',s.base_date,'start',to_char(s.base_start,'HH24:MI')),
          'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'starts_at',s.starts_at,'hours',o.hours,
          'entry_open',exists(select from private.location_access a where a.location_id=s.facility_id and coalesce(a.gate_code,a.entry_instructions) is not null and s.starts_at-make_interval(hours=>a.release_hours)<=p_now)),
        once.key
      from (values(168,interval '7 days',interval '12 hours'),(24,interval '24 hours',interval '6 hours')) o(hours,ahead,late)
      cross join lateral private.student_sessions(c.id,((p_now+o.ahead-o.late) at time zone c.timezone)::date-1,((p_now+o.ahead) at time zone c.timezone)::date+1) s
      cross join lateral (select case o.hours when 168 then (s.session_date-7+s.start_time) at time zone c.timezone else s.starts_at-o.ahead end as at) due
      join public.parent_child_relationships link on link.child_id=s.child_id
      cross join lateral (select concat_ws(':','session_reminder',link.parent_id,s.child_id,c.id,s.base_date,s.base_start,extract(epoch from s.starts_at)::bigint,o.hours) as key) once
      where not s.cancelled and due.at<=p_now and due.at>p_now-o.late and not exists(select from public.notifications n where n.dedupe=once.key)
        and coalesce((select case o.hours when 168 then m.reminder_7d else m.reminder_24h end from public.message_settings m where m.instructor_id=c.instructor_id),true)
        and not exists(select from public.session_places p where p.class_id=c.id and p.child_id=s.child_id and p.base_date=s.base_date and p.base_start=s.base_start and p.kind='added' and p.ended_at is null and p.created_at>due.at)
        and (s.added or not exists(select from public.child_instructor_relationships e where e.class_id=c.id and e.child_id=s.child_id and e.created_at>due.at))
      on conflict(dedupe) do nothing;
      get diagnostics n=row_count; made:=made+n;
      -- When entry details open, unless a reminder due after that moment already says so. Never what they are.
      insert into public.notifications(user_id,role,type,title,body,metadata,dedupe)
      select link.parent_id,'parent','entry_ready','Entry details are ready',c.name,
        jsonb_build_object('delivery','in_app','class_id',c.id,'child_id',s.child_id,'session',jsonb_build_object('date',s.base_date,'start',to_char(s.base_start,'HH24:MI')),
          'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'starts_at',s.starts_at),once.key
      from (select max(a.release_hours) as hours from private.location_access a join public.instructor_locations l on l.id=a.location_id where l.instructor_id=c.instructor_id and coalesce(a.gate_code,a.entry_instructions) is not null) far
      cross join lateral private.student_sessions(c.id,(p_now at time zone c.timezone)::date,((p_now+make_interval(hours=>far.hours)) at time zone c.timezone)::date) s
      join private.location_access a on a.location_id=s.facility_id and coalesce(a.gate_code,a.entry_instructions) is not null
      join public.child_instructor_relationships e on e.class_id=c.id and e.child_id=s.child_id and e.status='active'
      join public.parent_child_relationships link on link.child_id=s.child_id
      cross join lateral (select concat_ws(':','entry_ready',link.parent_id,s.child_id,c.id,s.base_date,s.base_start,extract(epoch from s.starts_at)::bigint) as key) once
      where not s.cancelled and s.starts_at>p_now and s.starts_at-make_interval(hours=>a.release_hours)<=p_now
        and not exists(select from public.notifications r where r.type='session_reminder' and r.in_app_visible and r.user_id=link.parent_id and r.metadata->>'class_id'=c.id::text and r.metadata->>'child_id'=s.child_id::text
          and r.metadata#>>'{session,date}'=s.base_date::text and (r.metadata->>'starts_at')::timestamptz=s.starts_at and (r.metadata->>'entry_open')::boolean)
      on conflict(dedupe) do nothing;
      get diagnostics n=row_count; made:=made+n;
      -- The log row drives the instructor calendar and, through its trigger, the family's check-in notice.
      insert into public.form_reminders_log(user_id,child_id,class_id,session_date,status)
      select distinct link.parent_id,d.child_id,c.id,d.session_date,'sent' from private.checkins_due(c.id,p_now,interval '2 hours') d
        join public.parent_child_relationships link on link.child_id=d.child_id on conflict do nothing;
      get diagnostics n=row_count; made:=made+n;
    exception when others then raise warning 'Reminders unavailable for course % (%)',c.id,sqlerrm; end;
  end loop;
  return made;
end $$;
create or replace function public.queue_reminders() returns integer language sql security definer set search_path='' as $$ select private.queue_reminders(now()) $$;
select cron.schedule('deepgoal-reminders','*/5 * * * *','select public.queue_reminders()');

-- The older push queues are closed. Their inbox notices, written by the same insert, now carry every channel,
-- so a send-form-reminders version that still reads them finds nothing to send twice.
create or replace function private.close_schedule_push() returns trigger language plpgsql set search_path='' as $$
begin new.push_processed_at:=coalesce(new.push_processed_at,now()); return new; end $$;
drop trigger if exists close_schedule_push on public.schedule_change_notifications;
create trigger close_schedule_push before insert on public.schedule_change_notifications for each row execute function private.close_schedule_push();
update public.schedule_change_notifications set push_processed_at=now() where push_processed_at is null;
create or replace function private.close_booking_push() returns trigger language plpgsql set search_path='' as $$
begin new.processed_at:=coalesce(new.processed_at,now()); return new; end $$;
drop trigger if exists close_booking_push on public.course_booking_outbox;
create trigger close_booking_push before insert on public.course_booking_outbox for each row execute function private.close_booking_push();
update public.course_booking_outbox set processed_at=now() where processed_at is null;

-- ---------------------------------------------------------------- worker: claim, prepare, finish
drop function if exists public.claim_notification_deliveries();
create or replace function public.claim_notification_deliveries()
returns table(id uuid, claim_id uuid, channel text, type text, role text, metadata jsonb, locale text)
language plpgsql security definer set search_path='' as $$
begin
  -- Notices that waited too long are never sent in a burst when a worker starts or recovers.
  update public.notification_deliveries d set status='skipped_expired',reason='Waited more than 48 hours',updated_at=now()
    from public.notifications n where n.id=d.notification_id and d.status='queued' 
      and d.id in (select q.id from public.notification_deliveries q join public.notifications m on m.id=q.notification_id
        where q.status='queued' and m.created_at<now()-interval '48 hours' for update of q skip locked);
  -- A worker stopped mid-send. Email and push carry an idempotency key, so they can go again. A text cannot.
  update public.notification_deliveries d set status=case when d.channel='sms' or d.attempts>=5 then 'failed' else 'queued' end,
      reason='The sender stopped before confirming',claim_id=null,updated_at=now()
    where d.id in (select q.id from public.notification_deliveries q where q.status='sending' and q.updated_at<now()-interval '10 minutes' for update skip locked);
  return query with due as (
    select q.id from public.notification_deliveries q where q.status='queued' and q.available_at<=now() order by q.available_at,q.id limit 25 for update skip locked
  ), taken as (
    update public.notification_deliveries d set status='sending',attempts=d.attempts+1,claim_id=gen_random_uuid(),updated_at=now() from due where d.id=due.id returning d.*
  ) select t.id,t.claim_id,t.channel,n.type,n.role,n.metadata,coalesce((select preferred_locale from public.profiles where profiles.id=n.user_id),'en')
    from taken t join public.notifications n on n.id=t.notification_id;
end $$;

-- The last check before sending. Returns the message, or records why it stops or waits.
create or replace function public.prepare_notification_delivery(p_id uuid, p_claim uuid, p_title text, p_body text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d public.notification_deliveries; n public.notifications; p public.notification_preferences; copy jsonb; begins timestamptz; target jsonb; why text; next_status text; until_ timestamptz; zone text; prefix text;
begin
  select * into d from public.notification_deliveries where id=p_id and claim_id=p_claim and status='sending' for update;
  if not found then return jsonb_build_object('action','stop','status','lost'); end if;
  select * into strict n from public.notifications where id=d.notification_id;
  select * into p from public.notification_preferences where user_id=n.user_id;
  if not exists(select from private.message_kinds where kind=n.type and d.channel=any(channels) and n.role=any(roles)) then next_status:='skipped_policy'; why:='Not sent on this channel';
  elsif not private.message_channel_on(n.user_id,n.type,d.channel) then next_status:='disabled_by_user'; why:='Off in their settings';
  elsif private.notice_obsolete(n) is not null then next_status:='cancelled'; why:=private.notice_obsolete(n);
  elsif d.channel='push' then
    select jsonb_agg(jsonb_build_object('platform',v.platform,'provider',v.provider,'token',v.token)) into target from public.notification_devices v where v.user_id=n.user_id;
    if target is null then next_status:='skipped_no_token'; why:='No phone with the app signed in'; end if;
  else
    target:=to_jsonb(private.message_contact(n.user_id,d.channel));
    if target is null then next_status:='skipped_no_contact'; why:=case d.channel when 'email' then 'No confirmed email address' else 'No confirmed phone number' end; end if;
  end if;
  if next_status is null then
    zone:=coalesce(p.quiet_timezone,p.sms_timezone,(select timezone from public.classes where id=(n.metadata->>'class_id')::uuid),
      (select c.timezone from public.parent_child_relationships l join public.child_instructor_relationships e on e.child_id=l.child_id and e.status='active'
        join public.classes c on c.id=e.class_id where l.parent_id=n.user_id order by e.created_at limit 1),
      (select c.timezone from public.classes c where c.instructor_id=n.user_id order by c.created_at desc limit 1));
    if zone is not null then until_:=private.quiet_until(coalesce(p.quiet_start,'21:00'),coalesce(p.quiet_end,'08:00'),zone,now());
    elsif d.channel='sms' then next_status:='skipped_policy'; why:='No time zone for quiet hours'; end if;
    if until_ is not null and n.type in ('session_reminder','buds_due') and exists(select 1 where until_>=coalesce((n.metadata->>'starts_at')::timestamptz,
      (select min(s.starts_at) from private.student_sessions((n.metadata->>'class_id')::uuid,(n.metadata->>'date')::date,(n.metadata->>'date')::date,(n.metadata->>'child_id')::uuid) s))) then
      next_status:='skipped_policy'; why:='The Session starts during their quiet hours'; until_:=null;
    -- Waiting would let a family travel to a Session that was cancelled or moved, so push and email go now. Texts still wait.
    elsif until_ is not null and n.role='parent' and n.type in ('session_cancelled','booking_session_cancelled','session_changed','session_moved','course_cancelled') then
      begins:=least((n.metadata#>>'{from,starts_at}')::timestamptz,(select ((n.metadata->>'date')::date+(n.metadata->>'start')::time) at time zone c.timezone from public.classes c where c.id=(n.metadata->>'class_id')::uuid),
        (select min(s.starts_at) from private.student_sessions((n.metadata->>'class_id')::uuid,(n.metadata->>'date')::date,(n.metadata->>'date')::date,(n.metadata->>'child_id')::uuid) s),
        -- Cancelling a course ends its enrollments, so the weekly times and single bookings say who was coming.
        (select min(s.starts_at) from public.classes c cross join lateral private.course_sessions(c.id,(now() at time zone c.timezone)::date,(until_ at time zone c.timezone)::date) s join public.parent_child_relationships l on l.parent_id=n.user_id
          and (c.slot_interval_minutes is null or exists(select from public.class_slot_assignments a where a.class_id=c.id and a.child_id=l.child_id and a.day_of_week=extract(isodow from s.base_date) and a.slot_start_time=s.base_start)
            or exists(select from public.session_places sp where sp.class_id=c.id and sp.child_id=l.child_id and sp.base_date=s.base_date and sp.base_start=s.base_start and sp.kind='added'))
          where n.type='course_cancelled' and c.id=(n.metadata->>'class_id')::uuid and s.starts_at>now()));
      if until_>=begins then
        until_:=null;
        if d.channel='sms' then next_status:='skipped_policy'; why:='The Session starts during their quiet hours'; end if;
      end if;
    end if;
  end if;
  if until_ is not null then
    update public.notification_deliveries set status='queued',available_at=until_,attempts=attempts-1,claim_id=null,reason='Waiting for their quiet hours to end',updated_at=now() where id=d.id;
    return jsonb_build_object('action','stop','status','deferred');
  elsif next_status is not null then
    update public.notification_deliveries set status=next_status,reason=why,claim_id=null,updated_at=now() where id=d.id;
    return jsonb_build_object('action','stop','status',next_status);
  end if;
  if n.type like 'announcement%' then copy:=jsonb_build_object('title',n.title,'body',n.body);
  else copy:=private.message_text(n,d.channel); end if;
  if copy is null then
    prefix:=private.message_values(n.metadata)->>'course';
    copy:=jsonb_build_object('title',p_title,'body',concat_ws(' · ',prefix,n.metadata->>'opening',p_body)); end if;
  return copy||jsonb_build_object('action','send','to',target);
end $$;

-- Records what the provider answered. Retries wait 1, 5, 25 and 120 minutes, then stop.
create or replace function public.finish_notification_delivery(p_id uuid, p_claim uuid, p_result text, p_provider_id text default null, p_reason text default null, p_opted_out boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare d public.notification_deliveries; final text;
begin
  if p_result not in ('sent','retry','failed','skipped_unconfigured') then raise exception 'Invalid delivery result'; end if;
  select * into d from public.notification_deliveries where id=p_id and claim_id=p_claim and status='sending' for update;
  if not found then return 'lost'; end if;
  final:=case when p_result<>'retry' then p_result when d.attempts>=5 then 'failed' else 'queued' end;
  update public.notification_deliveries set status=final,claim_id=null,updated_at=now(),reason=left(p_reason,200),provider_message_id=coalesce(p_provider_id,provider_message_id),
    sent_at=case when final='sent' then now() end,check_at=case when final='sent' and p_provider_id is not null then now()+interval '2 minutes' end,
    available_at=case when final='queued' then now()+make_interval(mins=>(array[1,5,25,120])[d.attempts]) else available_at end where id=d.id;
  -- The carrier says this person replied STOP.
  if p_opted_out and d.channel='sms' then update public.notification_preferences set sms_enabled=false
    where user_id=(select user_id from public.notifications where id=d.notification_id); end if;
  return final;
end $$;

-- "Delivered" is written only from a provider's own report.
create or replace function public.claim_delivery_checks() returns table(id uuid, channel text, provider_message_id text)
language sql security definer set search_path='' as $$
  update public.notification_deliveries d set checks=d.checks+1,
    check_at=case when d.checks<5 then now()+(interval '5 minutes'*power(3,d.checks)) end
  where d.id in (select q.id from public.notification_deliveries q where q.check_at<=now() and q.status='sent' order by q.check_at limit 25 for update skip locked)
  returning d.id,d.channel,d.provider_message_id
$$;
create or replace function public.record_delivery_report(p_id uuid, p_provider_id text, p_result text, p_reason text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_result not in ('delivered','failed') then raise exception 'Invalid delivery report'; end if;
  update public.notification_deliveries set status=p_result,reason=left(p_reason,200),check_at=null,delivered_at=case when p_result='delivered' then now() end,updated_at=now()
    where id=p_id and provider_message_id=p_provider_id and status='sent';
end $$;

-- ---------------------------------------------------------------- this device
-- The person signed in on a phone owns its token, so an earlier account stops receiving there.
create or replace function public.register_notification_device(p_platform text, p_provider text, p_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.notification_devices(user_id,platform,provider,token) values(auth.uid(),p_platform,p_provider,p_token)
  on conflict(provider,token) do update set user_id=excluded.user_id,updated_at=now(),platform=excluded.platform;
  update public.profiles set onesignal_player_id=null where onesignal_player_id=p_token and id<>auth.uid();
end $$;
create or replace function public.unregister_notification_device(p_provider text, p_token text) returns void
language sql security definer set search_path='' as $$
  delete from public.notification_devices where user_id=auth.uid() and provider=p_provider and token=p_token;
  update public.profiles set onesignal_player_id=null where id=auth.uid() and onesignal_player_id=p_token;
$$;
-- Phones registered before this migration. An id saved on two accounts is ambiguous and waits for the next sign-in.
insert into public.notification_devices(user_id,platform,provider,token)
  select (array_agg(id))[1],'android','onesignal',onesignal_player_id from public.profiles
  where onesignal_player_id ~ '^[^[:space:]]{16,}$' group by onesignal_player_id having count(*)=1 on conflict do nothing;

-- ---------------------------------------------------------------- a person's own settings
create or replace function public.get_message_preferences() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.notification_preferences; u auth.users; who text;
begin
  select role::text into who from public.profiles where id=auth.uid();
  if who is null then raise exception 'Sign in to see your notification settings'; end if;
  select * into p from public.notification_preferences where user_id=auth.uid(); select * into u from auth.users where id=auth.uid();
  return jsonb_build_object('channels',jsonb_build_object('in_app',coalesce(p.in_app_enabled,true),'push',coalesce(p.push_notifications_enabled,true),
      'email',coalesce(p.email_enabled and p.email_consent_at is not null,false),'sms',coalesce(p.sms_enabled and p.sms_consent_at is not null,false) and private.message_contact(auth.uid(),'sms') is not null),
    'email',jsonb_build_object('address',u.email,'verified',u.email_confirmed_at is not null,'consent_at',p.email_consent_at),
    'sms',jsonb_build_object('phone',case when nullif(u.phone,'') is not null then '+'||regexp_replace(u.phone,'\D','','g') end,'verified',u.phone_confirmed_at is not null and nullif(u.phone,'') is not null,'consent_at',case when private.message_contact(auth.uid(),'sms') is not null then p.sms_consent_at end),
    'quiet',jsonb_build_object('start',to_char(coalesce(p.quiet_start,'21:00'),'HH24:MI'),'end',to_char(coalesce(p.quiet_end,'08:00'),'HH24:MI'),'timezone',coalesce(p.quiet_timezone,p.sms_timezone)),
    'kinds',(select jsonb_agg(jsonb_build_object('kind',k.kind,'required',k.required,'channels',k.channels,'in_app',k.required or coalesce(o.in_app,true),'push',coalesce(o.push,true),'email',coalesce(o.email,true),'sms',coalesce(o.sms,true)) order by k.kind)
      from private.message_kinds k left join public.notification_kind_preferences o on o.user_id=auth.uid() and o.kind=k.kind where who=any(k.roles) and k.kind<>'announcement_test'));
end $$;
create or replace function public.set_message_channel(p_channel text, p_on boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u auth.users;
begin
  if auth.uid() is null or p_on is null or p_channel not in ('in_app','push','email','sms') then raise exception 'Choose a channel'; end if;
  select * into u from auth.users where id=auth.uid();
  if p_on and p_channel='email' and (u.email_confirmed_at is null or nullif(u.email,'') is null) then raise exception 'Confirm your email address first'; end if;
  if p_on and p_channel='sms' and (u.phone_confirmed_at is null or nullif(u.phone,'') is null) then raise exception 'Confirm your phone number first'; end if;
  insert into public.notification_preferences(user_id) values(auth.uid()) on conflict(user_id) do nothing;
  -- Off then on, so turning a channel on always records consent for the current address.
  if p_on and p_channel='email' then update public.notification_preferences set email_enabled=false where user_id=auth.uid() and email_consent_at is null; end if;
  if p_on and p_channel='sms' then update public.notification_preferences set sms_enabled=false where user_id=auth.uid() and sms_consent_at is null; end if;
  update public.notification_preferences set in_app_enabled=case when p_channel='in_app' then p_on else in_app_enabled end,
    push_notifications_enabled=case when p_channel='push' then p_on else push_notifications_enabled end,
    email_enabled=case when p_channel='email' then p_on else email_enabled end,sms_enabled=case when p_channel='sms' then p_on else sms_enabled end,
    sms_phone=case when p_channel='sms' and p_on then '+'||regexp_replace(u.phone,'\D','','g') else sms_phone end where user_id=auth.uid();
  return public.get_message_preferences();
end $$;
create or replace function public.set_message_kinds(p_kinds text[], p_channel text, p_on boolean) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or p_on is null or p_channel not in ('in_app','push','email','sms') or coalesce(cardinality(p_kinds),0) not between 1 and 100 then raise exception 'Choose a notification'; end if;
  if exists(select from unnest(p_kinds) x where not exists(select from private.message_kinds k join public.profiles p on p.id=auth.uid() and p.role::text=any(k.roles) where k.kind=x)) then raise exception 'This notification is not available'; end if;
  if p_channel='in_app' and not p_on and exists(select from private.message_kinds where kind=any(p_kinds) and required) then raise exception 'Service notices always stay in your inbox'; end if;
  insert into public.notification_kind_preferences(user_id,kind,in_app,push,email,sms)
  select auth.uid(),x,case when p_channel='in_app' then p_on end,case when p_channel='push' then p_on end,case when p_channel='email' then p_on end,case when p_channel='sms' then p_on end from (select distinct unnest(p_kinds)) t(x)
  on conflict(user_id,kind) do update set in_app=coalesce(excluded.in_app,notification_kind_preferences.in_app),push=coalesce(excluded.push,notification_kind_preferences.push),
    email=coalesce(excluded.email,notification_kind_preferences.email),sms=coalesce(excluded.sms,notification_kind_preferences.sms),updated_at=now();
  return public.get_message_preferences();
end $$;
create or replace function public.set_quiet_hours(p_start time, p_end time, p_timezone text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or p_start is null or p_end is null then raise exception 'Choose a start and end time'; end if;
  if not exists(select from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Choose a time zone'; end if;
  insert into public.notification_preferences(user_id,quiet_start,quiet_end,quiet_timezone) values(auth.uid(),p_start,p_end,p_timezone)
  on conflict(user_id) do update set quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,quiet_timezone=excluded.quiet_timezone;
  return public.get_message_preferences();
end $$;

-- ---------------------------------------------------------------- templates and reminder settings
create or replace function private.require_instructor() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.profiles where id=auth.uid() and role='instructor') then raise exception 'Sign in with your instructor account'; end if;
  return auth.uid();
end $$;
create or replace function public.get_message_templates() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=private.require_instructor();
begin
  return jsonb_build_object('placeholders',to_jsonb(private.message_placeholders()),
    'reminders',coalesce((select jsonb_build_object('7d',reminder_7d,'24h',reminder_24h) from public.message_settings where instructor_id=me),'{"7d":true,"24h":true}'),
    'kinds',(select jsonb_agg(jsonb_build_object('kind',k.kind,'default',jsonb_build_object('title',k.title,'body',k.body),
      'channels',(select jsonb_agg(jsonb_build_object('channel',ch,'enabled',coalesce(t.enabled,true),'title',t.title,'body',t.body) order by i)
        from unnest(k.channels) with ordinality u(ch,i) left join public.message_templates t on t.instructor_id=me and t.kind=k.kind and t.channel=ch)) order by k.kind) from private.message_kinds k where k.title is not null));
end $$;
create or replace function public.save_message_template(p_kind text, p_channel text, p_enabled boolean, p_title text default null, p_body text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=private.require_instructor(); heading text:=nullif(btrim(regexp_replace(p_title,'\s+',' ','g')),''); words text:=nullif(btrim(p_body),'');
begin
  if not exists(select from private.message_kinds where kind=p_kind and title is not null and p_channel=any(channels)) then raise exception 'This message cannot be changed'; end if;
  if p_channel='in_app' and p_enabled is not true then raise exception 'This message always stays in the family''s inbox'; end if;
  if char_length(heading)>120 or char_length(words)>1500 then raise exception 'Use up to 120 characters for the title and 1,500 for the message'; end if;
  perform private.check_message_text(me,concat_ws(E'\n',heading,words),true);
  insert into public.message_templates(instructor_id,kind,channel,enabled,title,body) values(me,p_kind,p_channel,coalesce(p_enabled,true),heading,words)
  on conflict(instructor_id,kind,channel) do update set enabled=excluded.enabled,title=excluded.title,body=excluded.body,updated_at=now();
  return public.get_message_templates();
end $$;
-- Shows real location details from the instructor's next Session, with a made-up student.
create or replace function public.preview_message_template(p_kind text, p_title text default null, p_body text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=private.require_instructor(); k private.message_kinds; facts jsonb; heading text; words text;
begin
  select * into k from private.message_kinds where kind=p_kind and title is not null;
  if not found then raise exception 'This message cannot be changed'; end if;
  heading:=coalesce(nullif(btrim(p_title),''),k.title); words:=coalesce(nullif(btrim(p_body),''),k.body);
  perform private.check_message_text(me,concat_ws(E'\n',heading,words),true);
  select private.message_values(jsonb_build_object('class_id',c.id,'session',jsonb_build_object('date',s.base_date,'start',s.base_start))) into facts
    from public.classes c cross join lateral private.course_sessions(c.id,(now() at time zone c.timezone)::date,(now() at time zone c.timezone)::date+14) s
    where c.instructor_id=me and c.status in ('open','full') and s.starts_at>now() and not s.cancelled and not s.blocked order by s.starts_at limit 1;
  facts:=coalesce(facts,jsonb_build_object('course','Course','date','Mon, Jan 4','time','9:00 AM','location','Location'))||jsonb_build_object('student','Sam');
  facts:=facts||jsonb_build_object('instructor',coalesce(facts->>'instructor',(select full_name from public.profiles where id=me)));
  return jsonb_build_object('title',regexp_replace(private.render_message(heading,facts),'\s+',' ','g'),'body',private.render_message(words,facts));
end $$;
create or replace function public.set_session_reminders(p_7d boolean, p_24h boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=private.require_instructor();
begin
  insert into public.message_settings(instructor_id,reminder_7d,reminder_24h) values(me,coalesce(p_7d,true),coalesce(p_24h,true))
  on conflict(instructor_id) do update set reminder_7d=excluded.reminder_7d,reminder_24h=excluded.reminder_24h,updated_at=now();
  return jsonb_build_object('7d',coalesce(p_7d,true),'24h',coalesce(p_24h,true));
end $$;

-- ---------------------------------------------------------------- announcements
create table if not exists public.announcements(
  id uuid primary key, instructor_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(char_length(title) between 1 and 120), body text not null check(char_length(body) between 1 and 2000),
  audience text not null check(audience in ('families','course','session','location')),
  class_id uuid references public.classes(id) on delete set null, base_date date, base_start time, location_id uuid references public.instructor_locations(id) on delete set null,
  channels text[] not null default '{push,email}' check(channels <@ array['push','email','sms']),
  status text not null default 'draft' check(status in ('draft','sent')), send_key uuid, recipients integer, sent_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(instructor_id,send_key)
);
create index if not exists announcements_instructor on public.announcements(instructor_id,created_at desc);

-- Families with an active student in this instructor's own courses, once each.
create or replace function private.announcement_families(a public.announcements) returns table(parent_id uuid, students text[])
language sql stable security definer set search_path='' as $$
  select link.parent_id,array_agg(distinct ch.first_name order by ch.first_name)
  from public.classes c join public.child_instructor_relationships e on e.class_id=c.id and e.status='active'
  join public.children ch on ch.id=e.child_id join public.parent_child_relationships link on link.child_id=e.child_id
  join public.profiles p on p.id=link.parent_id and p.role='parent'
  where c.instructor_id=a.instructor_id and case a.audience
    when 'families' then c.status not in ('cancelled','completed')
    when 'course' then c.id=a.class_id
    when 'session' then c.id=a.class_id and exists(select from private.find_session(c.id,a.base_date,a.base_start) f
      cross join lateral private.student_sessions(c.id,f.session_date,f.session_date,e.child_id) s where s.base_date=a.base_date and s.base_start=a.base_start)
    -- Anyone with a Session there in the next 30 days, including one just cancelled.
    else a.location_id is not null and c.status not in ('cancelled','completed') and exists(select from private.student_sessions(c.id,(now() at time zone c.timezone)::date,(now() at time zone c.timezone)::date+30,e.child_id) s
      where s.facility_id=a.location_id and s.ends_at>now()) end
  group by link.parent_id
$$;
create or replace function private.announcement_json(a public.announcements) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',a.id,'title',a.title,'body',a.body,'channels',a.channels,'status',a.status,'recipients',a.recipients,'sent_at',a.sent_at,'created_at',a.created_at,'updated_at',a.updated_at,
    'audience',jsonb_strip_nulls(jsonb_build_object('kind',a.audience,'course_id',a.class_id,'date',a.base_date,'start',to_char(a.base_start,'HH24:MI'),'location_id',a.location_id,
      'course',(select name from public.classes where id=a.class_id),'location',(select name from public.instructor_locations where id=a.location_id))),
    'deliveries',case when a.status='sent' then (select coalesce(jsonb_object_agg(channel,counts),'{}') from (select channel,jsonb_object_agg(state,n) counts from (
      select d.channel,private.delivery_group(d.status) state,count(*) n from public.notifications x join public.notification_deliveries d on d.notification_id=x.id
      where x.type='announcement' and x.instructor_id=a.instructor_id and x.metadata->>'announcement'=a.id::text group by 1,2) s group by channel) t) end)
$$;
create or replace function private.announcement_confirm(a public.announcements) returns text language sql stable security definer set search_path='' as $$
  select md5(jsonb_build_array(a.title,a.body,a.audience,a.class_id,a.base_date,a.base_start,a.location_id,a.channels,(select jsonb_agg(parent_id order by parent_id) from private.announcement_families(a)))::text)
$$;
-- Finds the instructor's announcement and locks it. Everyone else gets the same answer as for a wrong id.
create or replace function private.own_announcement(p_id uuid) returns public.announcements language plpgsql security definer set search_path='' as $$
declare a public.announcements;
begin
  select * into a from public.announcements where id=p_id and instructor_id=private.require_instructor() for update;
  if not found then raise exception 'Announcement not found'; end if;
  return a;
end $$;
create or replace function public.save_announcement(p_id uuid, p_title text, p_body text, p_audience jsonb, p_channels text[] default '{push,email}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=private.require_instructor(); a public.announcements; course uuid; place uuid; day date; at_ time; kind_ text:=p_audience->>'kind'; heading text:=btrim(regexp_replace(p_title,'\s+',' ','g'));
begin
  if p_id is null then raise exception 'Announcement not found'; end if;
  if coalesce(heading,'')='' or char_length(heading)>120 then raise exception 'Add a title of up to 120 characters'; end if;
  if coalesce(btrim(p_body),'')='' or char_length(btrim(p_body))>2000 then raise exception 'Add a message of up to 2,000 characters'; end if;
  if p_channels is null or not p_channels <@ array['push','email','sms'] then raise exception 'Choose how to send this'; end if;
  perform private.check_message_text(me,heading||E'\n'||p_body,false);
  if kind_ in ('course','session') then
    select id into course from public.classes where id=(p_audience->>'course_id')::uuid and instructor_id=me; if not found then raise exception 'Choose one of your courses'; end if; end if;
  if kind_='session' then day:=(p_audience->>'date')::date; at_:=(p_audience->>'start')::time;
    if not exists(select from private.find_session(course,day,at_)) then raise exception 'Choose a Session'; end if;
  elsif kind_='location' then select id into place from public.instructor_locations where id=(p_audience->>'location_id')::uuid and instructor_id=me; if not found then raise exception 'Choose one of your locations'; end if;
  elsif kind_ is null or kind_ not in ('families','course') then raise exception 'Choose who gets this'; end if;
  insert into public.announcements(id,instructor_id,title,body,audience,class_id,base_date,base_start,location_id,channels)
  values(p_id,me,heading,btrim(p_body),kind_,course,day,at_,place,(select coalesce(array_agg(distinct x order by x),'{}') from unnest(p_channels) x))
  on conflict(id) do update set title=excluded.title,body=excluded.body,audience=excluded.audience,class_id=excluded.class_id,base_date=excluded.base_date,base_start=excluded.base_start,
    location_id=excluded.location_id,channels=excluded.channels,updated_at=now() where announcements.instructor_id=me and announcements.status='draft' returning * into a;
  if not found then raise exception 'This announcement was already sent.'; end if;
  return private.announcement_json(a);
end $$;
create or replace function public.delete_announcement(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  delete from public.announcements where id=p_id and instructor_id=private.require_instructor() and status='draft';
end $$;
create or replace function public.get_announcements(p_id uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(private.announcement_json(a) order by a.created_at desc),'[]') from (select * from public.announcements x where x.instructor_id=auth.uid() and (p_id is null or x.id=p_id) order by x.created_at desc limit 100) a
$$;
-- Exactly who would get it now, and on which channels. `confirm` ties the send to this text and these families.
create or replace function public.preview_announcement(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.announcements:=private.own_announcement(p_id);
begin
  return (select jsonb_build_object('confirm',private.announcement_confirm(a),'recipients',count(*),
    'channels',jsonb_build_object('in_app',count(*) filter(where private.message_channel_on(f.parent_id,'announcement','in_app')),
      'push',count(*) filter(where 'push'=any(a.channels) and private.message_channel_on(f.parent_id,'announcement','push') and exists(select from public.notification_devices v where v.user_id=f.parent_id)),
      'email',count(*) filter(where 'email'=any(a.channels) and private.message_channel_on(f.parent_id,'announcement','email') and private.message_contact(f.parent_id,'email') is not null),
      'sms',count(*) filter(where 'sms'=any(a.channels) and private.message_channel_on(f.parent_id,'announcement','sms') and private.message_contact(f.parent_id,'sms') is not null)),
    'families',coalesce(jsonb_agg(jsonb_build_object('id',f.parent_id,'name',p.full_name,'students',f.students) order by p.full_name),'[]'))
  from private.announcement_families(a) f join public.profiles p on p.id=f.parent_id);
end $$;
-- Goes to the signed-in instructor only, through their own settings.
create or replace function public.test_announcement(p_id uuid, p_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.announcements:=private.own_announcement(p_id); n uuid; dedupe_ text:='announcement_test:'||auth.uid()||':'||p_key;
begin
  if p_key is null then raise exception 'Try the test again'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,69));
  select id into n from public.notifications where dedupe=dedupe_;
  if n is null then
    if (select count(*) from public.notifications where user_id=auth.uid() and type='announcement_test' and created_at>now()-interval '1 day')>=20 then raise exception 'You reached 20 tests today. Try again tomorrow.'; end if;
    insert into public.notifications(user_id,role,type,title,body,metadata,dedupe,instructor_id)
    values(auth.uid(),'instructor','announcement_test','Test: '||a.title,a.body,jsonb_build_object('announcement',a.id,'channels',a.channels),dedupe_,auth.uid()) returning id into n;
  end if;
  return (select jsonb_agg(jsonb_build_object('channel',channel,'status',private.delivery_group(status),'reason',reason) order by channel) from public.notification_deliveries where notification_id=n);
end $$;
create or replace function public.send_announcement(p_id uuid, p_key uuid, p_confirm text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.announcements; total integer;
begin
  -- One send at a time per instructor, so the limits below cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended(private.require_instructor()::text,69));
  a:=private.own_announcement(p_id);
  if a.status='sent' then return private.announcement_json(a); end if;
  if p_key is null or p_confirm is distinct from private.announcement_confirm(a) then raise exception 'The message or its families changed. Check the preview, then send.'; end if;
  if exists(select from public.announcements where instructor_id=a.instructor_id and send_key=p_key) then raise exception 'This send was already used. Check your history.'; end if;
  if exists(select from public.announcements o where o.instructor_id=a.instructor_id and o.status='sent' and o.sent_at>now()-interval '1 hour'
    and (o.title,o.body,o.audience,o.class_id,o.base_date,o.base_start,o.location_id) is not distinct from (a.title,a.body,a.audience,a.class_id,a.base_date,a.base_start,a.location_id)) then
    raise exception 'You already sent this message to these families in the last hour.'; end if;
  if (select count(*) from public.announcements where instructor_id=a.instructor_id and sent_at>now()-interval '1 day')>=10 then raise exception 'You reached 10 announcements today. Try again tomorrow.'; end if;
  insert into public.notifications(user_id,role,type,title,body,metadata,dedupe,instructor_id)
  select f.parent_id,'parent','announcement',a.title,a.body,jsonb_strip_nulls(jsonb_build_object('announcement',a.id,'class_id',a.class_id,'channels',a.channels)),'announcement:'||a.id||':'||f.parent_id,a.instructor_id
  from private.announcement_families(a) f on conflict(dedupe) do nothing;
  get diagnostics total=row_count;
  if total=0 then raise exception 'No families match. Choose another audience.'; end if;
  update public.announcements set status='sent',send_key=p_key,sent_at=now(),recipients=total,updated_at=now() where id=a.id returning * into a;
  return private.announcement_json(a);
end $$;

-- ---------------------------------------------------------------- delivery history
create or replace function public.get_message_history(p_status text default null, p_kind text default null, p_family uuid default null, p_announcement uuid default null, p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 25) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=private.require_instructor(); size integer:=least(greatest(coalesce(p_limit,25),1),100);
begin
  if p_status is not null and p_status not in ('pending','sent','delivered','failed','skipped','cancelled') then raise exception 'Choose a delivery status'; end if;
  return (with page as (
    select n.*,row_number() over(order by n.created_at desc,n.id desc) i from public.notifications n where n.instructor_id=me and n.role='parent'
      and (p_kind is null or n.type=p_kind) and (p_family is null or n.user_id=p_family) and (p_announcement is null or n.metadata->>'announcement'=p_announcement::text)
      and (p_before is null or (n.created_at,n.id)<(p_before,coalesce(p_before_id,'00000000-0000-0000-0000-000000000000')))
      and exists(select from public.notification_deliveries d where d.notification_id=n.id and (p_status is null or private.delivery_group(d.status)=p_status))
    order by n.created_at desc,n.id desc limit size+1)
  select jsonb_build_object('rows',coalesce(jsonb_agg(jsonb_build_object('id',p.id,'kind',p.type,'title',case when p.metadata->>'delivery'='in_app' then null else p.title end,'body',case when p.metadata->>'delivery'='in_app' then null else p.body end,'created_at',p.created_at,
      'family',jsonb_build_object('id',p.user_id,'name',(select full_name from public.profiles where id=p.user_id)),
      'student',private.message_values(p.metadata)->>'student','course',private.message_values(p.metadata)->>'course','announcement_id',p.metadata->>'announcement',
      'deliveries',(select jsonb_agg(jsonb_build_object('channel',d.channel,'status',private.delivery_group(d.status),'reason',d.reason,'attempts',d.attempts,'at',coalesce(d.delivered_at,d.sent_at,d.updated_at),
        'next_attempt_at',case when d.status='queued' then d.available_at end) order by array_position(array['in_app','push','email','sms'],d.channel)) from public.notification_deliveries d where d.notification_id=p.id)
    ) order by p.i) filter(where p.i<=size),'[]'),
    'next',(select jsonb_build_object('before',created_at,'id',id) from page where i=size and exists(select from page where i>size))) from page p);
end $$;

-- ---------------------------------------------------------------- a shared Session link
-- Visitors see only what the instructor already publishes. Null for anything else, without saying why.
create or replace function public.get_public_session(p_class_id uuid, p_date date, p_start time) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('class_id',c.id,'course',c.name,'instructor_id',c.instructor_id,
    'instructor',coalesce(nullif(btrim(g.business_name),''),p.full_name),
    'base_date',s.base_date,'base_start',to_char(s.base_start,'HH24:MI'),'date',s.session_date,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),
    'starts_at',s.starts_at,'ends_at',s.ends_at,'timezone',c.timezone,
    'status',case when s.cancelled then 'cancelled' when s.starts_at<=now() then 'past'
      when c.status<>'open' or now()<c.booking_opens_at or now()>=c.booking_closes_at or private.session_open_places(c.id,s.base_date,s.base_start)<1 then 'full' else 'open' end,
    'place',case when f.id is null or f.is_public then coalesce(f.name,c.location) end,'location',case when f.is_public then private.location_card(f.id,false) end)
  from public.classes c join public.instructor_public_pages page on page.instructor_id=c.instructor_id and page.published
  join public.public_course_listings l on l.class_id=c.id join public.profiles p on p.id=c.instructor_id left join public.instructor_branding g on g.instructor_id=c.instructor_id
  cross join lateral private.find_session(c.id,p_date,p_start) s
  join public.class_schedule_rules r on r.id=s.rule_id and r.is_public
  left join public.instructor_locations f on f.id=s.facility_id
  where c.id=p_class_id and c.is_public and c.status in ('open','full') and not s.blocked and p_date between current_date-60 and current_date+400
$$;

do $$ declare t text; f record; begin
  foreach t in array array['notification_kind_preferences','message_templates','message_settings','announcements'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to service_role',t);
  end loop;
  for f in select p.oid::regprocedure as sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname in (
      'stamp_message_consent','message_channel_on','message_contact','quiet_until','delivery_group','message_placeholders','check_message_text','message_values','render_message','message_text',
      'notification_visibility','queue_notification','inbox_notice','notice_obsolete','checkins_due','drop_obsolete_reminders','queue_reminders','close_schedule_push','close_booking_push','require_instructor',
      'announcement_families','announcement_json','announcement_confirm','own_announcement','claim_notification_deliveries','prepare_notification_delivery','finish_notification_delivery','claim_delivery_checks','record_delivery_report',
      'register_notification_device','unregister_notification_device','get_message_preferences','set_message_channel','set_message_kinds','set_quiet_hours','get_message_templates','save_message_template','preview_message_template','set_session_reminders',
      'save_announcement','delete_announcement','get_announcements','preview_announcement','test_announcement','send_announcement','get_message_history','get_public_session') loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
    if f.nspname='private' then continue;
    elsif f.proname in ('queue_reminders','claim_notification_deliveries','prepare_notification_delivery','finish_notification_delivery','claim_delivery_checks','record_delivery_report') then execute format('grant execute on function %s to service_role',f.sig);
    elsif f.proname='get_public_session' then execute format('grant execute on function %s to anon,authenticated',f.sig);
    else execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
