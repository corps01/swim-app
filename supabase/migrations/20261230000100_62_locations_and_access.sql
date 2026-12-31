-- Requires 61. Family location details, course-to-location links and private entry information.
-- Safe to replay. Never replay 24, 40, 41 or 48 afterwards: they restore functions replaced here.
begin;

-- Replaces one fragment of an installed function. Replaying is a no-op; an unexpected body stops the migration.
create or replace function private.patch_function(p_function regprocedure, p_old text, p_new text)
returns void language plpgsql set search_path='' as $$
declare body text:=pg_get_functiondef(p_function);
begin
  if position(p_new in body)>0 then return; end if;
  if position(p_old in body)=0 then raise exception 'Unexpected definition of %: %',p_function,p_old; end if;
  execute replace(body,p_old,p_new);
end $$;
revoke all on function private.patch_function(regprocedure,text,text) from public,anon,authenticated;

alter table public.instructor_locations
  add column if not exists parking text,
  add column if not exists directions text,
  add column if not exists what_to_bring text,
  add column if not exists map_url text,
  -- Fields shown only to families with an enrolled or booked student. Everything else is public with the location.
  add column if not exists booked_only text[] not null default '{}';
do $$ begin
  if not exists(select from pg_constraint where conname='instructor_locations_booked_only_check') then
    alter table public.instructor_locations add constraint instructor_locations_booked_only_check
      check (booked_only <@ array['address','parking','directions','what_to_bring']);
    alter table public.instructor_locations add constraint instructor_locations_map_url_check
      check (map_url is null or (map_url ~ '^https://[^\s]+$' and char_length(map_url)<=500));
  end if;
end $$;

-- Gate codes and entry instructions. No API role can read this table; the functions below decide.
create table if not exists private.location_access(
  location_id uuid primary key references public.instructor_locations(id) on delete cascade,
  gate_code text check (char_length(gate_code)<=100),
  entry_instructions text check (char_length(entry_instructions)<=2000),
  release_hours integer not null default 24 check (release_hours between 0 and 168),
  updated_at timestamptz not null default now()
);
alter table private.location_access enable row level security;
revoke all on private.location_access from public,anon,authenticated;

-- "Notes" was labelled as entry instructions but was public. Move the text, never publish it again.
with moved as (
  insert into private.location_access(location_id,entry_instructions)
  select id,left(concat_ws(E'\n',nullif(btrim(access_notes),''),nullif(btrim(notes),'')),2000)
  from public.instructor_locations where nullif(btrim(coalesce(access_notes,'')||coalesce(notes,'')),'') is not null
  on conflict(location_id) do update set updated_at=now(),
    entry_instructions=left(concat_ws(E'\n',private.location_access.entry_instructions,excluded.entry_instructions),2000)
  returning location_id
) update public.instructor_locations set notes=null,access_notes=null where id in (select location_id from moved);

update public.booking_requests set details=details-'notes'-'access_notes' where details ?| array['notes','access_notes'];
update public.payments set snapshot=snapshot-'notes'-'access_notes' where snapshot ?| array['notes','access_notes'];

-- One description of a location, filtered for the reader. Coordinates and map links reveal the address.
create or replace function private.location_card(p_location uuid, p_booked boolean)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',f.id,'name',f.name,'city',f.city,'neighborhood',f.neighborhood,'pool_type',f.pool_type)
    || case when p_booked or not 'address'=any(f.booked_only)
      then jsonb_build_object('address',nullif(concat_ws(', ',f.address,f.city),''),'lat',f.lat,'lng',f.lng,'map_url',f.map_url) else '{}' end
    || case when p_booked or not 'parking'=any(f.booked_only) then jsonb_build_object('parking',f.parking) else '{}' end
    || case when p_booked or not 'directions'=any(f.booked_only) then jsonb_build_object('directions',f.directions) else '{}' end
    || case when p_booked or not 'what_to_bring'=any(f.booked_only) then jsonb_build_object('what_to_bring',f.what_to_bring) else '{}' end
  from public.instructor_locations f where f.id=p_location
$$;
revoke all on function private.location_card(uuid,boolean) from public,anon,authenticated;

create or replace function public.get_location_access(p_location_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.instructor_locations where id=p_location_id and instructor_id=auth.uid()) then
    raise exception 'Location not found'; end if;
  return coalesce((select jsonb_build_object('gate_code',gate_code,'entry_instructions',entry_instructions,'release_hours',release_hours)
    from private.location_access where location_id=p_location_id),
    jsonb_build_object('gate_code',null,'entry_instructions',null,'release_hours',24));
end $$;
create or replace function public.save_location_access(p_location_id uuid, p_gate_code text, p_entry_instructions text, p_release_hours integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.instructor_locations where id=p_location_id and instructor_id=auth.uid()) then
    raise exception 'Location not found'; end if;
  if p_release_hours is null or p_release_hours not between 0 and 168 then raise exception 'Choose a release time from 0 to 168 hours'; end if;
  insert into private.location_access(location_id,gate_code,entry_instructions,release_hours)
  values(p_location_id,nullif(btrim(p_gate_code),''),nullif(btrim(p_entry_instructions),''),p_release_hours)
  on conflict(location_id) do update set gate_code=excluded.gate_code,entry_instructions=excluded.entry_instructions,
    release_hours=excluded.release_hours,updated_at=now();
end $$;

-- The location used for every Session in a course. A single Session can still be moved elsewhere.
create or replace function public.set_course_location(p_course_id uuid, p_location_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare c public.classes; f public.instructor_locations;
begin
  select * into c from public.classes where id=p_course_id and instructor_id=auth.uid() for update;
  if not found then raise exception 'Course not found'; end if;
  if p_location_id is not null then
    select * into f from public.instructor_locations where id=p_location_id and instructor_id=auth.uid();
    if not found then raise exception 'Choose one of your saved locations'; end if;
    if c.is_public and not f.is_public then raise exception 'This course is listed publicly. Show the location to families first, or choose another.'; end if;
  end if;
  update public.classes set facility_id=p_location_id,location=coalesce(f.name,location) where id=c.id;
  update public.class_schedule_rules set facility_id=p_location_id where class_id=c.id;
end $$;
-- A course can only use its own instructor's locations, however the row is written.
update public.classes c set facility_id=null from public.instructor_locations l where l.id=c.facility_id and l.instructor_id<>c.instructor_id;
update public.class_schedule_rules r set facility_id=null from public.instructor_locations l,public.classes c where l.id=r.facility_id and c.id=r.class_id and l.instructor_id<>c.instructor_id;
create or replace function private.own_location_only() returns trigger language plpgsql security definer set search_path='' as $$
declare owner uuid;
begin
  if new.facility_id is null then return new; end if;
  if tg_table_name='classes' then owner:=new.instructor_id; else select instructor_id into owner from public.classes where id=new.class_id; end if;
  if not exists(select from public.instructor_locations where id=new.facility_id and instructor_id=owner) then raise exception 'Choose one of your saved locations'; end if;
  return new;
end $$;
revoke all on function private.own_location_only() from public,anon,authenticated;
drop trigger if exists own_location_only on public.classes;
create trigger own_location_only before insert or update of facility_id,instructor_id on public.classes for each row execute function private.own_location_only();
drop trigger if exists own_location_only on public.class_schedule_rules;
create trigger own_location_only before insert or update of facility_id,class_id on public.class_schedule_rules for each row execute function private.own_location_only();
revoke all on function public.get_location_access(uuid),public.save_location_access(uuid,text,text,integer),public.set_course_location(uuid,uuid) from public,anon;
grant execute on function public.get_location_access(uuid),public.save_location_access(uuid,text,text,integer),public.set_course_location(uuid,uuid) to authenticated,service_role;

-- Public and discovery outputs stop returning entry instructions and honor each field's visibility.
select private.patch_function('public.get_public_instructor_offerings(uuid)',
  $x$'id', f.id, 'name', f.name, 'address', f.address, 'neighborhood', f.neighborhood,
        'pool_type', f.pool_type, 'access_type', f.access_type, 'notes', f.notes
      )$x$, $x$'access_type', f.access_type) || private.location_card(f.id,false)$x$);
select private.patch_function('public.discover_booking_courses()',
  $x$'address',concat_ws(', ',f.address,f.city),
 'notes',coalesce(nullif(f.access_notes,''),f.notes),'pool_type',f.pool_type,'city',f.city,'access_notes',f.access_notes,'format',c.session_format,'lat',f.lat,'lng',f.lng,'remaining',seats.n)$x$,
  $x$'pool_type',f.pool_type,'city',f.city,'format',c.session_format,'remaining',seats.n)
 ||coalesce(private.location_card(f.id,false)-'id'-'name','{}')$x$);
select private.patch_function('public.reserve_booking()',
  $x$'address',concat_ws(', ',f.address,f.city),'notes',coalesce(nullif(f.access_notes,''),f.notes),'pool_type',f.pool_type,'city',f.city,'access_notes',f.access_notes,$x$,
  $x$'address',private.location_card(f.id,false)->>'address','pool_type',f.pool_type,'city',f.city,$x$);

-- Editing a course used to replace its rules, which hid it from discovery and broke waiting requests.
-- Each weekday now keeps its rule, location and visibility.
create or replace function public.apply_class_schedule_rules(p_class_id uuid, p_schedule jsonb)
returns void language plpgsql security definer set search_path='public' set row_security='off' as $$
DECLARE ds int[]; st time; en time; mins int; d int; cap int; c public.classes%ROWTYPE; kept uuid;
BEGIN
  SELECT * INTO c FROM public.classes WHERE id=p_class_id FOR UPDATE;
  IF c.instructor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Course not found'; END IF;
  SELECT array_agg(value::int) INTO ds FROM jsonb_array_elements_text(p_schedule->'days_of_week');
  IF cardinality(ds)<>(SELECT count(DISTINCT value) FROM unnest(ds) value) THEN RAISE EXCEPTION 'Select each weekday once'; END IF;
  st:=(p_schedule->>'start_time')::time; en:=(p_schedule->>'end_time')::time;
  mins:=(p_schedule->>'slot_interval_minutes')::int;
  IF coalesce(cardinality(ds),0)=0 OR st IS NULL OR en IS NULL OR en<=st
    OR (p_schedule->>'effective_until')::date < (p_schedule->>'effective_from')::date THEN RAISE EXCEPTION 'Enter valid days, dates and availability'; END IF;
  IF mins IS NOT NULL AND (mins<5 OR mins>60 OR mins%5<>0 OR st+make_interval(mins=>mins)>en) THEN RAISE EXCEPTION 'Session duration must be 5–60 minutes in five-minute increments and fit the window'; END IF;
  -- Refuse edits that would discard assignments, including changed duration or timezone.
  IF EXISTS (SELECT 1 FROM public.class_slot_assignments a WHERE a.class_id=c.id AND
    (mins IS DISTINCT FROM c.slot_interval_minutes OR NOT a.day_of_week=ANY(ds) OR a.slot_start_time<st OR mins IS NULL
    OR a.slot_start_time+make_interval(mins=>mins)>en OR mod(extract(epoch FROM(a.slot_start_time-st))::int,mins*60)<>0)) THEN
    RAISE EXCEPTION 'Remove affected Session assignments before changing this schedule'; END IF;
  DELETE FROM public.class_schedule_rules WHERE class_id=c.id AND NOT day_of_week=ANY(ds);
  FOREACH d IN ARRAY ds LOOP
    cap:=coalesce((p_schedule->'capacity_by_day'->>d::text)::int,1);
    IF d<1 OR d>7 OR cap<1 OR cap>100 THEN RAISE EXCEPTION 'Choose valid weekdays and Session capacity (1–100)'; END IF;
    IF EXISTS (SELECT 1 FROM public.class_slot_assignments a JOIN public.child_instructor_relationships e ON e.class_id=a.class_id AND e.child_id=a.child_id AND e.status IN ('active','pending') WHERE a.class_id=c.id AND a.day_of_week=d GROUP BY a.slot_start_time HAVING count(*)>cap) THEN RAISE EXCEPTION 'Capacity is below an existing Session enrollment'; END IF;
    IF mins IS NOT NULL AND c.max_capacity > floor(extract(epoch FROM(en-st))/60/mins)*cap THEN RAISE EXCEPTION 'Course enrollment exceeds available Session places'; END IF;
    SELECT id INTO kept FROM public.class_schedule_rules WHERE class_id=c.id AND day_of_week=d ORDER BY created_at,id LIMIT 1;
    IF kept IS NULL THEN
      INSERT INTO public.class_schedule_rules(class_id,day_of_week,start_time,end_time,location_detail,effective_from,effective_until,max_students,is_public,facility_id)
      VALUES(c.id,d,st,en,nullif(btrim(p_schedule->>'location_detail'),''),coalesce((p_schedule->>'effective_from')::date,(now() AT TIME ZONE c.timezone)::date),(p_schedule->>'effective_until')::date,cap,c.is_public,c.facility_id);
    ELSE
      DELETE FROM public.class_schedule_rules WHERE class_id=c.id AND day_of_week=d AND id<>kept;
      UPDATE public.class_schedule_rules SET start_time=st,end_time=en,location_detail=nullif(btrim(p_schedule->>'location_detail'),''),
        effective_from=coalesce((p_schedule->>'effective_from')::date,(now() AT TIME ZONE c.timezone)::date),
        effective_until=(p_schedule->>'effective_until')::date,max_students=cap WHERE id=kept;
    END IF;
  END LOOP;
  UPDATE public.classes SET slot_interval_minutes=mins,schedule_details=public.format_schedule_details_summary(ds,st,en) WHERE id=c.id;
  -- Recheck cross-Course conflicts after schedule edits. All changes roll back on failure.
  UPDATE public.class_slot_assignments SET slot_start_time=slot_start_time WHERE class_id=c.id;
END $$;
commit;
