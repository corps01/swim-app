-- Requires 47. Independent of capacity changes in 48.
begin;
-- Keep existing reminder senders in charge of their external channels.
drop trigger if exists queue_notification on public.notifications;
create trigger queue_notification after insert on public.notifications for each row
 when (new.metadata->>'delivery' is distinct from 'in_app')
 execute function private.queue_notification();

create or replace function private.inbox_notice(
 recipient uuid, recipient_role text, kind text, occurrence text, course uuid, child uuid, extra jsonb default '{}'
) returns void language plpgsql security definer set search_path='' as $$
declare notice public.notifications; course_name text;
begin
 if recipient is null then return; end if;
 select name into course_name from public.classes where id=course;
 -- The client resolves event copy through the same registry as the worker.
 insert into public.notifications(user_id,role,type,title,body,metadata,dedupe)
 values(recipient,recipient_role,kind,'New update',coalesce(course_name,''),
   jsonb_strip_nulls(jsonb_build_object('delivery','in_app','class_id',course,'child_id',child)||extra),
   concat_ws(':','inbox',kind,recipient,occurrence))
 on conflict(dedupe) do nothing returning * into notice;
 if found then
   insert into public.notification_deliveries(notification_id,channel,status)
   values(notice.id,'in_app',case when notice.in_app_visible then 'sent' else 'disabled_by_user' end)
   on conflict do nothing;
 end if;
end $$;
revoke all on function private.inbox_notice(uuid,text,text,text,uuid,uuid,jsonb) from public,anon,authenticated;

create or replace function private.publish_inbox_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 kind text; occurrence text:=new.id::text; course uuid; child uuid; teacher uuid; family uuid;
 extra jsonb:='{}'; enrollment uuid;
begin
 case tg_table_name
 when 'course_booking_outbox' then
   if new.event_type='booking_confirmed' then return new; end if; -- enrollment owns confirmation
   if new.event_type in ('course_changed','course_cancelled') then
     occurrence:=new.class_id::text||':'||txid_current();
   end if;
   perform private.inbox_notice(new.recipient_id,'parent',new.event_type,occurrence,new.class_id,null);
   if new.event_type='waitlist_joined' then
     select instructor_id into teacher from public.classes where id=new.class_id;
     perform private.inbox_notice(teacher,'instructor',new.event_type,occurrence,new.class_id,null);
   end if;
   return new;
 when 'schedule_change_notifications' then
   perform private.inbox_notice(new.parent_id,'parent',new.event_type,occurrence,new.class_id,new.child_id,
     jsonb_build_object('schedule_id',new.id,'date',new.session_date));
   return new;
 when 'child_instructor_relationships' then
   -- Public booking approval inserts enrollment from a nested trigger and already writes accepted.
   if pg_trigger_depth()>1 or new.class_id is null or new.status not in ('active','pending') then return new; end if;
   if tg_op='UPDATE' and new.status is not distinct from old.status then return new; end if;
   course:=new.class_id; child:=new.child_id;
   kind:=case when new.status='active' then 'booking_confirmed' else 'enrollment_pending' end;
   occurrence:=occurrence||':'||txid_current();
   select instructor_id into teacher from public.classes where id=course;
   perform private.inbox_notice(teacher,'instructor',kind,occurrence,course,child);
 when 'profiles' then
   perform private.inbox_notice(new.id,new.role::text,'account_changed',occurrence||':'||txid_current(),null,null);
   return new;
 when 'progress_log_cheers' then
   select instructor_id,child_id,class_id into teacher,child,course from public.progress_logs where id=new.progress_log_id;
   perform private.inbox_notice(teacher,'instructor','cheer',new.progress_log_id::text||':'||new.parent_id,course,child);
   return new;
 when 'attendance_logs' then
   if tg_op='UPDATE' and old.mark=new.mark then return new; end if;
   kind:='attendance'; child:=new.child_id; course:=new.class_id;
   occurrence:=occurrence||':'||txid_current();
   extra:=jsonb_build_object('mark',new.mark,'date',new.session_date);
 when 'progress_logs' then
   kind:='progress'; child:=new.child_id; course:=new.class_id;
 when 'form_submissions' then
   if tg_op='UPDATE' and new.signed_at is not distinct from old.signed_at
      and new.answers_json is not distinct from old.answers_json then return new; end if;
   course:=new.class_id; child:=new.child_id;
   kind:=case when new.session_date is null then 'waiver_completed' else 'buds_completed' end;
   occurrence:=occurrence||':'||new.signed_at::text;
   extra:=jsonb_build_object('submission_id',new.id);
   select instructor_id into teacher from public.classes where id=course;
   perform private.inbox_notice(teacher,'instructor',kind,occurrence,course,child,extra);
   if new.session_date is not null then return new; end if;
 when 'form_reminders_log' then
   perform private.inbox_notice(new.user_id,'parent','buds_due',occurrence,new.class_id,new.child_id);
   return new;
 when 'billing_history' then
   if new.action not in ('price_saved','plan_saved') then return new; end if;
   enrollment:=new.enrollment_id; kind:='plan_changed';
 when 'payment_records','payment_receipts' then
   select b.enrollment_id into enrollment from public.payment_obligations o
     join public.billing_plans b on b.id=o.plan_id where o.id=new.obligation_id;
   kind:=case when tg_table_name='payment_records' then 'record_updated' else 'document_ready' end;
 end case;
 if enrollment is not null then
   select child_id,class_id into child,course from public.child_instructor_relationships where id=enrollment;
   extra:=jsonb_build_object('enrollment_id',enrollment);
 end if;
 for family in select distinct parent_id from public.parent_child_relationships where child_id=child loop
   perform private.inbox_notice(family,'parent',kind,occurrence,course,child,extra);
 end loop;
 return new;
exception when others then
 raise warning 'Inbox event unavailable on % (%)',tg_table_name,sqlstate;
 return new;
end $$;

do $$
declare source text;
begin
 foreach source in array array['progress_log_cheers','attendance_logs','course_booking_outbox','schedule_change_notifications','progress_logs',
   'form_reminders_log','billing_history','payment_records','payment_receipts','form_submissions','child_instructor_relationships']
 loop
   execute format('drop trigger if exists publish_inbox_event on public.%I',source);
   execute format('create trigger publish_inbox_event after insert %s on public.%I for each row execute function private.publish_inbox_event()',
     case source when 'attendance_logs' then 'or update of mark' when 'form_submissions' then 'or update' when 'child_instructor_relationships' then 'or update of status' else '' end,source);
 end loop;
end $$;

drop trigger if exists publish_inbox_event on public.profiles;
create trigger publish_inbox_event after update of full_name,phone on public.profiles for each row
 when (old.full_name is distinct from new.full_name or old.phone is distinct from new.phone)
 execute function private.publish_inbox_event();

-- Evaluate required forms after all template questions and assignments have been saved.
create or replace function private.required_form_inbox() returns trigger
language plpgsql security definer set search_path='' as $$
declare target record; assignment uuid; enrollment uuid;
begin
 if tg_table_name='class_forms' then assignment:=new.id;
 else enrollment:=new.id; end if;
 for target in
   select f.class_id,f.template_id,e.child_id,p.parent_id
   from public.class_forms f
   join public.form_templates t on t.id=f.template_id and t.is_active
   join public.child_instructor_relationships e on e.class_id=f.class_id and e.status in ('active','pending')
   join public.parent_child_relationships p on p.child_id=e.child_id
   where f.is_mandatory_for_enrollment and (assignment is null or f.id=assignment)
     and (enrollment is null or e.id=enrollment)
     and not exists(select from public.form_template_questions q join public.question_bank b on b.id=q.question_id
       where q.template_id=f.template_id and b.category='isr_buds')
     and not exists(select from public.form_submissions s where s.template_id=f.template_id
       and s.child_id=e.child_id and s.class_id=f.class_id and s.session_date is null)
 loop
   perform private.inbox_notice(target.parent_id,'parent','waiver_required',
     concat_ws(':',target.class_id,target.child_id,target.template_id),target.class_id,target.child_id,
     jsonb_build_object('template_id',target.template_id));
 end loop;
 return new;
exception when others then
 raise warning 'Required form notification unavailable (%)',sqlstate;
 return new;
end $$;
drop trigger if exists required_form_inbox on public.class_forms;
create constraint trigger required_form_inbox after insert or update on public.class_forms
 deferrable initially deferred for each row execute function private.required_form_inbox();
drop trigger if exists enrollment_form_inbox on public.child_instructor_relationships;
create constraint trigger enrollment_form_inbox after insert or update on public.child_instructor_relationships
 deferrable initially deferred for each row execute function private.required_form_inbox();

-- Acknowledging a schedule change in either view clears its other unread indicator.
create or replace function private.sync_schedule_read() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='notifications' then
   update public.schedule_change_notifications set read_at=now()
     where id=(new.metadata->>'schedule_id')::uuid and parent_id=new.user_id and read_at is null;
 else
   update public.notifications set is_read=true where user_id=new.parent_id and not is_read
     and metadata->>'schedule_id'=new.id::text;
 end if;
 return new;
exception when others then
 raise warning 'Schedule read sync unavailable (%)',sqlstate;
 return new;
end $$;
drop trigger if exists sync_schedule_read on public.notifications;
create trigger sync_schedule_read after update of is_read on public.notifications for each row
 when (new.is_read and not old.is_read and new.metadata ? 'schedule_id') execute function private.sync_schedule_read();
drop trigger if exists sync_schedule_read on public.schedule_change_notifications;
create trigger sync_schedule_read after update of read_at on public.schedule_change_notifications for each row
 when (old.read_at is null and new.read_at is not null) execute function private.sync_schedule_read();
commit;
