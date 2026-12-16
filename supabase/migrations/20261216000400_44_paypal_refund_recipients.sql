-- Each refund recipient supplies only the user ID and role. The outer SELECT supplies the booking and payment IDs.
-- Lock booking first, then attempt. Both trusted entry points use this transaction.
create or replace function public.settle_paypal(p_order text,p_capture jsonb,p_payer jsonb,p_event jsonb default null)
returns public.payments language plpgsql set search_path='' as $$
declare pay public.payments; b public.booking_requests; previous text; target text; event_type text:=p_event->>'event_type';
 breakdown jsonb:=p_capture->'seller_receivable_breakdown'; refund numeric:=0; message text; meta jsonb; stamp timestamptz;
begin
 select * into strict b from public.booking_requests where id=(select booking_request_id from public.payments where paypal_order_id=p_order) for update;
 select * into strict pay from public.payments where paypal_order_id=p_order for update;
 previous:=pay.status;
 if nullif(p_capture->>'id','') is null or (pay.paypal_capture_id is not null and pay.paypal_capture_id<>p_capture->>'id')
 or (p_capture ? 'custom_id' and p_capture->>'custom_id' is distinct from b.id::text)
 or (p_capture#>>'{amount,value}')::numeric is distinct from pay.gross_amount
 or p_capture#>>'{amount,currency_code}' is distinct from 'USD'
 then raise exception 'Invalid capture'; end if;
 if event_type='PAYMENT.CAPTURE.REFUNDED' then
  refund:=(p_event#>>'{resource,amount,value}')::numeric;
  if coalesce(refund,0)<=0 or p_event#>>'{resource,amount,currency_code}' is distinct from 'USD'
  or p_event#>>'{resource,id}' is null then raise exception 'Invalid refund'; end if;
 end if;
 if p_event is not null then
  insert into public.paypal_events(event_id,payment_id,refund_id,payload) values(p_event->>'id',pay.id,
    case when refund>0 then p_event#>>'{resource,id}' end,p_event) on conflict do nothing;
  if not found then return pay; end if;
 end if;
 if pay.refunded_amount+refund>pay.gross_amount then raise exception 'Refund exceeds capture amount'; end if;
 target:=case when pay.refunded_amount+refund>=pay.gross_amount then 'refunded'
  when previous='completed' or refund>0 or p_capture->>'status' in ('COMPLETED','REFUNDED','PARTIALLY_REFUNDED') then 'completed'
  when previous='failed' or p_capture->>'status' in ('DENIED','DECLINED','FAILED') then 'failed' else 'pending' end;
 if previous='failed' and exists(select from public.payments where booking_request_id=b.id and created_at>pay.created_at) then return pay; end if;
 stamp:=coalesce((p_capture->>'create_time')::timestamptz,now());
 update public.payments set status=target,paypal_capture_id=p_capture->>'id',
 receipt_number=case when target in ('completed','refunded') then coalesce(receipt_number,public.booking_receipt_number(stamp)) end,
 paid_at=case when target in ('completed','refunded') then coalesce(paid_at,stamp) end,
 refunded_amount=refunded_amount+refund,refunded_at=case when refund>0 then coalesce((p_event->>'create_time')::timestamptz,now()) else refunded_at end,
 payer_id=coalesce(nullif(p_payer->>'payer_id',''),payer_id),
 webhook_event_type=coalesce(event_type,webhook_event_type),
 payer_email=coalesce(p_payer->>'email_address',payer_email),
 payer_name=coalesce(nullif(concat_ws(' ',p_payer#>>'{name,given_name}',p_payer#>>'{name,surname}'),''),payer_name),
 paypal_fee=coalesce((breakdown#>>'{paypal_fee,value}')::numeric,paypal_fee),
 net_amount=coalesce((breakdown#>>'{net_amount,value}')::numeric,net_amount),
 webhook_verified=webhook_verified or p_event is not null,webhook_event_id=coalesce(p_event->>'id',webhook_event_id),
 raw_capture_payload=case when p_event is null then p_capture else coalesce(raw_capture_payload,p_capture) end,
 raw_webhook_payload=coalesce(p_event,raw_webhook_payload) where id=pay.id returning * into pay;
 if target=previous and refund=0 then return pay; end if;
 update public.booking_requests set payment_status=case target when 'completed' then 'paid' when 'failed' then 'failed'
 when 'refunded' then 'refunded' else 'pending_paypal' end, updated_at=now() where id=b.id;
 if target='refunded' and previous<>'refunded' and b.status in ('approved','enrolled') then
  delete from public.class_slot_assignments where class_id=b.course_id and child_id=b.swimmer_id and day_of_week=b.day_of_week and slot_start_time=b.slot_start_time;
  if found and not exists(select from public.class_slot_assignments where class_id=b.course_id and child_id=b.swimmer_id) then
   update public.child_instructor_relationships set status='inactive' where class_id=b.course_id and child_id=b.swimmer_id;
  end if;
 elsif target='completed' and previous in ('created','pending') then
  update public.child_instructor_relationships set status='active' where class_id=b.course_id and child_id=b.swimmer_id and status='pending';
 end if;
 meta:=jsonb_build_object('booking',b.id,'payment',pay.id,'receipt',pay.receipt_number);
 message:=b.swimmer_name||' in '||(pay.snapshot->>'course');
 if target='failed' then
  insert into public.notifications(booking_request_id,payment_id,user_id,role,type,title,body,metadata,dedupe)
  values(b.id,pay.id,pay.parent_user_id,'parent','failed','Payment failed. Please retry in Payments.',message,meta,pay.id||':failed') on conflict do nothing;
 elsif refund>0 then
  insert into public.notifications(booking_request_id,payment_id,user_id,role,type,title,body,metadata,dedupe)
  select b.id,pay.id,uid,kind,'refund','Refund issued · $'||refund,message,meta,(p_event->>'id')||kind
  from (values(pay.parent_user_id,'parent'),(pay.instructor_id,'instructor')) u(uid,kind) on conflict do nothing;
 elsif target='completed' then
  insert into public.notifications(booking_request_id,payment_id,user_id,role,type,title,body,metadata,dedupe) values
  (b.id,pay.id,pay.parent_user_id,'parent','receipt','Enrollment & Payment Confirmed — Receipt #'||pay.receipt_number,message,meta,pay.id||':receipt'),
  (b.id,pay.id,pay.instructor_id,'instructor','paid','New Paid Enrollment: '||message,pay.receipt_number,meta,pay.id||':paid') on conflict do nothing;
 end if;
 return pay;
end $$;
revoke all on function public.prepare_paypal(uuid,uuid,text),public.settle_paypal(text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.prepare_paypal(uuid,uuid,text),public.settle_paypal(text,jsonb,jsonb,jsonb) to service_role;
