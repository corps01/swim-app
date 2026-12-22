-- Revalidate an approved inbox occurrence against discovery and the family's
-- current choices. The signal is optional and never participates in enrollment.
create or replace function public.family_today_openings()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare family_id uuid := auth.uid();
begin
  if family_id is null or not exists (
    select from public.profiles p join public.notifications n on n.user_id=p.id
    where p.id=family_id and p.role='parent' and n.type='instructor_opening'
      and n.in_app_visible and not n.is_read
  ) or exists(select from public.notification_preferences where user_id=family_id and not in_app_enabled)
  then return '[]'; end if;

  return (
    with openings as (
      select n.id as notice,n.created_at,c.id as course,r.id as rule,c.name,c.timezone,
        listing->>'instructor' as teacher,s->>'venue' as venue,r.day_of_week as day,
        s->>'start' as starts,s->>'end' as ends,r.effective_from as season,
        array(
          select distinct ch.id from public.parent_child_relationships link
          join public.children ch on ch.id=link.child_id
          where link.parent_id=family_id
            and (c.age_min is null or date_part('year',age((now() at time zone c.timezone)::date,ch.date_of_birth))>=c.age_min)
            and (c.age_max is null or date_part('year',age((now() at time zone c.timezone)::date,ch.date_of_birth))<=c.age_max)
            and not exists(select from public.child_instructor_relationships e
              where e.child_id=ch.id and e.class_id=c.id and e.status in ('active','pending'))
            and not exists(select from public.booking_requests b where b.swimmer_id=ch.id and b.course_id=c.id
              and b.status in ('pending_review','waitlisted','approved','enrolled') and b.payment_status<>'refunded')
            and not exists(select from public.course_waitlist_entries w
              where w.child_id=ch.id and w.class_id=c.id and w.status in ('waiting','offered'))
            -- Mirror the recurring assignment conflict check in migration 24.
            and not exists(
              select from public.class_slot_assignments a
              join public.classes other on other.id=a.class_id
              join public.class_schedule_rules rr on rr.class_id=a.class_id and rr.day_of_week=a.day_of_week
              join public.child_instructor_relationships e on e.class_id=a.class_id and e.child_id=a.child_id
              where a.child_id=ch.id and a.class_id<>c.id and e.status in ('active','pending')
                and daterange(r.effective_from,r.effective_until,'[]') && daterange(rr.effective_from,rr.effective_until,'[]')
                and (other.timezone<>c.timezone or (a.day_of_week=r.day_of_week and a.slot_start_time<(s->>'end')::time
                  and (s->>'start')::time<a.slot_start_time+make_interval(mins=>other.slot_interval_minutes)))
            )
        ) as students
      from private.opening_preferences pref
      join private.opening_alerts a on a.preference=pref.id
      join public.notifications n on n.user_id=family_id and n.type='instructor_opening'
        and n.dedupe=concat_ws(':','inbox','instructor_opening',family_id,a.preference,a.rule,a.season,a.starts)
      join public.class_schedule_rules r on r.id=a.rule and r.effective_from=a.season
      join public.classes c on c.id=r.class_id and c.instructor_id=pref.teacher
      join public.discover_booking_courses() listing on listing->>'id'=c.id::text
      cross join lateral jsonb_array_elements(listing->'slots') s
      where pref.family=family_id and not n.is_read and n.in_app_visible
        and s->>'id'=r.id::text and (s->>'start')::time=a.starts and (s->>'remaining')::int>0
        and r.day_of_week=any(pref.days)
        and (cardinality(pref.locations)=0 or coalesce(r.facility_id,c.facility_id)=any(pref.locations))
        and exists(select from jsonb_array_elements(pref.windows) w
          where a.starts>=(w->>'start')::time and (s->>'end')::time<=(w->>'end')::time)
    )
    select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc,o.notice),'[]')
    from openings o where cardinality(o.students)>0
  );
end $$;
revoke all on function public.family_today_openings() from public,anon;
grant execute on function public.family_today_openings() to authenticated;
