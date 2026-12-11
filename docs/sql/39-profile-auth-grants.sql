-- SplashPass 39 — Restore profile columns required by auth/session loading.
-- Apply after 38-profile-photos.sql. Safe to re-run.
--
-- Migration 22 intentionally removes broad profiles SELECT access so private
-- payment_methods stays hidden. The auth lookup also reads avatar_path after
-- migration 38, so restore only the non-payment columns it needs.

GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT (id, role, full_name, phone, created_at, avatar_path, onesignal_player_id)
  ON public.profiles TO authenticated;

GRANT INSERT (id, role, full_name, phone, avatar_path, onesignal_player_id)
  ON public.profiles TO authenticated;

GRANT UPDATE (id, role, full_name, phone, avatar_path, onesignal_player_id)
  ON public.profiles TO authenticated;
