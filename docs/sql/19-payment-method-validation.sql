-- Strengthen server-side validation for instructor-provided checkout links. Re-runnable.
BEGIN;

CREATE OR REPLACE FUNCTION public.validate_payment_methods(p_methods jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE method jsonb; provider text;
BEGIN
  IF p_methods IS NULL THEN RETURN TRUE; END IF;
  IF jsonb_typeof(p_methods) <> 'array' THEN RAISE EXCEPTION 'Payment methods must be a JSON array'; END IF;
  FOR method IN SELECT value FROM jsonb_array_elements(p_methods) LOOP
    IF jsonb_typeof(method) <> 'object' THEN RAISE EXCEPTION 'Each payment method must be an object'; END IF;
    provider := method->>'provider';
    IF provider NOT IN ('paypal','square','venmo','zelle','cashapp','custom') THEN RAISE EXCEPTION 'Invalid payment provider'; END IF;
    IF nullif(btrim(method->>'account_identifier'),'') IS NULL THEN RAISE EXCEPTION 'Account identifier is required'; END IF;
    IF method ? 'is_active' AND jsonb_typeof(method->'is_active') <> 'boolean' THEN RAISE EXCEPTION 'is_active must be true or false'; END IF;
    IF method ? 'instructions' AND jsonb_typeof(method->'instructions') NOT IN ('string','null') THEN RAISE EXCEPTION 'Instructions must be text'; END IF;
  END LOOP;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_payment_checkout_links(p_methods jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE method jsonb; provider text; account text; host text;
BEGIN
  PERFORM public.validate_payment_methods(p_methods);
  IF p_methods IS NULL THEN RETURN TRUE; END IF;
  FOR method IN SELECT value FROM jsonb_array_elements(p_methods) LOOP
    provider := method->>'provider'; account := btrim(method->>'account_identifier');
    IF provider IN ('paypal','square') THEN
      IF account !~ '^https://[^[:space:]/?#]+/[^[:space:]?#][^[:space:]#]*(\?[^[:space:]#]*)?$' OR account ~ '^https://[^/@]+@' OR account ~ '^https://[^/]+:[0-9]+' THEN
        RAISE EXCEPTION 'Enter a secure checkout link';
      END IF;
      host := lower(split_part(split_part(account, '/', 3), ':', 1));
      IF provider='paypal' AND host NOT IN ('paypal.me','www.paypal.com','paypal.com') THEN RAISE EXCEPTION 'Use a PayPal checkout link'; END IF;
      IF provider='square' AND host NOT IN ('square.link','squareup.com','www.squareup.com','square.site') THEN RAISE EXCEPTION 'Use a Square checkout link'; END IF;
    END IF;
  END LOOP;
  RETURN TRUE;
END;
$$;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS payment_methods_valid;
ALTER TABLE public.profiles ADD CONSTRAINT payment_methods_valid CHECK (public.validate_payment_methods(payment_methods));

-- Route payment-method writes through the owner-checked RPC. Preserve the profile
-- fields used by signup/account edits and OneSignal registration for direct writes.
REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;
GRANT INSERT (id, role, full_name, phone) ON public.profiles TO authenticated;
GRANT UPDATE (id, role, full_name, phone, onesignal_player_id) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.update_payment_methods(p_user_id uuid, p_methods jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Only the account owner can edit payment methods'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_user_id AND role='instructor') THEN RAISE EXCEPTION 'Instructor not found'; END IF;
  p_methods := coalesce(p_methods,'[]'::jsonb);
  PERFORM public.validate_payment_checkout_links(p_methods);
  UPDATE public.profiles SET payment_methods=p_methods WHERE id=p_user_id;
  RETURN p_methods;
END;
$$;
GRANT EXECUTE ON FUNCTION public.update_payment_methods(uuid,jsonb) TO authenticated;

COMMIT;
