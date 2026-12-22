-- Preserve object keys and historical links. Clients download with their own JWT.
update storage.buckets set public = false where id = 'progress-photos';

-- Only the existing security-definer child creation RPCs should establish parentage.
drop policy if exists pcr_insert_own on public.parent_child_relationships;
revoke insert on public.parent_child_relationships from public, anon, authenticated;

-- Keep shared text notes, but never expose another instructor's photo references.
drop policy if exists progress_logs_select_linked on public.progress_logs;
create policy progress_logs_select_linked on public.progress_logs for select to authenticated
using (
  public.auth_user_is_parent_of_child(child_id)
  or (public.auth_user_is_instructor_for_child(child_id) and (
    instructor_id = (select auth.uid())
    or (photo_url is null and cardinality(photo_urls) = 0)
  ))
);

drop policy if exists progress_photos_select_linked on storage.objects;
create policy progress_photos_select_linked on storage.objects for select to authenticated
using (
  bucket_id = 'progress-photos' and (
    -- Includes in-flight uploads so failed posts can be cleaned up.
    (owner_id = (select auth.uid())::text and
      case when split_part(name,'/',1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then public.auth_user_is_instructor_for_child(split_part(name,'/',1)::uuid)
        else false end)
    or exists (
      -- Log RLS admits linked parents and the posting instructor only.
      select 1 from public.progress_logs l
      where l.child_id::text = split_part(objects.name,'/',1)
        and (objects.owner_id is null or objects.owner_id = l.instructor_id::text)
        and exists (
          select 1 from unnest(array_append(l.photo_urls,l.photo_url)) ref
          where regexp_replace(ref, '^https?://[^/]+/storage/v1/object/public/progress-photos/', '') = objects.name
        )
    )
  )
);

-- A new post cannot claim someone else's object, including an ownerless legacy file.
-- Check ownership without a recursive storage -> logs -> storage RLS policy.
create schema if not exists progress_private;
revoke all on schema progress_private from public, anon, authenticated;
create or replace function progress_private.check_uploads()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(array_append(new.photo_urls,new.photo_url)) ref
    where ref is not null and not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'progress-photos' and o.owner_id = new.instructor_id::text
        and split_part(o.name,'/',1) = new.child_id::text
        and o.name = regexp_replace(ref, '^https?://[^/]+/storage/v1/object/public/progress-photos/', '')
    )
  ) then
    raise exception 'Invalid progress photo attachment' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function progress_private.check_uploads() from public, anon, authenticated;
drop trigger if exists check_progress_uploads on public.progress_logs;
create trigger check_progress_uploads before insert or update of photo_url,photo_urls,child_id,instructor_id
on public.progress_logs for each row execute function progress_private.check_uploads();

drop policy if exists progress_photos_delete_instructor on storage.objects;
create policy progress_photos_delete_instructor on storage.objects for delete to authenticated
using (
  bucket_id = 'progress-photos' and owner_id = (select auth.uid())::text
  and not exists (
    select 1 from public.progress_logs l
    where l.child_id::text = split_part(objects.name,'/',1)
      and exists (
        select 1 from unnest(array_append(l.photo_urls,l.photo_url)) ref
        where regexp_replace(ref, '^https?://[^/]+/storage/v1/object/public/progress-photos/', '') = objects.name
      )
  )
);

