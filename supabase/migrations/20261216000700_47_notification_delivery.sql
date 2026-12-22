begin;
alter table public.notification_preferences
 add column if not exists in_app_enabled boolean not null default true,
 add column if not exists email_enabled boolean not null default false,
 add column if not exists sms_enabled boolean not null default false,
 add column if not exists sms_phone text check (sms_phone ~ '^\+[1-9][0-9]{7,14}$'),
 add column if not exists sms_timezone text,
 add column if not exists quiet_start time not null default '21:00',
 add column if not exists quiet_end time not null default '08:00';
grant select on public.notification_preferences to service_role;

alter table public.notifications
 add column if not exists in_app_visible boolean not null default true,
 add column if not exists category text,
 add column if not exists severity text,
 add column if not exists route text;
drop policy if exists own_notifications on public.notifications;
create policy own_notifications on public.notifications to authenticated
 using (user_id=(select auth.uid()) and in_app_visible)
 with check (user_id=(select auth.uid()) and in_app_visible);
create index if not exists notifications_unread on public.notifications(user_id,created_at desc)
 where not is_read and in_app_visible;

create table if not exists public.notification_devices(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles on delete cascade,
 platform text not null check(platform in ('ios','android')),
 provider text not null check(provider in ('onesignal','fcm','apns')),
 token text not null check(length(token) between 16 and 2048 and token !~ '[[:space:]]'),
 updated_at timestamptz not null default now(),
 unique(provider,token)
);
create index if not exists notification_devices_owner on public.notification_devices(user_id);
create table if not exists public.notification_deliveries(
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null references public.notifications on delete cascade,
 channel text not null check(channel in ('in_app','email','sms','push')),
 status text not null check(status in ('queued','sending','sent','disabled_by_user','skipped_no_token',
  'skipped_no_contact','skipped_unconfigured','skipped_policy','failed')),
 available_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(notification_id,channel)
);
create index if not exists notification_due on public.notification_deliveries(available_at,id) where status='queued';
alter table public.notification_devices enable row level security;
alter table public.notification_deliveries enable row level security;
revoke all on public.notification_devices,public.notification_deliveries from public,anon,authenticated;
grant all on public.notification_devices,public.notification_deliveries to service_role;

create or replace function public.register_notification_device(p_platform text,p_provider text,p_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 insert into public.notification_devices(user_id,platform,provider,token)
 values(auth.uid(),p_platform,p_provider,p_token)
 on conflict(provider,token) do update set updated_at=now(),platform=excluded.platform
 where notification_devices.user_id=auth.uid();
 if not found then raise exception 'Refresh the device token'; end if;
end $$;
create or replace function public.unregister_notification_device(p_provider text,p_token text)
returns void language sql security definer set search_path='' as $$
 delete from public.notification_devices where user_id=auth.uid() and provider=p_provider and token=p_token
$$;
revoke all on function public.register_notification_device(text,text,text), public.unregister_notification_device(text,text) from public,anon;
grant execute on function public.register_notification_device(text,text,text), public.unregister_notification_device(text,text) to authenticated;

-- Only new inserts fan out. Existing payment and booking writers retain their dedupe keys.
create or replace function private.notification_visibility() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.in_app_visible:=coalesce((select in_app_enabled from public.notification_preferences where user_id=new.user_id),true);
 return new;
exception when others then
 new.in_app_visible:=false;
 raise warning 'Notification visibility unavailable (%)',sqlstate;
 return new;
end $$;
create or replace function private.queue_notification() returns trigger
language plpgsql security definer set search_path='' as $$
declare prefs public.notification_preferences;
begin
 select * into prefs from public.notification_preferences where user_id=new.user_id;
 insert into public.notification_deliveries(notification_id,channel,status) values
 (new.id,'in_app',case when new.in_app_visible then 'sent' else 'disabled_by_user' end),
 (new.id,'email',case when prefs.email_enabled then 'queued' else 'disabled_by_user' end),
 (new.id,'sms',case when prefs.sms_enabled then 'queued' else 'disabled_by_user' end),
 (new.id,'push',case when prefs.push_notifications_enabled then 'queued' else 'disabled_by_user' end)
 on conflict do nothing;
 return new;
exception when others then
 raise warning 'Notification queue unavailable (%)',sqlstate;
 return new;
end $$;
drop trigger if exists notification_visibility on public.notifications;
create trigger notification_visibility before insert on public.notifications for each row execute function private.notification_visibility();
drop trigger if exists queue_notification on public.notifications;
create trigger queue_notification after insert on public.notifications for each row
 when (new.metadata->>'delivery' is distinct from 'in_app')
 execute function private.queue_notification();

-- Never replay an uncertain provider submission after a worker crash.
create or replace function public.claim_notification_deliveries()
returns setof public.notification_deliveries language plpgsql set search_path='' as $$
begin
 update public.notification_deliveries set status='failed',updated_at=now()
 where status='sending' and updated_at<now()-interval '10 minutes';
 return query
 with due as (
   select id from public.notification_deliveries where status='queued' and available_at<=now()
   order by available_at,id limit 12 for update skip locked
 )
 update public.notification_deliveries d set status='sending',updated_at=now()
 from due where d.id=due.id returning d.*;
end $$;
revoke all on function public.claim_notification_deliveries() from public,anon,authenticated;
grant execute on function public.claim_notification_deliveries() to service_role;
commit;
