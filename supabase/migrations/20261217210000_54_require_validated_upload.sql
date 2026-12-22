drop policy if exists require_validated_anon_insert on storage.objects;
create policy require_validated_anon_insert on storage.objects as restrictive for insert to anon
with check (bucket_id not in ('profile-photos','instructor-branding','progress-photos','payment-receipts'));
-- Cut over after the Edge Function and web client are available.
-- Restrictive policies also cover future permissive grants and both ends of moves.
drop policy if exists require_validated_insert on storage.objects;
create policy require_validated_insert on storage.objects as restrictive
for insert to authenticated with check (
  bucket_id not in ('profile-photos','instructor-branding','progress-photos','payment-receipts')
  or (bucket_id='progress-photos' and upload_guard.permitted(name))
);
drop policy if exists require_validated_update on storage.objects;
create policy require_validated_update on storage.objects as restrictive
for update to anon, authenticated using (
  bucket_id not in ('profile-photos','instructor-branding','progress-photos','payment-receipts')
) with check (
  bucket_id not in ('profile-photos','instructor-branding','progress-photos','payment-receipts')
);
