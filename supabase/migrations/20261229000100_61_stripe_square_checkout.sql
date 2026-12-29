-- Requires 45. Adds Stripe and Square test checkout beside PayPal. Safe to replay.
-- payments.paypal_order_id / paypal_capture_id / paypal_fee now hold the provider's own checkout,
-- payment and fee for every provider. The names stay so existing receipts and settle_paypal keep working.
begin;
create table if not exists public.payment_connections (
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('stripe','square')),
  account_id text,
  location_id text,
  -- Square only. Encrypted by the server functions before it is stored.
  credentials text,
  credentials_expire_at timestamptz,
  oauth_state text,
  oauth_started_at timestamptz,
  verified_at timestamptz,
  -- Set when the instructor turns the connection off. Only a new connection clears it.
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (instructor_id, provider),
  unique (provider, account_id)
);
alter table public.payment_connections enable row level security;
revoke all on public.payment_connections from public, anon, authenticated;
grant select, insert, update, delete on public.payment_connections to service_role;

alter table public.payments
  add column if not exists provider text not null default 'paypal',
  add column if not exists provider_account_id text,
  add column if not exists checkout_id text,
  add column if not exists checkout_url text,
  drop constraint if exists payments_provider_check,
  add constraint payments_provider_check check (provider in ('paypal','stripe','square'));
grant select (provider) on public.payments to authenticated;

-- Pin the provider and recipient when an attempt is created. Neither can change afterwards.
create or replace function public.pin_sandbox_payee() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.provider:=coalesce(nullif(current_setting('deepgoal.checkout_provider',true),''),'paypal');
    if new.provider='paypal' then
      select merchant_id into new.paypal_seller_id from public.paypal_sandbox_sellers
        where instructor_id=new.instructor_id and verified_at is not null;
    else
      select account_id into strict new.provider_account_id from public.payment_connections
        where instructor_id=new.instructor_id and provider=new.provider and verified_at is not null and disabled_at is null and account_id is not null;
    end if;
  elsif old.paypal_seller_id is distinct from new.paypal_seller_id or old.provider is distinct from new.provider
    or old.provider_account_id is distinct from new.provider_account_id then
    raise exception 'Cannot change the payment recipient';
  end if;
  return new;
end $$;
revoke all on function public.pin_sandbox_payee() from public,anon,authenticated;
drop trigger if exists pin_sandbox_payee on public.payments;
create trigger pin_sandbox_payee before insert or update of paypal_seller_id,provider,provider_account_id on public.payments
  for each row execute function public.pin_sandbox_payee();

-- Same booking, price and permission checks as PayPal, for a chosen provider.
create or replace function public.prepare_hosted_checkout(p_user uuid,p_booking uuid,p_provider text)
returns public.payments language plpgsql set search_path='' as $$
declare pay public.payments;
begin
  if p_provider is null or p_provider not in ('stripe','square') then raise exception 'Unknown payment provider'; end if;
  perform set_config('deepgoal.checkout_provider',p_provider,true);
  pay:=public.prepare_paypal(p_user,p_booking,null);
  perform set_config('deepgoal.checkout_provider','',true);
  if pay.provider<>p_provider then raise exception 'Another checkout is open'; end if;
  return pay;
end $$;
revoke all on function public.prepare_hosted_checkout(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.prepare_hosted_checkout(uuid,uuid,text) to service_role;
commit;
