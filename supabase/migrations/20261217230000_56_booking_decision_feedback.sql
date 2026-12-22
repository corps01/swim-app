-- Preserve migration 48 capacity and waitlist rules. Recheck the decision after locking.
create or replace function public.review_booking_request(
 p_request_id uuid,p_action text,p_instructor_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  b public.booking_requests;
  alt record; offer public.course_waitlist_entries;
  reviewer uuid := auth.uid();
begin
  if reviewer is null or p_action is null or p_action not in ('approve','decline') then
    raise exception 'Invalid booking decision.';
  end if;

  -- Lock the course before either competing request, matching the booking
  -- creation lock order. Concurrent approvals then recheck the pending state.
  perform 1 from public.classes c join public.booking_requests r on r.course_id=c.id
    where r.id=p_request_id and r.instructor_id=reviewer and c.instructor_id=reviewer
    for update of c;
  if not found then raise exception 'This request is no longer pending. Refresh bookings or check the waitlist.'; end if;
  -- A competing approval can finish while we wait. Read the resulting status
  -- in a fresh statement before changing any offer, booking or enrollment.
  select * into b from public.booking_requests
    where id=p_request_id and instructor_id=reviewer for update;
  if not found or b.status is distinct from 'pending_review' then
    if p_action='approve' and b.status='waitlisted' then
      raise exception 'The last spot was taken. This student is on the waitlist.';
    elsif p_action='approve' and b.status='declined' and b.instructor_note='This place was filled.' then
      raise exception 'The last spot was taken. This request was closed.';
    end if;
    raise exception 'This request is no longer pending. Refresh bookings or check the waitlist.';
  end if;
  select * into offer from public.course_waitlist_entries where booking_id=b.id and status='offered' for update;
  if found then
    if p_action='approve' and offer.offer_expires_at<=clock_timestamp() then raise exception 'This offer expired. Refresh the waitlist.'; end if;
    if p_action='approve' then
      update public.course_waitlist_entries set status='accepted',updated_at=now() where id=offer.id;
    end if;
  elsif p_action='approve' then
    perform public.course_waitlist_offer_next(b.course_id);
    if coalesce(public.booking_places(b.course_id,b.day_of_week,b.slot_start_time),0)=0 then
      perform public.queue_full_booking(b.id);
      return (select jsonb_build_object('id',id,'status',status) from public.booking_requests where id=b.id);
    end if;
  end if;

  update public.booking_requests
    set status=case p_action when 'approve' then 'approved' else 'declined' end,
        instructor_note=p_instructor_note, updated_at=now()
    where id=p_request_id and instructor_id=reviewer and status='pending_review'
    returning * into b;
  if not found then raise exception 'This request is no longer available. Refresh bookings.'; end if;

  -- The reservation and terms checks above must succeed before closing alternatives.
  if b.status='approved' and b.swimmer_id is not null then
    update public.booking_requests
      set status='declined', updated_at=now(),
          instructor_note=coalesce(instructor_note,'Automatically closed because another time was accepted for this student and course.')
      where instructor_id=reviewer and course_id=b.course_id and swimmer_id=b.swimmer_id
        and id<>b.id and status='pending_review' and payment_status='unpaid';
    update public.course_waitlist_entries set status='removed',updated_at=now()
      where class_id=b.course_id and child_id=b.swimmer_id and status in ('waiting','offered');
    perform public.course_waitlist_reindex(b.course_id);
    -- When this approval fills the course or Session, retire competing requests in FIFO order.
    for alt in select r.id from public.booking_requests r
      where r.course_id=b.course_id and r.status='pending_review' and r.payment_status='unpaid'
        and not exists(select from public.course_waitlist_entries w where w.booking_id=r.id and w.status='offered')
        and public.booking_places(r.course_id,r.day_of_week,r.slot_start_time)=0
      order by r.created_at,r.id for update
    loop
      perform public.queue_full_booking(alt.id);
    end loop;
  elsif offer.id is not null then
    update public.course_waitlist_entries set status='declined',updated_at=now() where id=offer.id;
  end if;
  perform public.course_waitlist_offer_next(b.course_id);
  return jsonb_build_object('id',b.id,'status',b.status);
end $$;
revoke all on function public.review_booking_request(uuid,text,text) from public,anon;
grant execute on function public.review_booking_request(uuid,text,text) to authenticated;
