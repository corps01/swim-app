-- Demo bookings require a linked parent and explicit acknowledgement before reservation.
-- Preserve existing records, including past guest requests and their original consent.
create or replace function public.require_booking_policy()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.parent_user_id is null or new.parent_user_id is distinct from auth.uid()
    or new.swimmer_id is null then
   raise exception 'Sign in as a parent and choose your student.';
 end if;
 if new.waivers_acknowledged->'booking_policy_v1' is distinct from 'true'::jsonb then
   raise exception 'Review and accept the booking policy to continue.';
 end if;
 new.sms_opt_in:=false;
 new.waivers_acknowledged:=jsonb_build_object('booking_policy_v1',true,'accepted_at',now());
 return new;
end $$;
revoke all on function public.require_booking_policy() from public,anon,authenticated;
drop trigger if exists require_booking_policy on public.booking_requests;
create trigger require_booking_policy before insert on public.booking_requests
 for each row execute function public.require_booking_policy();
revoke execute on function public.create_booking_request(uuid,uuid,uuid,uuid,integer,time,uuid,text,text,text,boolean,boolean,text,integer,text,jsonb) from anon,public;
grant execute on function public.create_booking_request(uuid,uuid,uuid,uuid,integer,time,uuid,text,text,text,boolean,boolean,text,integer,text,jsonb) to authenticated;

-- Pre-existing unpaid bookings can accept the same policy without creating another enrollment.
create or replace function public.accept_booking_policy(p_booking uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.booking_requests set waivers_acknowledged=waivers_acknowledged ||
   jsonb_build_object('booking_policy_v1',true,'accepted_at',now()),updated_at=now()
 where id=p_booking and parent_user_id=auth.uid() and status in ('approved','enrolled')
   and payment_status in ('unpaid','failed','pending_paypal')
   and waivers_acknowledged->'booking_policy_v1' is distinct from 'true'::jsonb;
end $$;
revoke all on function public.accept_booking_policy(uuid) from public,anon;
grant execute on function public.accept_booking_policy(uuid) to authenticated;
