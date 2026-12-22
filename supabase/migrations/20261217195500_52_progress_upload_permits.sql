-- Only the validator knows the random destination until the upload finishes.
create schema if not exists upload_guard;
revoke all on schema upload_guard from public, anon, authenticated;
create table if not exists upload_guard.permits (
  object_path text primary key, uploader uuid not null, expires timestamptz not null
);
alter table upload_guard.permits enable row level security;
create or replace function public.progress_upload_permit(destination text, uploader uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from upload_guard.permits where expires <= clock_timestamp() or object_path = destination;
  if uploader is not null then
    insert into upload_guard.permits values(destination,uploader,clock_timestamp()+interval '30 seconds');
  end if;
end $$;
revoke all on function public.progress_upload_permit(text,uuid) from public,anon,authenticated;
grant execute on function public.progress_upload_permit(text,uuid) to service_role;
create or replace function upload_guard.permitted(destination text)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists(select 1 from upload_guard.permits where object_path=destination
    and uploader=auth.uid() and expires > statement_timestamp())
$$;
revoke all on function upload_guard.permitted(text) from public,anon;
grant execute on function upload_guard.permitted(text) to authenticated;
