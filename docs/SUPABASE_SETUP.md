# Supabase setup checklist (parent + instructor)

Use project **swim form app** (or your own) with the same table names: `profiles`, `children`, `parent_child_relationships`, `child_instructor_relationships`, and (after step 2) `classes`.

## 1. Project settings

1. **Authentication → Providers → Email**: enable Email provider.
2. If **Confirm email** is ON (recommended for production), sign-up returns no session until the user clicks the link. The app handles this; the DB trigger still creates `profiles` on user insert.
3. Copy **Project URL** and **anon** key into `.env` (see `.env.example`). Use the project URL root only, not `/rest/v1`.

## 2. Run SQL (required once)

Open **SQL Editor** and run every script in [`sql/`](./sql/README.md) in order, one file per run:

| Step | File |
|------|------|
| 1 | [01-core-rls.sql](./sql/01-core-rls.sql) — GRANTs, helpers, `create_child_for_parent`, RLS on core tables |
| 2 | [02-classes.sql](./sql/02-classes.sql) — `classes`, `class_id`, class RPCs, class enrollment policy |
| 3 | [03-schedules.sql](./sql/03-schedules.sql) — pool time zone, weekly schedules, instructor agenda |
| 4 | [04-class-schedule-rpcs.sql](./sql/04-class-schedule-rpcs.sql) — create/update class with schedule |
| 5 | [05-progress-logs.sql](./sql/05-progress-logs.sql) — progress logs and the `progress-photos` bucket |
| 6 | [06-progress-cheers.sql](./sql/06-progress-cheers.sql) — parent cheers |
| 7 | [07-questionnaire-engine.sql](./sql/07-questionnaire-engine.sql) — question bank, templates, submissions |
| 8 | [08-notification-preferences.sql](./sql/08-notification-preferences.sql) — reminder settings |
| 9 | [09-push-reminders.sql](./sql/09-push-reminders.sql) — OneSignal ID and reminder log |
| 10 | [10-buds-fitness.sql](./sql/10-buds-fitness.sql) — daily BUDS check-ins and fitness questions |
| 11 | [11-attendance.sql](./sql/11-attendance.sql) — deck attendance |
| 12 | [12-class-slots.sql](./sql/12-class-slots.sql) — lesson slots |
| 13 | [13-enrollment-unique-fix.sql](./sql/13-enrollment-unique-fix.sql) — allows a swimmer in several classes with the same instructor |
| 14 | [14-remove-deck-overrides.sql](./sql/14-remove-deck-overrides.sql) — removes verbal deck clearance (drops `buds_deck_overrides`) |
| 15 | [15-instructor-class-roster.sql](./sql/15-instructor-class-roster.sql) — lets instructors add swimmers to their classes |
| 16 | [16-time-slot-invites.sql](./sql/16-time-slot-invites.sql) — time slot QR / link invites place the swimmer in that lesson time |

Every script is safe to re-run if something failed halfway. Re-running 03 or 04 on its own undoes slot handling; run 12 again afterwards.

## 3. Create accounts in the app

### Parent

1. Run `npm run dev`, open the app.
2. Choose **Parent** → **Create account** → name, email, password → submit.
3. If email confirmation is enabled: confirm via email, then **Sign in** as Parent.
4. You should land on the parent home (not stuck on login).

### Instructor

1. Choose **Instructor** → **Create account** → submit.
2. Confirm email if required, then **Sign in** as Instructor.
3. You should see the instructor dashboard.

Instructors create a **class** in the app and share the **6-character class code** (or invite link with `?invite=CODE`).

## 4. Verify in Supabase Dashboard

| Check | Where | Expected |
|-------|--------|----------|
| Auth user exists | Authentication → Users | Email confirmed (if required) |
| Profile row | Table Editor → `profiles` | Same `id` as auth user; `role` = `parent` or `instructor`; `full_name` set |
| Trigger | Database → Triggers on `auth.users` | `on_auth_user_created` → `handle_new_user` |
| Classes | Table Editor → `classes` | Row after instructor creates a class in the app |
| Parent enrollment | App: enroll with class code | Rows in `child_instructor_relationships` with `class_id` set |

### Quick SQL checks

```sql
select id, role, full_name from public.profiles where id = '<user-uuid>';

select to_regclass('public.classes');
select proname from pg_proc where proname in ('get_class_by_code', 'create_class_with_schedule');
```

## 5. Troubleshooting

| Symptom | Fix |
|---------|-----|
| Sign-in works in Auth but app shows profile error | Re-run [01-core-rls.sql](./sql/01-core-rls.sql); ensure `profiles` row exists |
| Sign-up succeeds then error immediately | Confirm email and sign in |
| Parent cannot enroll / permission denied | Re-run [01-core-rls.sql](./sql/01-core-rls.sql) and [02-classes.sql](./sql/02-classes.sql) for GRANTs and `cir_insert_parent` |
| RLS blocks `children` insert | Sign in as **parent**; use `create_child_for_parent` RPC (see 01-core-rls.sql) |
| "This swimmer is already in another class with this instructor, and an old database rule allows only one" | Run [13-enrollment-unique-fix.sql](./sql/13-enrollment-unique-fix.sql) |
| "Adding swimmers from the class page needs docs/sql/15…" | Run [15-instructor-class-roster.sql](./sql/15-instructor-class-roster.sql) |
| Class code not found | Run [02-classes.sql](./sql/02-classes.sql); instructor must create a class in the app |
| `column cir.class_id does not exist` | Run [02-classes.sql](./sql/02-classes.sql) in full (adds `class_id` before policies) |

## 6. Local build

```bash
npm install
npm run build
```
