-- Called with the user's JWT before the validator uses server Storage access.
create or replace function public.can_upload_file(bucket text, object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and case bucket
    when 'instructor-branding' then split_part(object_path,'/',1) = auth.uid()::text
      and public.auth_user_is_instructor()
    when 'profile-photos' then case when split_part(object_path,'/',1) = 'children'
      then public.auth_user_is_parent_of_child(split_part(object_path,'/',2)::uuid)
      else split_part(object_path,'/',1) = auth.uid()::text end
    when 'progress-photos' then public.auth_user_is_active_instructor_for_child(split_part(object_path,'/',1)::uuid)
    when 'payment-receipts' then public.owns_billing(split_part(object_path,'/',1)::uuid)
    else false end
$$;
revoke all on function public.can_upload_file(text,text) from public, anon;
grant execute on function public.can_upload_file(text,text) to authenticated;
