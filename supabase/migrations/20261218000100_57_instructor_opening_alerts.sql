-- Separate from reserved, student-specific course offers. Requires 48 and 49.
begin;
create table if not exists private.opening_preferences (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null references public.profiles(id) on delete cascade,
  family uuid not null references public.profiles(id) on delete cascade,
  locations uuid[] not null, days integer[] not null, windows jsonb not null,
  unique(teacher,family)
);
create table if not exists private.opening_alerts (
  preference uuid references private.opening_preferences on delete cascade,
  rule uuid references public.class_schedule_rules on delete cascade,
  season date, starts time, sent_at timestamptz not null default now(),
  primary key(preference,rule,season,starts)
);
alter table private.opening_preferences enable row level security;
alter table private.opening_alerts enable row level security;
revoke all on private.opening_preferences,private.opening_alerts from public,anon,authenticated;

create or replace function public.family_opening_preferences(p_teacher uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.full_name,'published',coalesce(page.published,false),
    'joined',pref.id is not null,'locations',pref.locations,'days',pref.days,'windows',pref.windows,
    'choices',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name) order by l.name)
      from public.instructor_locations l where l.instructor_id=p.id and l.is_public and page.published),'[]'),
    'inbox',coalesce((select in_app_enabled from public.notification_preferences where user_id=auth.uid()),true)
  ) order by p.full_name),'[]')
  from public.profiles p
  left join public.instructor_public_pages page on page.instructor_id=p.id
  left join private.opening_preferences pref on pref.teacher=p.id and pref.family=auth.uid()
  where p.role='instructor' and exists(select from public.profiles where id=auth.uid() and role='parent')
    and (p_teacher is null or p.id=p_teacher)
    and (pref.id is not null or (p_teacher is not null and page.published))
$$;

create or replace function public.save_opening_preferences(
 p_teacher uuid,p_locations uuid[],p_days integer[],p_windows jsonb
) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.profiles where id=auth.uid() and role='parent')
    or not exists(select from public.instructor_public_pages page join public.profiles p on p.id=page.instructor_id
      where p.id=p_teacher and page.published and p.role='instructor') then
    raise exception 'This instructor waitlist is unavailable.';
 end if;
 if p_locations is null or exists(select from unnest(p_locations) loc where not exists(
    select from public.instructor_locations l where l.id=loc and l.is_public and l.instructor_id=p_teacher))
    then raise exception 'Choose a published location for this instructor.'; end if;
 if p_days is null or cardinality(p_days) not between 1 and 7 or
    exists(select from unnest(p_days) d where d is null or d not between 1 and 7) then
    raise exception 'Choose at least one weekday.'; end if;
 if jsonb_typeof(p_windows) is distinct from 'array' or jsonb_array_length(p_windows) not between 1 and 7
    or exists(select from jsonb_array_elements(p_windows) w where
      coalesce(w->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or
      coalesce(w->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or
      w->>'start'>=w->>'end') then raise exception 'Choose a start time before each end time.'; end if;
 insert into private.opening_preferences(teacher,family,locations,days,windows)
 values(p_teacher,auth.uid(),p_locations,p_days,
  (select jsonb_agg(jsonb_build_object('start',w->>'start','end',w->>'end')) from jsonb_array_elements(p_windows) w))
 on conflict(teacher,family) do update set locations=excluded.locations,days=excluded.days,windows=excluded.windows;
end $$;

create or replace function public.leave_opening_waitlist(p_teacher uuid)
returns void language sql security definer set search_path='' as $$
 delete from private.opening_preferences where teacher=p_teacher and family=auth.uid()
$$;

-- Reuse discovery, including booking windows, offers, cancellations and current capacity.
create or replace function private.opening_matches()
returns table(preference uuid, family uuid, course uuid, rule uuid, starts time, season date, info jsonb)
language sql stable security definer set search_path='' as $$
 select pref.id,pref.family,c.id,r.id,(s->>'start')::time,r.effective_from,
   jsonb_build_object('name',c.name,'venue',s->>'venue','day',r.day_of_week,'start',s->>'start',
     'end',s->>'end','from',r.effective_from,'until',r.effective_until,'zone',c.timezone,'places',s->'remaining')
 from public.discover_booking_courses() listing
 cross join lateral jsonb_array_elements(listing->'slots') s
 join public.classes c on c.id=(listing->>'id')::uuid and c.instructor_id=auth.uid()
 join public.class_schedule_rules r on r.class_id=c.id and r.id=(s->>'id')::uuid
 join private.opening_preferences pref on pref.teacher=c.instructor_id
 join public.profiles parent on parent.id=pref.family and parent.role='parent'
 where (s->>'remaining')::int>0 and r.day_of_week=any(pref.days)
   and (cardinality(pref.locations)=0 or coalesce(r.facility_id,c.facility_id)=any(pref.locations))
   and exists(select from jsonb_array_elements(pref.windows) w
      where (s->>'start')::time >= (w->>'start')::time and (s->>'end')::time <= (w->>'end')::time)
   and not exists(select from public.notification_preferences n where n.user_id=pref.family and not n.in_app_enabled)
   and not exists(select from private.opening_alerts a where a.preference=pref.id and a.rule=r.id
     and a.season=r.effective_from and a.starts=(s->>'start')::time)
$$;
revoke all on function private.opening_matches() from public,anon,authenticated;

create or replace function public.instructor_opening_review()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'published',exists(select from public.instructor_public_pages where instructor_id=auth.uid() and published),
  'families',coalesce((select jsonb_agg(jsonb_build_object('id',pref.id,'name',p.full_name,
    'days',pref.days,'windows',pref.windows,'locations',array(select coalesce(l.name,'Unavailable location')
      from unnest(pref.locations) loc left join public.instructor_locations l on l.id=loc and l.instructor_id=auth.uid()))
    order by p.full_name) from private.opening_preferences pref join public.profiles p on p.id=pref.family
    where pref.teacher=auth.uid()),'[]'),
  'matches',coalesce((select jsonb_agg(m.info||jsonb_build_object('course',m.course,'rule',m.rule,
    'preference',m.preference) order by m.season,m.starts) from private.opening_matches() m),'[]')
 ) where exists(select from public.profiles where id=auth.uid() and role='instructor')
$$;

create or replace function public.approve_opening_alert(
 p_course uuid,p_rule uuid,p_start time,p_preference uuid,p_snapshot jsonb
) returns boolean language plpgsql security definer set search_path='' as $$
declare m record;
begin
 perform 1 from public.classes c join public.profiles p on p.id=c.instructor_id
  where c.id=p_course and c.instructor_id=auth.uid() and p.role='instructor' for update of c;
 if not found then raise exception 'Only the owning instructor can approve alerts.'; end if;
 perform 1 from public.class_schedule_rules where id=p_rule and class_id=p_course for update;
 perform 1 from private.opening_preferences where id=p_preference and teacher=auth.uid() for update;
 select * into m from private.opening_matches() where course=p_course and rule=p_rule
   and starts=p_start and preference=p_preference;
 if not found or m.info is distinct from p_snapshot then return false; end if;
 insert into private.opening_alerts(preference,rule,season,starts)
   values(m.preference,m.rule,m.season,m.starts) on conflict do nothing;
 if not found then return false; end if;
 perform private.inbox_notice(m.family,'parent','instructor_opening',
   concat_ws(':',m.preference,m.rule,m.season,m.starts),m.course,null,
   jsonb_build_object('rule_id',m.rule,'start',m.info->>'start','opening',
     concat_ws(' · ',m.info->>'venue',(array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])[(m.info->>'day')::integer],
     to_char(m.starts,'FMHH12:MI AM'),m.info->>'zone')));
 return true;
end $$;

revoke all on function public.family_opening_preferences(uuid),public.save_opening_preferences(uuid,uuid[],integer[],jsonb),
 public.leave_opening_waitlist(uuid),public.instructor_opening_review(),public.approve_opening_alert(uuid,uuid,time,uuid,jsonb) from public,anon;
grant execute on function public.family_opening_preferences(uuid),public.save_opening_preferences(uuid,uuid[],integer[],jsonb),
 public.leave_opening_waitlist(uuid),public.instructor_opening_review(),public.approve_opening_alert(uuid,uuid,time,uuid,jsonb) to authenticated;
commit;
