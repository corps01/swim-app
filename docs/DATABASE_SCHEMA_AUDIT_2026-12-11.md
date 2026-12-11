# Database schema and migration audit — 2026-12-11

## Scope and live baseline

Reviewed `src/lib/api/`, `src/types/`, relevant hooks/pages/components, `supabase/functions/send-form-reminders`, all `docs/sql/*.sql`, the schema reference, the migration README, and the local Dec 10 walkthrough transcripts. The connected Supabase project is `swim form app` (`nczochnuyrrpvbihfhqx`, Postgres 17).

The live project had entries for migrations 24–28 and 32 before this audit. Its schema included location objects from local scripts 29–31 without corresponding migration-history entries. Those three idempotent scripts have now been applied to record them. Live migration history still has no entries for the original scripts 01–23; their schema objects are present, and they were not replayed or backfilled.

## Findings

### Missing columns and tables in the connected project

| Code path | Missing live SQL object | Local migration |
|---|---|---|
| `src/lib/api/courseWaitlist.ts`: `joinCourseWaitlist`, `fetchMyCourseWaitlist`, `leaveCourseWaitlist`, `acceptCourseWaitlistOffer`, `declineCourseWaitlistOffer`, `fetchCourseWaitlist`, `manageCourseWaitlist`, `fetchMyCourseBookings`, `cancelCourseBooking`, `fetchCourseWaitlistSettings`, `setCourseWaitlistEnabled`, `setCourseBookingRules`, `setCourseBookingStatus`; callers in `src/pages/parent/EnrollChild.tsx`, `ParentWaitlistsPage.tsx`, `ParentBookingsPage.tsx`, and `src/pages/instructor/CourseWaitlistPage.tsx` | `classes.booking_opens_at`, `booking_closes_at`, `cancellation_cutoff_hours`, `age_min`, `age_max`, `status`, `waitlist_enabled`; `profiles.preferred_locale`; `course_waitlist_entries`, `course_waitlist_audit`, `course_booking_outbox` | `docs/sql/33-course-waitlist.sql` |
| `src/lib/api/courses.ts`: `fetchInstructorCourse`, `fetchInstructorCourses`, `createInstructorCourse`, `updateInstructorCourseWithSchedule`; `src/lib/api/sessionDeck.ts`: `fetchSessionDeckCourse`; `src/lib/api/swimmers.ts`: course row parsing; `src/lib/api/courseTypes.ts`: `fetchCourseTypes`, `saveCourseType`, `deleteCourseType` | `classes.course_type_id`, `classes.course_type_name`, and `course_types` | `docs/sql/35-course-types.sql` |
| `src/lib/api/scheduleChangeNotifications.ts`: `fetchParentScheduleChangeNotifications`, `markScheduleChangeNotificationRead`; `supabase/functions/send-form-reminders/index.ts`: pending notice reads/updates and profile locale reads | `schedule_change_notifications`; its `day_of_week`, `event_type`, read/push status columns, indexes, parent policies and triggers; `profiles.preferred_locale` (also added by migration 33) | `docs/sql/34-schedule-change-notifications.sql`, plus locale column in 33 |
| `src/lib/api/forms.ts`: `fetchFormTemplate`, `saveFormTemplate`, `uploadFormLogo`, `fetchParentQuestionnaire`, and `saveFormTemplate` question upserts | `form_templates.logo_path`; `form_template_questions.display_label`, `placeholder_text`, `textarea_rows` | `docs/sql/36-form-builder-workspace.sql` |

**Current live failure:** `src/lib/api/courses.ts:resolveCourseByCode` invokes `get_class_by_code`. A read-only call against the live RPC failed with `column c.status does not exist`; the deployed function also references the not-yet-created waitlist table and booking fields. Therefore code-based course resolution/enrollment currently depends on migration 33. The local 32 script was already applied and its `get_class_by_code` definition is ahead of the live schema.

The payment schedule field is present live: `classes.payment_schedule jsonb`, with migration 32 in Supabase history. Its JSON shape matches `CoursePaymentSchedule` in `src/types/course.ts` and the parser/validator in `src/lib/api/courses.ts` and `src/lib/coursePaymentSchedule.ts`.

### Mismatched types and names

- `instructor_locations` uses canonical `lat`/`lng double precision`, matching `src/lib/api/instructorLocations.ts` and migration 30. The live table also contains unused `latitude`/`longitude` columns. No application query reads them; cleanup would require checking whether either contains data before dropping them.
- `ParentQuestionnaire` was missing the `logoPath` and `logoUrl` properties returned by `fetchParentQuestionnaire`. Added both nullable string fields to `src/types/questionnaire.ts`.
- No `classes.location_id` or equivalent relation exists in code or migrations. Reusable locations are saved independently and Course rows still store `classes.location` as text; there is no persisted link from a Course to an instructor location.
- Existing saved schedule exceptions use `class_schedule_exceptions.exception_date`, `is_cancelled`, `override_start_time`, `override_end_time`, and `note`; these names and date/time types match `courseSchedule.ts`, agenda/BUDS readers, and migrations 03/24. No mismatch found there.

### Missing RPCs, triggers, or RLS in live

These SQL objects are defined locally but absent live because their migrations remain unapplied:

- **Waitlist/booking (33):** the waitlist/booking RPC family, class capacity trigger replacement, enrollment/course change triggers, expiry/outbox routines, and RLS-protected waitlist/audit/outbox tables. Its `get_class_by_code` replacement supplies status/availability fields used by enrollment. `send-form-reminders` calls `course_waitlist_expire_offers`, `claim_course_booking_notifications`, and `finish_course_booking_notification`; these functions are missing live as well.
- **Schedule notices (34):** exception and recurring-slot notice triggers, plus parent-only read/mark-read policies. The client reads `classes(name)` and `children(first_name,last_name)` through the notice foreign keys.
- **Course types (35):** owner-scoped CRUD policies, the composite owner foreign key, type-name synchronization trigger, and `create_class_with_course_type` / `update_class_with_course_type` RPCs. Both RPCs and `get_class_by_code` use the migration-32 payment function and waitlist tables, so 35 must follow 33.
- **Form workspace (36):** existing form-table RLS policies cover the new fields; migration 36 adds validation constraints and columns. Instructor form logos use the existing private `instructor-branding` bucket and path policies.

The remaining API modules were cross-checked to their SQL objects: attendance, children/enrollment, course schedule/slots, BUDS/forms, billing/receipts, profiles/payment methods, branding, public instructor pages, notifications, progress logs/cheers, swimmer rosters, and session deck/calendar. Their queried columns and current RPC contracts are represented in migrations or the existing prerequisite schema. No additional missing live objects were found in those paths during this audit.

### Recently discussed features not yet represented as implemented schema

- The Dec 10 transcript discusses collecting a parent's home address and asking how the family found the instructor (about 00:08:03). There is no corresponding profile/child query or signup field in the current app, so no schema-only columns were added.
- The same transcript discusses choosing saved locations while creating a Course (about 00:27:53). Location records, coordinates and photos are implemented, but no Course-to-location foreign key is present or queried. A `location_id` migration should follow an explicit implementation decision rather than sit unused.
- Payment installments are represented by migration 32 and remain manual guidance; no obligation/charge workflow is inferred from that JSON field.
- Dated Session overrides already have storage and API support. Parent notices are now represented by migration 34 but are not yet present in the live schema.

## API inventory reviewed

`src/lib/api` modules and their exported DB-facing functions/objects:

| Module | Functions reviewed | Tables / RPCs / storage |
|---|---|---|
| `auth.ts` | `getAuthUser`, `signIn`, `signUp`, `signOut`, `subscribeToAuthChanges`, `requestPasswordReset`, `changePassword`, `hasAuthenticatedSession` | Supabase Auth; profile provisioning is through profile helpers |
| `profile.ts`, `children.ts` | profile CRUD/phone/payment methods; `createChildForParent`, `updateChildForParent` | `profiles`, `classes`, `children`; `get_payment_methods`, `update_payment_methods`, `create_child_for_parent` |
| `swimmers.ts`, `instructorSwimmers.ts`, `instructorStudent.ts`, `sessionDeck.ts` | parent/instructor rosters, student details, session deck, course metadata and DOB | `parent_child_relationships`, `child_instructor_relationships`, `children`, `profiles`, `classes`, form and progress tables |
| `courses.ts`, `courseRoster.ts`, `enrollment.ts` | resolve/fetch/create/update courses, assign/remove enrollment, invite enrollment | `classes`, `child_instructor_relationships`; `get_class_by_code`, `create_class_with_course_type`, `update_class_with_course_type`, `enroll_with_slot`, `retire_course_enrollment` |
| `courseSchedule.ts`, `courseSlots.ts`, `instructorCalendar.ts`, `agenda.ts` | recurring rules, exceptions, assignments, calendar and agenda | `class_schedule_rules`, `class_schedule_exceptions`, `class_slot_assignments`, `child_instructor_relationships`; `assign_class_slot`, `claim_class_slot`, `class_slot_open_days`, `class_slot_availability`, `get_instructor_agenda`, `get_instructor_reminder_status` |
| `courseWaitlist.ts` | 13 waitlist/booking operations listed above | dynamic RPC names in migration 33; `course_waitlist_entries`, `course_waitlist_audit`, `course_booking_outbox` |
| `courseTypes.ts`, `instructorLocations.ts` | type/location fetch, insert, update, delete and private photo upload | `course_types`, `instructor_locations`, `instructor-branding` storage |
| `forms.ts`, `budsClearance.ts`, `budsReport.ts` | question/template reads and writes, submission/signature/history, BUDS clearance/report | `question_bank`, `form_templates`, `form_template_questions`, `class_forms`, `form_submissions`, `classes`, `children`, `profiles`, `attendance_logs`; `save_form_template` |
| `attendance.ts`, `progressLogs.ts`, `progressCheers.ts`, `uploadProgressPhoto.ts` | attendance read/upsert; progress log create/read/delete; cheers insert/delete; photo upload/remove | `attendance_logs`, `progress_logs`, `progress_log_cheers`, public `progress-photos` bucket |
| `notificationPreferences.ts`, `notifications.ts`, `notificationsSchedule.ts`, `scheduleChangeNotifications.ts`, `sessionAlarmSchedule.ts` | preference read/upsert, player id, reminder planning, notices read/mark-read, session alarm data | `notification_preferences`, `profiles`, schedule/enrollment tables, `schedule_change_notifications` |
| `billing.ts`, `branding.ts`, `publicInstructor.ts` | payment workspace/settings/records/receipts; instructor identity; public page read/save | billing tables, `profiles`, branding/public-page tables, `get_billing_workspace`, `save_student_price`, `save_payment_plan`, `record_payment`, `save_payment_document_settings`, public instructor RPCs, private storage buckets |

`supabase/functions/send-form-reminders/index.ts` was also reviewed. It reads/writes `form_reminders_log`, `schedule_change_notifications`, `profiles`, `notification_preferences`, `children`, `classes`, `question_bank`, `form_template_questions`, `form_templates`, `class_forms`, `class_schedule_rules`, `class_schedule_exceptions`, `child_instructor_relationships`, `class_slot_assignments`, and `form_submissions`; it calls the three waitlist/outbox RPCs noted above.

## Local changes and verification

- Resolved the second migration 29 by numbering waitlist 33, schedule notices 34, and Course types 35. Course types follows waitlist because its final resolver references waitlist objects. Existing migration 32 remains numbered and recorded as-is.
- Corrected waitlist cancellation handling so Course cancellation captures affected enrollments before marking them inactive, and avoids also emitting a separate per-booking cancellation for the same Course cancellation.
- Updated the schedule-notice error hint and migration README. Applied idempotent migrations 29–31 to the connected project; they now appear in migration history as `20261211121141`, `20261211121144`, and `20261211121150`.
- `npm run build` passed. `npm run lint` exited successfully with existing warnings. No tests were run; this repository has no test script.

## Remaining live steps

The automatic approval review rejected applying migration 33 to the connected project because it changes enrollment enforcement, cancellation behavior, waitlist data, privileged RPCs, triggers and public course lookup. Migrations 34–36 depend on that rollout and were not applied. To finish live alignment, approve applying 33, then 34, 35 and 36 in order. Afterward deploy the matching client and updated `send-form-reminders` Edge Function together; the local build alone does not deploy either artifact.
