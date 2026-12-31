-- Requires 64. Rules around sending a Session refund and what a refund does to the booking.
-- Apply before deploying the payment functions. Rerun this after any rerun of 64.
-- Safe to replay.
begin;

-- Only a payment that first completes after its booking closed goes back to the family by itself.
alter table public.payments add column if not exists captured_late boolean not null default false;
-- Each definite refusal starts a new attempt with its own provider key. A timeout keeps the same attempt.
alter table public.billing_adjustments add column if not exists refund_attempt integer not null default 1;

select private.patch_function('public.settle_paypal(text,jsonb,jsonb,jsonb)',
  $x$ update public.payments set status=target,paypal_capture_id=p_capture->>'id',$x$,
  $x$ update public.payments set status=target,captured_late=captured_late or (target='completed' and previous in ('created','pending','failed') and b.status not in ('approved','enrolled')),paypal_capture_id=p_capture->>'id',$x$);
-- A refund the course policy gave for a Session never takes the weekly place, even when it returns the whole payment.
select private.patch_function('public.settle_paypal(text,jsonb,jsonb,jsonb)',
  $x$if target='refunded' and previous<>'refunded' and b.status in ('approved','enrolled') then$x$,
  $x$if target='refunded' and previous<>'refunded' and b.status in ('approved','enrolled') and not exists(select from public.billing_adjustments a where a.payment_id=pay.id and a.kind='refund'
    and (a.provider_refund_id=p_event#>>'{resource,id}' or (a.state='sending' and a.provider_refund_id is null and a.amount=refund))) then$x$);
-- A webhook can confirm a refund that was still pending when the instructor sent it.
select private.patch_function('public.settle_paypal(text,jsonb,jsonb,jsonb)',
  $x$ if target=previous and refund=0 then return pay; end if;$x$,
  $x$ if target=previous and refund=0 then return pay; end if;
 if refund>0 then update public.billing_adjustments set state='refunded',updated_at=now() where payment_id=pay.id and provider_refund_id=p_event#>>'{resource,id}' and state in ('sending','failed'); end if;$x$);

select private.patch_function('public.claim_session_refund(uuid,uuid)',
  $x$update public.billing_adjustments set state='sending',updated_at=now() where id=a.id;$x$,
  $x$update public.billing_adjustments set state='sending',refund_attempt=refund_attempt+(state='failed')::integer,provider_refund_id=case when state<>'failed' then provider_refund_id end,note=null,updated_at=now() where id=a.id returning * into a;$x$);
select private.patch_function('public.claim_session_refund(uuid,uuid)',
  $x$'amount',a.amount,'currency',a.currency,'payment'$x$,$x$'amount',a.amount,'currency',a.currency,'attempt',a.refund_attempt,'refund_id',a.provider_refund_id,'payment'$x$);
select private.patch_function('public.finish_session_refund(uuid,text,text,text)',
  $x$set state=p_state,$x$,
  $x$set state=case when p_state='sending' and exists(select from public.paypal_events where refund_id=p_refund_id) then 'refunded' else p_state end,$x$);

-- Fees from a cancellation or no-show stay when a payment plan or price for the same Session is saved again.
do $$ declare f regprocedure; begin
  foreach f in array array['public.save_billing_plan(uuid,date,jsonb,integer)','public.save_student_price(uuid,numeric,text,text,integer)']::regprocedure[] loop
    perform private.patch_function(f,'WHERE o.plan_id=p.id AND NOT o.superseded AND (o.due_date<today',
      'WHERE o.plan_id=p.id AND NOT o.superseded AND NOT EXISTS(SELECT 1 FROM public.billing_adjustments a WHERE a.obligation_id=o.id) AND (o.due_date<today');
  end loop;
end $$;
select private.patch_function('public.save_billing_plan(uuid,date,jsonb,integer)',
  'UPDATE public.payment_obligations SET superseded=true WHERE plan_id=p.id AND NOT superseded;',
  'UPDATE public.payment_obligations o SET superseded=true WHERE plan_id=p.id AND NOT superseded AND NOT EXISTS(SELECT 1 FROM public.billing_adjustments a WHERE a.obligation_id=o.id);');
-- A plan that holds only a fee has no stages to price again.
select private.patch_function('public.save_student_price(uuid,numeric,text,text,integer)',
  'WHERE bp.enrollment_id=eid AND bp.session_date>=today LOOP',$x$WHERE bp.enrollment_id=eid AND bp.session_date>=today AND bp.stages<>'[]'::jsonb LOOP$x$);
-- Billing stays open for a student who left after a credit, fee or refund.
select private.patch_function('public.get_billing_workspace(uuid)',
  'OR EXISTS(SELECT 1 FROM public.billing_plans bp WHERE bp.enrollment_id=e.id)',
  'OR EXISTS(SELECT 1 FROM public.billing_plans bp WHERE bp.enrollment_id=e.id) OR EXISTS(SELECT 1 FROM public.billing_adjustments a WHERE a.enrollment_id=e.id)');
commit;
