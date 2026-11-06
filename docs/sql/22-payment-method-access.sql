-- Payment methods must be read through get_payment_methods, which filters
-- hidden methods for callers other than the account owner.
BEGIN;

REVOKE SELECT ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (payment_methods) ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, role, full_name, phone, created_at, onesignal_player_id)
  ON public.profiles TO anon, authenticated;

COMMIT;
