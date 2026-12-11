# Post-migration schema and query cleanup — 2026-12-11

## Scope and decision context

Compared all `docs/sql/*.sql` migration files, the connected `swim form app` public schema, `src/lib/api/` queries, `src/types/`, the hosted seed, and local Dec 10 walkthrough transcripts. The existing database audit in `DATABASE_SCHEMA_AUDIT_2026-12-11.md` inventories the API modules and migration dependencies. The connected Supabase Dashboard calls this branch `main PRODUCTION`; no local database is configured.

The dated decisions in `docs/DECISIONS.md` distinguish Courses from Sessions and distinguish Course installment **guidance** (`classes.payment_schedule`) from issued student/Session billing obligations (`billing_plans` and `payment_obligations`). The local transcript mentions saved locations, pool photos, and invoice design but does not authorize an automatic Course-to-location relationship or provider transaction workflow.

## Cleanup plan presented before mutation

| Item | Evidence and risk | Change |
| --- | --- | --- |
| Remove legacy location coordinates | Live `instructor_locations.latitude` and `longitude` were null in all 2 rows; the app, seed, and migration 30 use `lat`/`lng`. No public view or SQL function references the old names. A guarded migration refuses to drop non-null values in a different environment. | `docs/sql/37-location-and-assignment-cleanup.sql` |
| Remove covered `class_id` assignment index | `class_slot_assignments_class_id_idx` had 0 observed scans. The retained unique `(class_id, child_id, day_of_week)` and occupancy `(class_id, day_of_week, slot_start_time)` indexes both support leading `class_id` lookups. The separate `child_id` index stays. | Migration 37 |
| Consolidate Course read/write shapes | `fetchInstructorCourse` and `fetchInstructorCourses` repeated the same SELECT list; Course create/update repeated the same RPC parameters. Their shared field/parameter shapes can now be checked in one place. | `src/lib/api/courses.ts` |
| Align relationship type | The live relationship has nullable `class_id uuid` and `slot_start_time time`; the shared type omitted both while slot queries use them. | `src/types/database.ts` |
| Keep intentional snapshots and parallel workflows | `classes.course_type_name` preserves a Course label after a saved type is removed; `classes.location` remains text until a Course-to-location model is approved; relationship `slot_start_time` remains a legacy fallback while weekday assignments own current placements. Course `payment_schedule` does not create invoices or receipts. Dropping or merging these would change behavior. | No schema change |

## Other findings retained for separate work

- All current public application tables have RLS enabled. The live Supabase security advisor reports 34 anonymous-callable and 73 authenticated-callable `SECURITY DEFINER` functions. Some are intentionally public (such as code lookup), while helper access may depend on RLS; changing their grants requires a function-by-function access audit and role-level checks. See [Supabase's linter guidance](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable). This cleanup does not alter those grants.
- The project migration history begins at 24; original schema objects from 01–23 exist without migration-history entries. They were not replayed because older scripts could overwrite slot-aware functions.
- `course_types` needs its `(id, instructor_id)` unique constraint for the composite owner foreign key on `classes`, despite `id` being a primary key. The Course type-name synchronization trigger retains the display snapshot.
- `class_schedule_exceptions` and `schedule_change_notifications` have different roles: the former is the schedule source, while the latter is a parent-visible event record with read/push state. No consolidation is safe without changing notification history.
- Form submissions retain answer/legal/signature snapshots, and payment obligations/records retain amounts and issue history. These are historical records, not duplicate current settings.

## Verification

Migration 37 was applied as Supabase version `20261211132345`. Live schema reads show only `lat` and `lng`, both `double precision`; the redundant index is gone while the unique, occupancy, and `child_id` indexes remain. The two seeded Courses still have type links and installment guidance, both saved locations retain coordinates, and the daily BUDS submission remains. Course create/update RPC signatures still match the API payload helper. `npm run build` passed; `npm run lint` exited successfully with pre-existing warnings. The hosted seed still writes `lat`/`lng` and can be rerun without requiring the removed objects.

The database migration is live. The local client refactor is not deployed by a database migration; it remains part of the next client release.
