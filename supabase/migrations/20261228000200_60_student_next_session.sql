-- A booking's next Session and its cancellation cutoff follow the student's own
-- weekly time. Before this they used the earliest time in the whole course.
-- Requires 33, 34 (private schema). Safe to replay. Replaying 33 undoes it.
begin;

create or replace function private.student_next_session(p_class_id uuid, p_child_id uuid)
returns timestamptz language sql stable security definer set search_path='' as $$
  with course as (
    select id, timezone, (now() at time zone timezone)::date as today
    from public.classes where id=p_class_id
  ), own as (
    select day_of_week, slot_start_time from public.class_slot_assignments
    where class_id=p_class_id and child_id=p_child_id
  )
  select min(s.starts) from course c
  cross join lateral generate_series(0,60) n
  cross join lateral (select c.today+n as d) day
  join public.class_schedule_rules r on r.class_id=c.id
    and r.day_of_week=extract(isodow from day.d)::int
    and day.d>=r.effective_from and (r.effective_until is null or day.d<=r.effective_until)
  left join own o on o.day_of_week=r.day_of_week
    and o.slot_start_time>=r.start_time and o.slot_start_time<r.end_time
  left join public.class_schedule_exceptions x on x.class_id=c.id and x.exception_date=day.d
  cross join lateral (select (day.d+coalesce(o.slot_start_time,r.start_time)
    +coalesce(x.override_start_time-r.start_time,interval '0')) at time zone c.timezone as starts) s
  where (o.slot_start_time is not null or not exists (select from own))
    and not (coalesce(x.is_cancelled,false) and x.override_start_time is null)
    and s.starts>now()
$$;
revoke all on function private.student_next_session(uuid,uuid) from public,anon,authenticated;

-- The return shape gains timezone, so the old version has to go first.
drop function if exists public.get_my_course_bookings();
create function public.get_my_course_bookings() returns table(
  enrollment_id uuid,class_id uuid,child_id uuid,child_name text,course_name text,instructor_name text,location text,
  schedule_details text,enrollment_status text,course_status text,cancellation_cutoff_hours integer,next_session timestamptz,
  timezone text
) language sql stable security definer set search_path='' as $$
  select e.id,c.id,ch.id,ch.first_name||' '||ch.last_name,c.name,p.full_name,c.location,c.schedule_details,e.status,c.status,
    c.cancellation_cutoff_hours,private.student_next_session(c.id,ch.id),c.timezone
  from public.child_instructor_relationships e
  join public.classes c on c.id=e.class_id
  join public.children ch on ch.id=e.child_id
  join public.profiles p on p.id=c.instructor_id
  where public.auth_user_is_parent_of_child(e.child_id)
  order by (e.status in ('active','pending')) desc,c.name,ch.first_name
$$;
revoke all on function public.get_my_course_bookings() from public,anon;
grant execute on function public.get_my_course_bookings() to authenticated;

create or replace function public.parent_cancel_course_booking(p_class_id uuid,p_child_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  c public.classes%rowtype;
  e public.child_instructor_relationships%rowtype;
  next_start timestamptz;
begin
  if not public.auth_user_is_parent_of_child(p_child_id) then raise exception 'Student not found or access denied'; end if;
  select * into c from public.classes where id=p_class_id for update;
  if not found then raise exception 'Course not found'; end if;
  select * into e from public.child_instructor_relationships
    where class_id=p_class_id and child_id=p_child_id and status in ('active','pending') for update;
  if not found then return; end if;
  if c.cancellation_cutoff_hours>0 then
    next_start:=private.student_next_session(p_class_id,p_child_id);
    if next_start-now()<make_interval(hours=>c.cancellation_cutoff_hours) then
      raise exception 'Cancellation cutoff has passed';
    end if;
  end if;
  delete from public.class_slot_assignments where class_id=p_class_id and child_id=p_child_id;
  update public.child_instructor_relationships set status='inactive' where id=e.id;
  insert into public.course_waitlist_audit(class_id,actor_id,action,before_value,after_value)
    values(p_class_id,auth.uid(),'parent_cancelled_booking',to_jsonb(e),jsonb_build_object('status','inactive'));
end $$;
revoke all on function public.parent_cancel_course_booking(uuid,uuid) from public,anon;
grant execute on function public.parent_cancel_course_booking(uuid,uuid) to authenticated;

commit;
notify pgrst, 'reload schema';
