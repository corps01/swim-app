BEGIN;
-- Payment methods: add payment_methods column to profiles table
-- Run after 12-class-pricing.sql. Idempotent.
--
-- This migration adds a payment_methods column to the profiles table to store instructor payment configurations.
-- The column is a JSON array containing payment provider details for each instructor.

-- Add payment_methods column
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS payment_methods jsonb DEFAULT '[]'::jsonb;

-- Add comments for documentation
COMMENT ON COLUMN public.profiles.payment_methods IS 'Array of payment method configurations for instructors';

-- Create a function to validate payment method configurations
CREATE OR REPLACE FUNCTION public.validate_payment_methods(p_methods jsonb)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  method jsonb;
  provider text;
BEGIN
  IF p_methods IS NULL THEN
    RETURN TRUE;
  END IF;

  FOR method IN SELECT value FROM jsonb_array_elements(p_methods)
  LOOP
    provider := method->>'provider';

    -- Validate provider type
    IF provider NOT IN ('paypal', 'square', 'venmo', 'zelle', 'cashapp', 'custom') THEN
      RAISE EXCEPTION 'Invalid payment provider: %', provider;
    END IF;

    -- Validate account_identifier is present
    IF method->>'account_identifier' IS NULL THEN
      RAISE EXCEPTION 'Account identifier is required for payment provider: %', provider;
    END IF;
  END LOOP;

  RETURN TRUE;
END;
$$;

-- Add a constraint to validate payment methods
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS payment_methods_valid;
ALTER TABLE public.profiles
ADD CONSTRAINT payment_methods_valid CHECK (public.validate_payment_methods(payment_methods));

-- Create an index for faster queries on payment methods
CREATE INDEX IF NOT EXISTS profiles_payment_methods_idx ON public.profiles USING gin (payment_methods);

-- Create a function to update payment methods
CREATE OR REPLACE FUNCTION public.update_payment_methods(
  p_user_id uuid,
  p_methods jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Only the account owner can edit payment methods';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_user_id AND role = 'instructor'
  ) THEN
    RAISE EXCEPTION 'Instructor not found';
  END IF;

  IF p_methods IS NULL THEN
    p_methods := '[]'::jsonb;
  END IF;

  IF NOT public.validate_payment_methods(p_methods) THEN
    RAISE EXCEPTION 'Invalid payment methods configuration';
  END IF;

  UPDATE public.profiles
  SET payment_methods = p_methods
  WHERE id = p_user_id;
  RETURN p_methods;
END;
$$;

-- Grant execute permission on the update function
GRANT EXECUTE ON FUNCTION public.update_payment_methods(uuid, jsonb) TO authenticated;

-- Create a function to get payment methods for a user
CREATE OR REPLACE FUNCTION public.get_payment_methods(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  RETURN (
    SELECT CASE WHEN auth.uid() = p_user_id THEN payment_methods ELSE
      (SELECT coalesce(jsonb_agg(item), '[]'::jsonb)
       FROM jsonb_array_elements(payment_methods) item WHERE item->'is_active' = 'true'::jsonb)
    END
    FROM public.profiles
    WHERE id = p_user_id
    LIMIT 1
  );
END;
$$;

-- Grant execute permission on the get function
GRANT EXECUTE ON FUNCTION public.get_payment_methods(uuid) TO authenticated;

COMMIT;
