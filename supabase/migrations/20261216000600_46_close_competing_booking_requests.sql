-- Use the existing closed state and notification trigger. Keep the request history.
create or replace function public.review_booking_request(
 p_request_id uuid,p_action text,p_instructor_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  b public.booking_requests;
  reviewer uuid := auth.uid();
begin
  if reviewer is null or p_action is null or p_action not in ('approve','decline') then
    raise exception 'Invalid booking decision.';
  end if;

  -- Lock the course before either competing request, matching the booking
  -- creation lock order. Concurrent approvals then recheck the pending state.
  if p_action='approve' then
    perform 1 from public.classes c
      join public.booking_requests r on r.course_id=c.id
      where r.id=p_request_id and r.instructor_id=reviewer and c.instructor_id=reviewer
        and r.status='pending_review'
      for update of c;
    if not found then raise exception 'This request is no longer available. Refresh bookings.'; end if;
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
  end if;
  return jsonb_build_object('id',b.id,'status',b.status);
end $$;
revoke all on function public.review_booking_request(uuid,text,text) from public,anon;
grant execute on function public.review_booking_request(uuid,text,text) to authenticated;
