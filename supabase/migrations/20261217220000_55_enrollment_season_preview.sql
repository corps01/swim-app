-- Read only the schedule a family can already review. Preserve code lookup
-- throttling and discovery visibility without granting access to roster tables.
create or replace function public.enrollment_season_preview(
  p_course uuid, p_code text, p_rule uuid, p_start time, p_days integer[]
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null then return null; end if;
  if p_code is not null then
    if p_rule is not null or (public.get_class_by_code(p_code)->>'id')::uuid is distinct from p_course then
      return null;
    end if;
  elsif p_rule is null or p_start is null or not exists (
    select from public.discover_booking_courses() listing
    cross join lateral jsonb_array_elements(listing->'slots') slot
    where listing->>'id'=p_course::text and slot->>'id'=p_rule::text and (slot->>'start')::time=p_start
  ) then return null;
  end if;

  with rules as (
    select r.*, c.timezone, c.slot_interval_minutes as minutes,
      r.effective_from + ((r.day_of_week-extract(isodow from r.effective_from)::int+7)%7) as first_match
    from public.class_schedule_rules r join public.classes c on c.id=r.class_id
    where c.id=p_course and (p_rule is null or r.id=p_rule)
      and (p_start is null or (
        (p_rule is not null or r.day_of_week=any(p_days))
        and p_start>=r.start_time
        and r.end_time-p_start >= make_interval(mins=>c.slot_interval_minutes)
        and mod(extract(epoch from p_start-r.start_time),nullif(c.slot_interval_minutes*60,0))=0
      ))
  ), bounds as (
    select min(effective_from) as first_day,
      case when bool_and(effective_until is not null) then max(effective_until) end as last_day,
      min(timezone) as zone from rules
  ), dates as (
    select distinct on (d) d, r.timezone, x.is_cancelled is true as cancelled,
      coalesce(p_start,r.start_time)+coalesce(x.override_start_time-r.start_time,interval '0') as starts,
      x.override_start_time is not null as changed
    from rules r cross join bounds b
    cross join lateral generate_series(0,(r.effective_until-r.first_match)/7) w
    cross join lateral (select r.first_match+7*w as d) occurrence
    left join public.class_schedule_exceptions x on x.class_id=r.class_id and x.exception_date=d
    where b.last_day is not null and d<=r.effective_until
    order by d,r.start_time,r.id
  )
  select jsonb_build_object(
    'from',first_day,'until',last_day,'timezone',zone,
    'cancelled',(select count(*) from dates where cancelled),
    'sessions',(select coalesce(jsonb_agg(jsonb_build_object(
      'date',d,'start',to_char(starts,'HH24:MI'),'changed',changed,
      'upcoming',((d+starts) at time zone timezone)>now()
    ) order by d),'[]'::jsonb) from dates where not cancelled)
  ) into result from bounds where first_day is not null;
  return result;
end $$;
revoke all on function public.enrollment_season_preview(uuid,text,uuid,time,integer[]) from public,anon;
grant execute on function public.enrollment_season_preview(uuid,text,uuid,time,integer[]) to authenticated;
