-- Requires 69. Announcements to several courses or to chosen families, the lists to choose from, and whether a
-- channel is set up. Safe to replay. Replaying 69 restores its narrower functions, so replay this file after it.
begin;

alter table public.announcements add column if not exists class_ids uuid[], add column if not exists family_ids uuid[];
alter table public.announcements drop constraint if exists announcements_audience_check;
alter table public.announcements add constraint announcements_audience_check check(audience in ('families','course','session','location','courses','selected'));
create index if not exists notification_channel_results on public.notification_deliveries(channel,updated_at desc) where status in ('sent','delivered','failed','skipped_unconfigured');

-- Families with an active student in this instructor's own courses, once each. A chosen family that has left is dropped.
create or replace function private.announcement_families(a public.announcements) returns table(parent_id uuid, students text[])
language sql stable security definer set search_path='' as $$
  select link.parent_id,array_agg(distinct ch.first_name order by ch.first_name)
  from public.classes c join public.child_instructor_relationships e on e.class_id=c.id and e.status='active'
  join public.children ch on ch.id=e.child_id join public.parent_child_relationships link on link.child_id=e.child_id
  join public.profiles p on p.id=link.parent_id and p.role='parent'
  where c.instructor_id=a.instructor_id and case a.audience
    when 'families' then c.status not in ('cancelled','completed')
    when 'selected' then c.status not in ('cancelled','completed') and link.parent_id=any(a.family_ids)
    when 'course' then c.id=a.class_id
    when 'courses' then c.id=any(a.class_ids)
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
      'course_ids',to_jsonb(a.class_ids),'family_ids',to_jsonb(a.family_ids),
      'course',(select string_agg(name,', ' order by name) from public.classes where id=a.class_id or id=any(a.class_ids)),'location',(select name from public.instructor_locations where id=a.location_id))),
    'deliveries',case when a.status='sent' then (select coalesce(jsonb_object_agg(channel,counts),'{}') from (select channel,jsonb_object_agg(state,n) counts from (
      select d.channel,private.delivery_group(d.status) state,count(*) n from public.notifications x join public.notification_deliveries d on d.notification_id=x.id
      where x.type='announcement' and x.instructor_id=a.instructor_id and x.metadata->>'announcement'=a.id::text group by 1,2) s group by channel) t) end)
$$;

create or replace function public.save_announcement(p_id uuid, p_title text, p_body text, p_audience jsonb, p_channels text[] default '{push,email}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=private.require_instructor(); a public.announcements; course uuid; place uuid; day date; at_ time; kind_ text:=p_audience->>'kind'; heading text:=btrim(regexp_replace(p_title,'\s+',' ','g')); courses uuid[]; families uuid[];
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
  elsif kind_='courses' then
    courses:=array(select distinct x::uuid from jsonb_array_elements_text(p_audience->'course_ids') x order by 1);
    if cardinality(courses) not between 1 and 200 or exists(select from unnest(courses) x where not exists(select from public.classes where id=x and instructor_id=me)) then raise exception 'Choose one or more of your courses'; end if;
  elsif kind_='selected' then
    families:=array(select distinct x::uuid from jsonb_array_elements_text(p_audience->'family_ids') x order by 1);
    if cardinality(families) not between 1 and 1000 or exists(select from unnest(families) x where not exists(select from public.classes c join public.child_instructor_relationships e on e.class_id=c.id
      join public.parent_child_relationships l on l.child_id=e.child_id where c.instructor_id=me and l.parent_id=x)) then raise exception 'Choose one or more of your families'; end if;
  elsif kind_ is null or kind_ not in ('families','course') then raise exception 'Choose who gets this'; end if;
  insert into public.announcements(id,instructor_id,title,body,audience,class_id,base_date,base_start,location_id,class_ids,family_ids,channels)
  values(p_id,me,heading,btrim(p_body),kind_,course,day,at_,place,courses,families,(select coalesce(array_agg(distinct x order by x),'{}') from unnest(p_channels) x))
  on conflict(id) do update set title=excluded.title,body=excluded.body,audience=excluded.audience,class_id=excluded.class_id,base_date=excluded.base_date,base_start=excluded.base_start,
    location_id=excluded.location_id,class_ids=excluded.class_ids,family_ids=excluded.family_ids,channels=excluded.channels,updated_at=now() where announcements.instructor_id=me and announcements.status='draft' returning * into a;
  if not found then raise exception 'This announcement was already sent.'; end if;
  return private.announcement_json(a);
end $$;
-- As in 69. The one-hour repeat check also compares the chosen courses and families.
create or replace function public.send_announcement(p_id uuid, p_key uuid, p_confirm text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.announcements; total integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(private.require_instructor()::text,69));
  a:=private.own_announcement(p_id);
  if a.status='sent' then return private.announcement_json(a); end if;
  if p_key is null or p_confirm is distinct from private.announcement_confirm(a) then raise exception 'The message or its families changed. Check the preview, then send.'; end if;
  if exists(select from public.announcements where instructor_id=a.instructor_id and send_key=p_key) then raise exception 'This send was already used. Check your history.'; end if;
  if exists(select from public.announcements o where o.instructor_id=a.instructor_id and o.status='sent' and o.sent_at>now()-interval '1 hour'
    and (o.title,o.body,o.audience,o.class_id,o.base_date,o.base_start,o.location_id,o.class_ids,o.family_ids)
      is not distinct from (a.title,a.body,a.audience,a.class_id,a.base_date,a.base_start,a.location_id,a.class_ids,a.family_ids)) then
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

-- What an instructor can choose from when writing an announcement.
create or replace function public.get_announcement_audiences() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=private.require_instructor();
begin
  return jsonb_build_object(
    'families',(select coalesce(jsonb_agg(jsonb_build_object('id',f.parent_id,'name',p.full_name,'students',f.students) order by p.full_name,p.id),'[]')
      from private.announcement_families(jsonb_populate_record(null::public.announcements,jsonb_build_object('instructor_id',me,'audience','families'))) f join public.profiles p on p.id=f.parent_id),
    'courses',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) order by c.name,c.id),'[]') from public.classes c where c.instructor_id=me and c.status not in ('cancelled','completed')),
    'locations',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'name',l.name) order by l.name,l.id),'[]') from public.instructor_locations l where l.instructor_id=me));
end $$;
-- Provider settings live only in the Edge Functions, so each channel's last result is the evidence. Null means nothing was sent yet.
create or replace function public.get_channel_setup() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(ch,(select d.status<>'skipped_unconfigured' from public.notification_deliveries d
    where d.channel=ch and d.status in ('sent','delivered','failed','skipped_unconfigured') order by d.updated_at desc limit 1)) from unnest(array['push','email','sms']) ch
$$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname in (
      'announcement_families','announcement_json','save_announcement','send_announcement','get_announcement_audiences','get_channel_setup') loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
