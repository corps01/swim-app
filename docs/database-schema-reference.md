# Database Schema Reference

> Reference only — not meant to be run. To change the database, add a numbered script under `docs/sql/` (see `docs/sql/README.md`).

## Sources and how to use this file

- **Live columns** (names, types, defaults, nullability) come from a Supabase table export taken 2026-11-01 (19 tables, 134 columns, 36 foreign keys); this export predates local migrations 17–20 and is not current deployment evidence. Intended schema changes are described by `docs/sql/01`–`20`.
- **Constraints, unique rules, delete behavior, triggers, functions, row-level security, and storage** come from the migrations in `docs/sql/`. The table export omitted these (it shows at most one CHECK per column and no unique indexes), so they are taken from the repo SQL. If the live database ever disagrees, the migration file named in each table's **Created by** line is the intended definition — run [Verifying the live database](#verifying-the-live-database) to check.
- **Base tables:** `profiles`, `children`, `parent_child_relationships`, and `child_instructor_relationships` existed before the numbered scripts and are not created by any file in this repo. Their definitions here come from the table export only; later scripts add columns, indexes, and policies to them.
- All 19 tables are in `public`. `auth.users` is Supabase Auth's table; only its `id` is referenced.
- `Nullable: Yes` means the column has no `NOT NULL`. `—` in the Default column means no default.
- Last reconciled against the live table export: 2026-11-01. Local intended definitions include migrations 17–20; production application is unverified.

### Live database status

| Date | Change | Confirmed |
| --- | --- | --- |
| 2026-11-01 | Ran `13-enrollment-unique-fix.sql`. A legacy unique rule on `child_instructor_relationships` (one class per instructor) had survived `02` under an unexpected name and blocked enrolling a swimmer in a second class with the same instructor ("Child is already enrolled in this class"). | `cir_child_class_unique` is now the only unique rule on the table; second-class enrollment works. |
| 2026-11-01 | Verbal deck clearance removed from the app; parents must always sign the daily check-in. `14-remove-deck-overrides.sql` drops `buds_deck_overrides`. | **Not yet run.** Until it is, the table still exists but nothing reads or writes it. |
| 2026-11-01 | Added `15-instructor-class-roster.sql` (policy `cir_insert_instructor`) for **Assign child** on `/instructor/classes/:id/manage`. | **Not yet run.** Until it is, assigning shows a message pointing to the script; removing swimmers already works. |
| 2026-11-01 | Added `16-time-slot-invites.sql` (`class_slot_open_days`, `claim_class_slot`) for time slot QR codes and links. | **Not yet run.** Until it is, slot links behave like plain class invites (the parent joins without a lesson time). |

### Conventions every query should follow

- **Weekdays are ISO numbers: 1 = Monday … 7 = Sunday** (`EXTRACT(ISODOW FROM date)`), in both `class_schedule_rules.day_of_week` (`smallint`) and `class_slot_assignments.day_of_week` (`integer`).
- **Pool time zone:** `classes.timezone` is an IANA name (validated against `pg_timezone_names`). All `time` columns and `session_date` / `exception_date` values are pool-local, not UTC and not the device's time zone.
- **Roles are not enforced by foreign keys.** `parent_id`, `instructor_id`, `signed_by`, and `marked_by` all reference `profiles.id`; the role check happens in row-level security and SQL functions, not in the column constraint.
- **Writes that need several tables go through SQL functions**, not direct inserts: creating/updating classes and schedules, creating a child, saving form templates, and assigning lesson slots. See [Functions called by the app](#functions-called-by-the-app).

## Table index

| Table | Description | Created by |
| --- | --- | --- |
| [`public.profiles`](#publicprofiles) | One row per Supabase Auth user, with role `parent` or `instructor` | base table |
| [`public.children`](#publicchildren) | Swimmers | base table |
| [`public.parent_child_relationships`](#publicparent_child_relationships) | Links parents to their swimmers | base table |
| [`public.child_instructor_relationships`](#publicchild_instructor_relationships) | Enrollments: a swimmer in an instructor's class | base table; `02`, `12` |
| [`public.classes`](#publicclasses) | Instructor classes with invite code, pool time zone, and lesson slot length | `02`; `03`, `12` |
| [`public.class_schedule_rules`](#publicclass_schedule_rules) | Weekly meeting times per weekday within a season | `03` |
| [`public.class_schedule_exceptions`](#publicclass_schedule_exceptions) | One-day cancellations or time changes | `03` |
| [`public.progress_logs`](#publicprogress_logs) | Instructor notes and photos about a swimmer | `05` |
| [`public.progress_log_cheers`](#publicprogress_log_cheers) | A parent's "cheer" on a progress log | `06` |
| [`public.question_bank`](#publicquestion_bank) | Reusable questions (system-seeded or instructor-written) | `07`; `10` seeds more |
| [`public.form_templates`](#publicform_templates) | Instructor questionnaires and waivers | `07` |
| [`public.form_template_questions`](#publicform_template_questions) | Ordered questions on a template | `07` |
| [`public.class_forms`](#publicclass_forms) | Templates assigned to a class | `07` |
| [`public.form_submissions`](#publicform_submissions) | Signed answers: seasonal waivers and daily BUDS check-ins | `07`; `10`; `21` |
| [`public.notification_preferences`](#publicnotification_preferences) | Per-user reminder settings | `08` |
| [`public.form_reminders_log`](#publicform_reminders_log) | Push reminders sent by the `send-form-reminders` edge function | `09` |
| [`public.buds_deck_overrides`](#publicbuds_deck_overrides) | **Retired** — former verbal deck clearances; unused by the app | `10`; dropped by `14` |
| [`public.attendance_logs`](#publicattendance_logs) | Present/absent marks from the deck | `11` |
| [`public.class_slot_assignments`](#publicclass_slot_assignments) | A swimmer's lesson slot on a given weekday | `12` |

### Added by migrations 62 to 70 (local)

These tables have RLS and no direct client access unless noted. The app reads them through functions. Columns are in the migration files.

| Table | Holds |
| --- | --- |
| `private.location_access` | Gate codes, entry instructions and release hours |
| `session_requests`, `session_request_items` | Family and instructor schedule requests |
| `session_places` | Single bookings (`added`) and absences (`removed`) for one date |
| `session_moves`, `session_history` | Moved Sessions and what changed |
| `private.past_sessions`, `private.kept_courses` | Past Sessions as they happened |
| `course_policies` | Numbered policy versions, pinned to bookings |
| `session_outcomes`, `billing_adjustments` | Cancellations, no-shows and their credit, fee or refund |
| `session_completions` | Sessions marked complete |
| `message_templates`, `message_settings`, `notification_kind_preferences`, `announcements` | Wording, reminder switches, choices and announcements |

## Foreign keys and delete behavior

Each line reads *referencing column → referenced key* and what happens when the referenced row is deleted. `CASCADE` deletes the referencing rows, `RESTRICT` blocks the delete, `SET NULL` clears the column. *Not in repo* means the base-table export showed no delete action and no repo script defines one, so assume Postgres's default (`NO ACTION`, which also blocks the delete).

```text
profiles.id                          -> auth.users.id               not in repo
parent_child_relationships.parent_id -> profiles.id                 not in repo
parent_child_relationships.child_id  -> children.id                 not in repo
child_instructor_relationships.child_id      -> children.id         not in repo
child_instructor_relationships.instructor_id -> profiles.id         not in repo
child_instructor_relationships.class_id      -> classes.id          RESTRICT   [optional]
classes.instructor_id                -> profiles.id                 RESTRICT
class_schedule_rules.class_id        -> classes.id                  CASCADE
class_schedule_exceptions.class_id   -> classes.id                  CASCADE
progress_logs.child_id               -> children.id                 CASCADE
progress_logs.instructor_id          -> profiles.id                 CASCADE
progress_logs.class_id               -> classes.id                  SET NULL   [optional]
progress_log_cheers.progress_log_id  -> progress_logs.id            CASCADE
progress_log_cheers.parent_id        -> profiles.id                 CASCADE
question_bank.instructor_id          -> profiles.id                 CASCADE    [optional; NULL = system question]
form_templates.instructor_id         -> profiles.id                 CASCADE
form_template_questions.template_id  -> form_templates.id           CASCADE
form_template_questions.question_id  -> question_bank.id            RESTRICT
class_forms.class_id                 -> classes.id                  CASCADE
class_forms.template_id              -> form_templates.id           CASCADE
form_submissions.child_id            -> children.id                 CASCADE
form_submissions.class_id            -> classes.id                  CASCADE
form_submissions.template_id         -> form_templates.id           RESTRICT
form_submissions.signed_by           -> profiles.id                 RESTRICT
notification_preferences.user_id     -> profiles.id                 CASCADE
form_reminders_log.user_id           -> profiles.id                 CASCADE
form_reminders_log.child_id          -> children.id                 CASCADE
form_reminders_log.class_id          -> classes.id                  CASCADE
buds_deck_overrides.child_id         -> children.id                 CASCADE    [retired; dropped by 14]
buds_deck_overrides.class_id         -> classes.id                  CASCADE    [retired; dropped by 14]
buds_deck_overrides.deck_override_by -> profiles.id                 RESTRICT   [retired; dropped by 14]
attendance_logs.class_id             -> classes.id                  CASCADE
attendance_logs.child_id             -> children.id                 CASCADE
attendance_logs.marked_by            -> profiles.id                 NO ACTION
class_slot_assignments.class_id      -> classes.id                  CASCADE
class_slot_assignments.child_id      -> children.id                 CASCADE
```

What this means in practice:

- **A class can't be deleted while any enrollment points at it** (`child_instructor_relationships.class_id` is `RESTRICT`). Remove its enrollments first; schedules, forms, submissions, attendance, overrides, slots, and reminders then cascade away. Progress logs survive with `class_id` cleared.
- **An instructor's profile can't be deleted while they own classes** or a signature (or, until `14` runs, a recorded deck override).
- **A template can't be deleted once anyone has signed it**, and a bank question can't be deleted while a template uses it. Deactivate with `form_templates.is_active = false` instead.

## Unique rules

Primary keys aside, these combinations are unique. The app depends on them (upserts, "already enrolled" / "already signed" handling on error `23505`).

| Table | Unique on | Name | Notes |
| --- | --- | --- | --- |
| `classes` | `class_code` | `classes_class_code_unique` (index) | |
| `child_instructor_relationships` | `child_id, class_id` | `cir_child_class_unique` (index) | Only where `class_id IS NOT NULL`. The legacy one-class-per-instructor rule is gone (`13`, confirmed live 2026-11-01), so a swimmer can be in several of one instructor's classes. |
| `class_schedule_exceptions` | `class_id, exception_date` | `class_schedule_exceptions_unique_date` | |
| `progress_log_cheers` | `progress_log_id, parent_id` | `progress_log_cheers_one_per_parent` | |
| `form_template_questions` | `template_id, question_id` | `form_template_questions_unique` | |
| `class_forms` | `class_id, template_id` | `class_forms_unique` | |
| `form_submissions` | `child_id, class_id, template_id` | `form_submissions_one_enrollment` (index) | Only where `session_date IS NULL` (seasonal waivers). |
| `form_submissions` | `child_id, class_id, template_id, session_date` | `form_submissions_one_session_day` (index) | Only where `session_date IS NOT NULL` (daily BUDS). |
| `form_reminders_log` | `user_id, child_id, class_id, session_date` | `form_reminders_log_once_per_session` | |
| `buds_deck_overrides` | `child_id, class_id, session_date` | `buds_deck_overrides_one_per_day` | Retired; dropped by `14`. |
| `attendance_logs` | `class_id, child_id, session_date` | `attendance_logs_one_per_day` | Target of the app's upsert. |
| `class_slot_assignments` | `class_id, day_of_week, slot_start_time` | `class_slot_assignments_cell_unique` (index) | One swimmer per slot. |
| `class_slot_assignments` | `class_id, child_id, day_of_week` | `class_slot_assignments_child_day_unique` (index) | One slot per swimmer per weekday. |

`parent_child_relationships` has no unique rule in the repo.

## Table definitions

### public.profiles

One row per Supabase Auth user. Created automatically by the `on_auth_user_created` trigger from sign-up metadata (`role`, `full_name`). A user has exactly one role.

**Created by:** base table. `09` adds `onesignal_player_id`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | — | PK; FK `auth.users.id` |
| `role` | `character varying` | No | — | CHECK `role IN ('instructor', 'parent')` |
| `full_name` | `text` | No | — | — |
| `phone` | `text` | Yes | — | — |
| `created_at` | `timestamp with time zone` | Yes | `now()` | — |
| `onesignal_player_id` | `text` | Yes | — | OneSignal push subscription ID for the user's latest device |

Migration 22 limits client access to `profiles.payment_methods` to the payment RPCs. The read RPC returns all methods to their owner and only methods shown to parents to other signed-in callers.

### public.children

Swimmers. Parents create them through `create_child_for_parent`, which also inserts the parent link.

**Created by:** base table.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `first_name` | `text` | No | — | — |
| `last_name` | `text` | No | — | — |
| `date_of_birth` | `date` | No | — | Calendar date; never convert through UTC |
| `notes` | `text` | Yes | — | Medical notes; any non-blank value shows as a medical flag to instructors |
| `created_at` | `timestamp with time zone` | Yes | `now()` | — |

### public.parent_child_relationships

Links a parent profile to a swimmer.

**Created by:** base table.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `parent_id` | `uuid` | No | — | FK `profiles.id` |
| `child_id` | `uuid` | No | — | FK `children.id` |
| `relationship` | `text` | Yes | — | The app writes `'parent'` |
| `created_at` | `timestamp with time zone` | Yes | `now()` | — |

### public.child_instructor_relationships

Enrollments: a swimmer in an instructor's class — one row per swimmer per class, and a swimmer may be in several classes with the same instructor. Parents join with a class code; leaving a class deletes the row. If the insert hits a unique rule other than `cir_child_class_unique`, the app tells the parent to run `13`.

**Created by:** base table. `02` adds `class_id` and the unique rule; `12` adds `slot_start_time` and its protection trigger; `13` removes legacy unique rules.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `child_id` | `uuid` | No | — | FK `children.id` |
| `instructor_id` | `uuid` | No | — | FK `profiles.id`; must own `class_id` (enforced by policy) |
| `status` | `character varying` | Yes | `'active'` | CHECK `status IN ('active', 'inactive', 'pending')` |
| `created_at` | `timestamp with time zone` | Yes | `now()` | — |
| `class_id` | `uuid` | Yes | — | FK `classes.id` ON DELETE RESTRICT; unique with `child_id` |
| `slot_start_time` | `time without time zone` | Yes | — | Legacy single slot (pool-local). Set by `assign_class_slot` to the child's earliest slot; `class_slot_assignments` is the source of truth. Only the class's instructor may change it (trigger `cir_protect_slot_assignment`). |

### public.classes

An instructor's class. `schedule_details` is a summary string rebuilt by the database whenever the schedule changes.

**Created by:** `02-classes.sql`. `03` adds `timezone`; `12` adds `slot_interval_minutes`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `instructor_id` | `uuid` | No | — | FK `profiles.id` ON DELETE RESTRICT |
| `name` | `text` | No | — | — |
| `location` | `text` | Yes | — | Pool name/address |
| `schedule_details` | `text` | Yes | — | Generated summary; don't write directly |
| `class_code` | `text` | No | — | 6 characters, uppercase, unique. Generated by the database without look-alike characters. |
| `max_capacity` | `integer` | Yes | — | No range check |
| `created_at` | `timestamp with time zone` | No | `now()` | — |
| `timezone` | `text` | No | — | Pool IANA time zone, e.g. `America/Denver` |
| `slot_interval_minutes` | `integer` | Yes | — | Lesson slot length; `NULL` means the whole block is one lesson |

CHECK constraints:

- `classes_class_code_format`: `char_length(class_code) = 6`
- `classes_class_code_upper`: `class_code = upper(class_code)`
- `classes_timezone_not_empty`: `char_length(btrim(timezone)) > 0`
- `classes_timezone_valid`: `public.is_valid_iana_timezone(timezone)`
- `classes_slot_interval_minutes_valid`: `slot_interval_minutes IS NULL OR slot_interval_minutes IN (5, 10, 15, 20, 30)`

### public.class_schedule_rules

Weekly meeting times: one row per weekday the class meets, valid between `effective_from` and `effective_until` (the season). Written only through `create_class_with_schedule` / `update_class_with_schedule`, which replace all rows for the class.

**Created by:** `03-schedules.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `day_of_week` | `smallint` | No | — | ISO weekday, 1 = Monday |
| `start_time` | `time without time zone` | No | — | Pool-local |
| `end_time` | `time without time zone` | No | — | Pool-local |
| `location_detail` | `text` | Yes | — | e.g. lane |
| `effective_from` | `date` | No | `CURRENT_DATE` | Season start |
| `effective_until` | `date` | Yes | — | Season end; `NULL` = open-ended |
| `created_at` | `timestamp with time zone` | No | `now()` | — |

CHECK constraints:

- `class_schedule_rules_dow`: `day_of_week BETWEEN 1 AND 7`
- `class_schedule_rules_time_order`: `end_time > start_time`
- `class_schedule_rules_effective_range`: `effective_until IS NULL OR effective_until >= effective_from`

### public.class_schedule_exceptions

One-day changes to the weekly schedule: a cancellation, or a different start/end time.

**Created by:** `03-schedules.sql`. The app reads this table but has no screen that writes it yet.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `exception_date` | `date` | No | — | Pool-local; unique per class |
| `is_cancelled` | `boolean` | No | `true` | — |
| `override_start_time` | `time without time zone` | Yes | — | Pool-local |
| `override_end_time` | `time without time zone` | Yes | — | Pool-local |
| `note` | `text` | Yes | — | — |
| `created_at` | `timestamp with time zone` | No | `now()` | — |

CHECK constraints:

- `class_schedule_exceptions_override_times`: both override times are `NULL`, or both are set and `override_end_time > override_start_time`

### public.progress_logs

An instructor's note and/or photo about a swimmer, shown in the parent's activity feed.

**Created by:** `05-progress-logs.sql`; multi-photo URLs and constraints are added by `20-progress-log-photos.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `child_id` | `uuid` | No | — | FK `children.id` ON DELETE CASCADE |
| `instructor_id` | `uuid` | No | — | FK `profiles.id` ON DELETE CASCADE |
| `class_id` | `uuid` | Yes | — | FK `classes.id` ON DELETE SET NULL |
| `photo_url` | `text` | Yes | — | Private object path or legacy URL resolved through authenticated downloads |
| `photo_urls` | `text[]` | No | `'{}'` | Up to five public URLs; migration 20 backfills existing `photo_url` values |
| `note` | `text` | Yes | — | — |
| `created_at` | `timestamp with time zone` | No | `now()` | — |

CHECK constraints:

- `progress_logs_note_or_photo_required`: requires at least one legacy/new photo URL or a nonblank note
- `progress_logs_photo_urls_max_five`: at most five photo URLs per log

### public.progress_log_cheers

A parent's "cheer" (like) on a progress log. One per parent per log.

**Created by:** `06-progress-cheers.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `progress_log_id` | `uuid` | No | — | FK `progress_logs.id` ON DELETE CASCADE |
| `parent_id` | `uuid` | No | — | FK `profiles.id` ON DELETE CASCADE |
| `created_at` | `timestamp with time zone` | No | `now()` | — |

### public.question_bank

Reusable questions. Rows with `instructor_id IS NULL` are system questions seeded with fixed IDs: 4 general questions (categories `medical`, `emergency`, `release`, `legal`) and 23 ISR Daily BUDS questions (category `isr_buds`, `bank_order` 1–23; 1–18 from `07`, 19–23 fitness questions from `10`). A template that includes any `isr_buds` question is a daily check-in.

**Created by:** `07-questionnaire-engine.sql`; `10` seeds the fitness questions.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `instructor_id` | `uuid` | Yes | — | FK `profiles.id` ON DELETE CASCADE; `NULL` = system question |
| `category` | `text` | No | — | Free text; see list above |
| `question_text` | `text` | No | — | CHECK `btrim(question_text) <> ''` |
| `input_type` | `text` | No | — | CHECK `input_type IN ('text', 'textarea', 'yes_no', 'select')` |
| `options` | `jsonb` | Yes | — | For `select`: JSON array of strings, e.g. `["More", "Normal", "Less"]`. Otherwise `NULL`. |
| `created_at` | `timestamp with time zone` | No | `now()` | — |
| `bank_order` | `integer` | Yes | — | Display order within the category; BUDS sections are keyed off it |
| `required_by_default` | `boolean` | No | `true` | — |

Named CHECKs: `question_bank_text_not_blank`, `question_bank_input_type_check`.

### public.form_templates

An instructor's questionnaire or waiver. Saved only through `save_form_template`.

**Created by:** `07-questionnaire-engine.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `instructor_id` | `uuid` | No | — | FK `profiles.id` ON DELETE CASCADE |
| `title` | `text` | No | — | CHECK `btrim(title) <> ''` (`form_templates_title_not_blank`) |
| `description` | `text` | Yes | — | — |
| `is_active` | `boolean` | No | `true` | Inactive templates are hidden from parents |
| `created_at` | `timestamp with time zone` | No | `now()` | — |

### public.form_template_questions

The ordered questions on a template.

**Created by:** `07-questionnaire-engine.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `template_id` | `uuid` | No | — | FK `form_templates.id` ON DELETE CASCADE |
| `question_id` | `uuid` | No | — | FK `question_bank.id` ON DELETE RESTRICT |
| `sort_order` | `integer` | No | `0` | — |
| `is_required` | `boolean` | No | `true` | — |

### public.class_forms

Templates assigned to a class.

**Created by:** `07-questionnaire-engine.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `template_id` | `uuid` | No | — | FK `form_templates.id` ON DELETE CASCADE |
| `is_mandatory_for_enrollment` | `boolean` | No | `false` | Shown to parents as "Required" |

### public.form_submissions

A parent's signed answers. Two kinds share this table:

- **Seasonal waiver / questionnaire:** `session_date IS NULL`; one per child, class, and template.
- **Daily BUDS check-in:** `session_date` = the pool-local lesson day; one per child, class, template, and day. Signing again the same day updates the row.

**Created by:** `07-questionnaire-engine.sql`; `10` adds `session_date` and replaces the original unique rule with the two partial ones.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `child_id` | `uuid` | No | — | FK `children.id` ON DELETE CASCADE |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `template_id` | `uuid` | No | — | FK `form_templates.id` ON DELETE RESTRICT |
| `signed_by` | `uuid` | No | — | FK `profiles.id` ON DELETE RESTRICT; the signing parent |
| `answers_json` | `jsonb` | No | `'{}'::jsonb` | Frozen answers — see [JSON formats](#json-formats) |
| `legal_text_snapshot` | `text` | Yes | — | Agreement text shown at signing |
| `signature_data_url` | `text` | Yes | — | PNG data URL (`data:image/png;base64,…`) from the signature pad |
| `signed_at` | `timestamp with time zone` | No | `now()` | — |
| `session_date` | `date` | Yes | — | Pool-local lesson day for daily BUDS; `NULL` for waivers |

### public.notification_preferences

Per-user reminder settings. A default row is created for every profile by trigger.

**Created by:** `08-notification-preferences.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `user_id` | `uuid` | No | — | PK; FK `profiles.id` ON DELETE CASCADE |
| `notify_before_hours` | `integer` | No | `2` | CHECK `IN (1, 2, 4, 24)` (`notification_preferences_hours_check`) |
| `push_notifications_enabled` | `boolean` | No | `true` | — |
| `daily_agenda_summary_enabled` | `boolean` | No | `false` | Toggle exists in Settings; nothing sends a summary yet |
| `reminder_frequency` | `text` | No | `'per_class'` | CHECK `IN ('per_class', 'daily_digest')` (`notification_preferences_frequency_check`) |
| `created_at` | `timestamp with time zone` | No | `now()` | — |
| `updated_at` | `timestamp with time zone` | No | `now()` | Set by trigger on update |

### public.form_reminders_log

Push reminders sent by the `send-form-reminders` edge function (service role only). One row per user, child, class, and session day prevents duplicate pushes.

**Created by:** `09-push-reminders.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `user_id` | `uuid` | No | — | FK `profiles.id` ON DELETE CASCADE; the parent notified |
| `child_id` | `uuid` | No | — | FK `children.id` ON DELETE CASCADE |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `session_date` | `date` | No | — | Pool-local lesson day |
| `status` | `text` | No | `'pending'` | CHECK `IN ('pending', 'sent', 'failed')` (`form_reminders_log_status_check`) |
| `onesignal_player_id` | `text` | Yes | — | — |
| `onesignal_notification_id` | `text` | Yes | — | — |
| `error` | `text` | Yes | — | Up to 500 characters from the edge function |
| `created_at` | `timestamp with time zone` | No | `now()` | — |
| `updated_at` | `timestamp with time zone` | No | `now()` | Set by trigger on update |

### public.buds_deck_overrides

> **Retired (2026-11-01).** Verbal deck clearance no longer exists: parents must always sign the daily check-in, and the app no longer reads or writes this table. `14-remove-deck-overrides.sql` drops it (and its data). The definition below describes the table until that script runs.

Formerly: a verbal clearance an instructor gave on the pool deck when a swimmer's daily BUDS check-in was missing or on a meal hold.

**Created by:** `10-buds-fitness.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `child_id` | `uuid` | No | — | FK `children.id` ON DELETE CASCADE |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `session_date` | `date` | No | — | Pool-local lesson day |
| `deck_override_by` | `uuid` | No | — | FK `profiles.id` ON DELETE RESTRICT; the instructor |
| `created_at` | `timestamp with time zone` | No | `now()` | — |
| `deck_override_reason` | `text` | Yes | — | — |

### public.attendance_logs

Present/absent marks from the deck. No row means unmarked; setting a swimmer back to unmarked deletes the row.

**Created by:** `11-attendance.sql`.

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `child_id` | `uuid` | No | — | FK `children.id` ON DELETE CASCADE |
| `session_date` | `date` | No | — | Pool-local lesson day |
| `mark` | `text` | No | — | CHECK `mark IN ('present', 'absent')` |
| `marked_by` | `uuid` | No | — | FK `profiles.id` (no delete action); must be the signed-in instructor |
| `updated_at` | `timestamp with time zone` | No | `now()` | No trigger; the app sets it on every upsert |

### public.class_slot_assignments

A swimmer's lesson slot inside a class block on one weekday. A swimmer with any rows here attends **only** on those weekdays, at those times. Written only through `assign_class_slot`.

**Created by:** `12-class-slots.sql` (backfilled from `child_instructor_relationships.slot_start_time` × each schedule weekday).

| Column | SQL type | Nullable | Default | Constraints / references |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | PK |
| `class_id` | `uuid` | No | — | FK `classes.id` ON DELETE CASCADE |
| `child_id` | `uuid` | No | — | FK `children.id` ON DELETE CASCADE |
| `day_of_week` | `integer` | No | — | ISO weekday, 1 = Monday; CHECK `BETWEEN 1 AND 7` (`class_slot_assignments_dow`) |
| `slot_start_time` | `time without time zone` | No | — | Pool-local; slot ends at start + `classes.slot_interval_minutes` |
| `created_at` | `timestamp with time zone` | No | `now()` | — |

## JSON formats

**`form_submissions.answers_json`** is a JSON array of frozen answers, matched to questions by text (not ID) so later edits to the bank don't change signed records:

```json
[
  { "question_text": "Fever since the last lesson?", "input_type": "yes_no", "answer": "no" },
  { "question_text": "Was urine output more, normal, or less than usual in the hour after the last lesson?", "input_type": "select", "answer": "Normal" },
  { "question_text": "Time of last meal (pool local time)", "input_type": "text", "answer": "7:15 AM" }
]
```

- `yes_no` answers are `"yes"` or `"no"`; unanswered questions have `"answer": ""`.
- The column default `'{}'` is an object, not an array. Readers should treat anything that isn't an array as "no answers".

**`question_bank.options`** is a JSON array of strings for `select` questions. The app also tolerates objects with a `label` key.

## Triggers

| Trigger | On | When | Function | Script |
| --- | --- | --- | --- | --- |
| `on_auth_user_created` | `auth.users` | after insert | `handle_new_user()` — creates/updates the `profiles` row from sign-up metadata (defaults: role `parent`, name from email) | `01` |
| `profiles_create_notification_preferences` | `profiles` | after insert | `create_default_notification_preferences()` | `08` |
| `notification_preferences_touch_updated_at` | `notification_preferences` | before update | `touch_notification_preferences_updated_at()` | `08` |
| `form_reminders_log_touch_updated_at` | `form_reminders_log` | before update | `touch_form_reminders_log_updated_at()` | `09` |
| `cir_protect_slot_assignment` | `child_instructor_relationships` | before insert or update | `protect_cir_slot_assignment()` — only the class's instructor may set or change `slot_start_time` | `12` |

## Functions called by the app

| Function | Purpose | Script |
| --- | --- | --- |
| `create_child_for_parent(first_name, last_name, date_of_birth, notes)` | Inserts a child plus the parent link; parents only. Returns the child ID. | `01` |
| `get_class_by_code(code)` | Looks up a class by invite code for any signed-in user (parents can't read `classes` directly until enrolled). | `02` |
| `get_instructor_agenda(date)` | The instructor's sessions for a day as JSON, with swimmers, slot times, medical and form flags. Replaced in `12`. | `03`, `12` |
| `create_class_with_schedule(...)`, `update_class_with_schedule(...)` | Create/update a class and replace its schedule rules in one transaction. `update` can't clear `max_capacity` (it uses `coalesce`). | `04` |
| `save_form_template(...)` | Rewrites a template, its questions, and its class links in one transaction. | `07` |
| `assign_class_slot(class_id, child_id, day_of_week, slot_start)` | Assigns, moves, or clears (`slot_start = NULL`) one slot; bumps whoever held it. | `12` |
| `class_slot_open_days(class_code, slot_start)` | Weekdays where a time slot is still open (NULL for an unknown code). Lets a parent's enroll page show the lesson time from a slot link. | `16` |
| `claim_class_slot(class_code, child_id, slot_start)` | Parent side: places their enrolled swimmer in the slot on every open weekday; returns the days taken. Never bumps another swimmer. | `16` |

Policy helper functions (`auth_user_is_parent_of_child`, `auth_user_is_instructor_for_child`, `auth_user_owns_class`, and others in `01`, `03`, `07`) run with elevated rights so policies don't recurse. `is_valid_iana_timezone` (`03`) backs the `classes_timezone_valid` check.

**Re-running scripts:** each script is safe to re-run, but `12` replaces `get_instructor_agenda` (from `03`) and `apply_class_schedule_rules` (from `04`). Re-running `03` or `04` alone undoes slot handling until `12` is run again.

## Row-level security

Every table has row-level security enabled. Summary (the `CREATE POLICY` statements in `docs/sql/` are authoritative):

| Table | Parents | Instructors |
| --- | --- | --- |
| `profiles` | Own row (read, insert, update) | Own row; read parents of active roster |
| | All signed-in users can read every instructor profile. `anon` has a SELECT grant but no policy. | |
| `children` | Read/update linked children; insert only via `create_child_for_parent` | Read children linked in **any** status |
| `parent_child_relationships` | Read, insert, delete own links | Read links for children they actively teach |
| `child_instructor_relationships` | Read own children's; insert/update only with a `class_id` whose instructor matches; delete | Read, update, delete own rows; insert into own classes for swimmers already linked to them (`15`) |
| `classes` | Read classes their children are enrolled in | Full access to own classes |
| `class_schedule_rules`, `class_schedule_exceptions` | Read when enrolled | Full access when they own the class |
| `class_slot_assignments` | Read own children's rows | Full access when they own the class |
| `progress_logs` | Read own children's logs | Insert for actively linked children; read any linked child's; delete own |
| `progress_log_cheers` | Read; insert (own child, one per log); delete own | Read |
| `question_bank` | Read questions used by a form on their class | Read system and own; write own |
| `form_templates`, `form_template_questions` | Read templates on their classes | Full access to own |
| `class_forms` | Read when enrolled | Full access when they own class and template |
| `form_submissions` | Read own children's; insert as signer for the selected swimmer’s active or pending enrollment and an active assigned template; update daily signature fields under the same conditions | Read submissions for own classes |
| `notification_preferences` | Own row | Own row |
| `form_reminders_log` | Read own rows | Read own rows |
| | Writes only by the service role (edge function). | |
| `buds_deck_overrides` (retired) | No access | Read and insert for own classes |
| `attendance_logs` | No access | Full access for own classes; `marked_by` must be themselves |

## Storage

| Bucket | Public | Limit | Types | Path | Access |
| --- | --- | --- | --- | --- | --- |
| `progress-photos` | No (migration 50, posting instructor and linked parents) | 5 MB | JPEG, PNG, WebP | `{child_id}/{uuid}.jpg` | Instructors actively linked to the child upload and delete |

Created in `05-progress-logs.sql`.

## Verifying the live database

Run in the Supabase SQL editor and compare against this file:

```sql
-- CHECK and UNIQUE constraints
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid)
from pg_constraint
where connamespace = 'public'::regnamespace and contype in ('c', 'u')
order by 1, 2;

-- Unique indexes (partial ones included)
select indexrelid::regclass, pg_get_indexdef(indexrelid)
from pg_index i join pg_class c on c.oid = i.indrelid
where c.relnamespace = 'public'::regnamespace and i.indisunique and not i.indisprimary;

-- Foreign keys with delete behavior
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid)
from pg_constraint
where connamespace = 'public'::regnamespace and contype = 'f'
order by 1, 2;
```

Anything listed in this file but missing from the output means a script in `docs/sql/` hasn't been applied (or was re-run out of order).

## Navigation by feature

- **Accounts and families:** `profiles`, `children`, `parent_child_relationships`
- **Classes and scheduling:** `classes`, `class_schedule_rules`, `class_schedule_exceptions`, `child_instructor_relationships`, `class_slot_assignments`
- **Progress feed:** `progress_logs`, `progress_log_cheers`, storage bucket `progress-photos`
- **Forms and daily BUDS:** `question_bank`, `form_templates`, `form_template_questions`, `class_forms`, `form_submissions`
- **Deck:** `attendance_logs`
- **Notifications:** `notification_preferences`, `form_reminders_log`
