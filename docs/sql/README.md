# SplashPass — Supabase SQL

Run these scripts in the **Supabase Dashboard → SQL Editor** (one file per run, top to bottom).

## Prerequisites

Core tables must already exist in `public` (usually created when you first set up the project):

| Table | Purpose |
|-------|---------|
| `profiles` | Users (`id` = `auth.users.id`, `role`, `full_name`) |
| `children` | Swimmer records (no `parent_id`; use `parent_child_relationships`) |
| `parent_child_relationships` | `parent_id`, `child_id` |
| `child_instructor_relationships` | `child_id`, `instructor_id`, `status` |

If those tables are missing, create them in the Table Editor or from your original schema export before running script **01**.

## Run order

| Step | File | What it does |
|------|------|----------------|
| **1** | [`01-core-rls.sql`](./01-core-rls.sql) | GRANTs, auth helpers, `create_child_for_parent`, profile trigger, RLS on profiles / children / parent links / instructor links (read & update; **not** parent class enroll yet) |
| **2** | [`02-classes.sql`](./02-classes.sql) | `classes` table, `class_id` on enrollments, class RLS, `get_class_by_code`, parent **class** enroll policy. Script 03 drops the no-schedule `create_instructor_class` RPC. |
| **3** | [`03-schedules.sql`](./03-schedules.sql) | `classes.timezone`, `class_schedule_rules` / `class_schedule_exceptions`, `get_instructor_agenda`, class-scoped instructor helper |
| **4** | [`04-class-schedule-rpcs.sql`](./04-class-schedule-rpcs.sql) | `create_class_with_schedule`, `update_class_with_schedule`, transactional `schedule_details` formatting |
| **5** | [`05-progress-logs.sql`](./05-progress-logs.sql) | `progress_logs` table, RLS, `progress-photos` storage bucket |
| **6** | [`06-progress-cheers.sql`](./06-progress-cheers.sql) | Parent cheers on a progress log (one per parent) |
| **7** | [`07-questionnaire-engine.sql`](./07-questionnaire-engine.sql) | Question bank, form templates, class forms, parent submissions, and `save_form_template` |
| **8** | [`08-notification-preferences.sql`](./08-notification-preferences.sql) | Per-user notification preferences (`notify_before_hours`, push, daily summary, frequency) with own-row RLS and default rows for new profiles |
| **9** | [`09-push-reminders.sql`](./09-push-reminders.sql) | `profiles.onesignal_player_id` and `form_reminders_log` (`pending` / `sent` / `failed`) for the BUDS reminder Edge Function |
| **10** | [`10-buds-fitness.sql`](./10-buds-fitness.sql) | Daily BUDS `session_date`, parent update of that day's check-in, `buds_deck_overrides` (dropped again by 14), and fitness intake questions |
| **11** | [`11-attendance.sql`](./11-attendance.sql) | Deck attendance in `attendance_logs` (present / absent per swimmer, class, and day) |
| **12** | [`12-class-slots.sql`](./12-class-slots.sql) | Class `slot_interval_minutes`, per-child `slot_start_time`, `assign_class_slot`, agenda slot fields |
| **13** | [`13-enrollment-unique-fix.sql`](./13-enrollment-unique-fix.sql) | Drops any leftover unique rule on enrollments that blocks a swimmer from a second class with the same instructor; keeps one row per swimmer per class |
| **14** | [`14-remove-deck-overrides.sql`](./14-remove-deck-overrides.sql) | Drops `buds_deck_overrides`: no verbal deck clearance; parents must always sign the daily check-in. **Deletes past clearances.** |
| **15** | [`15-instructor-class-roster.sql`](./15-instructor-class-roster.sql) | Lets instructors add a swimmer already on their roster to another of their classes (policy `cir_insert_instructor`) |
| **16** | [`16-time-slot-invites.sql`](./16-time-slot-invites.sql) | Time slot invites: `class_slot_open_days` and `claim_class_slot` so a parent joining with a slot link takes that lesson time |

Scripts are **idempotent** (`CREATE OR REPLACE`, `DROP POLICY IF EXISTS`, `IF NOT EXISTS`). Safe to re-run after a partial failure.

**Do not** run script 01’s old copy that included class RPCs before the `classes` table exists — use only the files in this folder.

## After SQL

See [SUPABASE_SETUP.md](../SUPABASE_SETUP.md) for env vars, test accounts, and troubleshooting.

### Quick verification

```sql
-- Core
SELECT proname FROM pg_proc WHERE proname = 'create_child_for_parent';

-- Lesson slots (after step 12)
SELECT column_name FROM information_schema.columns
WHERE table_name = 'classes' AND column_name = 'slot_interval_minutes';
SELECT column_name FROM information_schema.columns
WHERE table_name = 'child_instructor_relationships' AND column_name = 'slot_start_time';
SELECT to_regclass('public.class_slot_assignments');
SELECT proname FROM pg_proc WHERE proname = 'assign_class_slot';

-- Classes (after step 2)
SELECT to_regclass('public.classes');
SELECT column_name FROM information_schema.columns
WHERE table_name = 'child_instructor_relationships' AND column_name = 'class_id';
SELECT proname FROM pg_proc WHERE proname = 'get_class_by_code';

-- Schedules (after step 3)
SELECT column_name FROM information_schema.columns
WHERE table_name = 'classes' AND column_name = 'timezone';
SELECT proname FROM pg_proc WHERE proname = 'get_instructor_agenda';

-- Class create (after step 4)
SELECT proname FROM pg_proc
WHERE proname IN ('create_class_with_schedule', 'update_class_with_schedule');

-- Forms (after step 7)
SELECT to_regclass('public.question_bank');
SELECT question_text, input_type FROM public.question_bank
WHERE instructor_id IS NULL
ORDER BY question_text;
-- ISR Daily BUDS bank: expect 23 rows after script 10 (18 interview + 5 fitness)
SELECT count(*) FROM public.question_bank WHERE category = 'isr_buds';
SELECT proname FROM pg_proc WHERE proname = 'save_form_template';

-- Example: Wednesday 4:00–4:45 PM for a class (ISODOW 3 = Wednesday)
-- INSERT INTO public.class_schedule_rules (class_id, day_of_week, start_time, end_time, location_detail)
-- VALUES ('<class-uuid>', 3, '16:00', '16:45', 'Lane 3');
```

## File map (this folder)

| File | Keep? |
|------|--------|
| `01-core-rls.sql` | Base app security & enrollment helpers |
| `02-classes.sql` | Class codes, instructor classes, class-based enrollment |
| `03-schedules.sql` | Structured schedules, pool timezone, instructor agenda RPC |
| `05-progress-logs.sql` | Instructor progress notes/photos for parents |
| `06-progress-cheers.sql` | Parent cheer on a progress update |
| `07-questionnaire-engine.sql` | Question bank, templates, class forms, submissions |
| `08-notification-preferences.sql` | Notification preferences with defaults and own-row RLS |
| `09-push-reminders.sql` | OneSignal subscription id and BUDS reminder dispatch log |
| `10-buds-fitness.sql` | Daily BUDS rows and fitness intake questions |
| `11-attendance.sql` | Instructor deck attendance synced per class day |
| `12-class-slots.sql` | Configurable lesson slots and instructor assignment RPC |
| `13-enrollment-unique-fix.sql` | One enrollment per swimmer per class (removes legacy one-class-per-instructor rule) |
| `14-remove-deck-overrides.sql` | Removes verbal deck clearance (`buds_deck_overrides`) |
| `15-instructor-class-roster.sql` | Instructor-created enrollments from the class manage page |
| `16-time-slot-invites.sql` | Time slot QR / link invites that place the swimmer in the slot |

Legacy files at `docs/supabase-*.sql` were removed; use this folder only.
