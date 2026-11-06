-- Class pricing: add price, currency, and payment_terms_notes columns to classes table
-- Run after 11-attendance.sql. Idempotent.
--
-- This migration adds pricing fields to the classes table to support setting and displaying
-- class costs for instructors and parents.

-- Add price column for storing class cost per session
ALTER TABLE public.classes
ADD COLUMN IF NOT EXISTS price numeric NULL;

-- Add currency column with default USD
ALTER TABLE public.classes
ADD COLUMN IF NOT EXISTS currency text DEFAULT 'USD';

-- Add payment_terms_notes column for optional payment terms information
ALTER TABLE public.classes
ADD COLUMN IF NOT EXISTS payment_terms_notes text NULL;

-- Update existing rows to have default values
UPDATE public.classes
SET currency = 'USD'
WHERE currency IS NULL;

-- Add comments for documentation
COMMENT ON COLUMN public.classes.price IS 'Price per session (numeric, e.g., 750.00)';
COMMENT ON COLUMN public.classes.currency IS 'Currency code (default: USD)';
COMMENT ON COLUMN public.classes.payment_terms_notes IS 'Optional payment terms notes (e.g., 50% deposit required)';