-- Remove verbal deck clearance. Run after 10. Idempotent.
--
-- Parents must always sign the daily BUDS check-in; instructors can no longer
-- clear a swimmer on deck. The app no longer reads or writes this table.
--
-- WARNING: permanently deletes every recorded verbal clearance. Export the
-- table first if you need a record of past clearances.

DROP TABLE IF EXISTS public.buds_deck_overrides;
