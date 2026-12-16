-- Server-only sandbox referrals. Never trust the browser's merchantIdInPayPal.
create table public.paypal_sandbox_sellers (
  instructor_id uuid primary key references public.profiles(id) on delete cascade,
  tracking_id uuid not null unique,
  merchant_id text unique check (merchant_id ~ '^[A-Z0-9]{13}$'),
  started_at timestamptz not null default now(),
  verified_at timestamptz
);
alter table public.paypal_sandbox_sellers enable row level security;
revoke all on public.paypal_sandbox_sellers from public, anon, authenticated;
grant select, insert, update on public.paypal_sandbox_sellers to service_role;
alter table public.payments add column paypal_seller_id text;

-- Pin the recipient before creating a provider order. A new attempt must never
-- reuse a different payee's PayPal request ID, even after an interrupted POST.
create function public.pin_sandbox_payee() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    select merchant_id into new.paypal_seller_id from public.paypal_sandbox_sellers
      where instructor_id=new.instructor_id and verified_at is not null;
  elsif old.paypal_seller_id is distinct from new.paypal_seller_id then
    raise exception 'Cannot change the PayPal recipient';
  end if;
  return new;
end $$;
revoke all on function public.pin_sandbox_payee() from public,anon,authenticated;
create trigger pin_sandbox_payee before insert or update of paypal_seller_id on public.payments
  for each row execute function public.pin_sandbox_payee();
