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
| **12a** | [`12-class-pricing.sql`](./12-class-pricing.sql) | Re-runnable class price, currency and terms columns. Number 12 is duplicated; run before slots. |
| **12b** | [`12-class-slots.sql`](./12-class-slots.sql) | Class `slot_interval_minutes`, per-child `slot_start_time`, `assign_class_slot`, agenda slot fields |
| **13a** | [`13-enrollment-unique-fix.sql`](./13-enrollment-unique-fix.sql) | Drops any leftover unique rule on enrollments that blocks a swimmer from a second class with the same instructor; keeps one row per swimmer per class |
| **13b** | [`13-payment-methods.sql`](./13-payment-methods.sql) | Instructor-owned external checkout links. Number 13 is duplicated; apply both 13a and 13b. Reapply 13b on existing installations. |
| **14** | [`14-remove-deck-overrides.sql`](./14-remove-deck-overrides.sql) | Drops `buds_deck_overrides`: no verbal deck clearance; parents must always sign the daily check-in. **Deletes past clearances.** |
| **15** | [`15-instructor-class-roster.sql`](./15-instructor-class-roster.sql) | Lets instructors add a swimmer already on their roster to another of their classes (policy `cir_insert_instructor`) |
| **16** | [`16-time-slot-invites.sql`](./16-time-slot-invites.sql) | Time slot invites: `class_slot_open_days` and `claim_class_slot` so a parent joining with a slot link takes that lesson time |
| **17** | [`17-public-instructor-pages.sql`](./17-public-instructor-pages.sql) | Opt-in public profiles, selected course details and anonymous schedule/price/availability RPC. Requires 12-class-pricing, 12-class-slots and 16. |
| **18** | [`18-class-integrity.sql`](./18-class-integrity.sql) | Atomic class pricing, capacity enforcement, one-transaction enrollment/slot claims, class-code pricing, and accurate agenda forms. Apply after 17. |
| **19** | [`19-payment-method-validation.sql`](./19-payment-method-validation.sql) | Validates checkout links and payment JSON in Postgres. Apply after 13b; idempotent. |
| **20** | [`20-progress-log-photos.sql`](./20-progress-log-photos.sql) | Adds up to five photo URLs per log and backfills each existing `photo_url`; keeps the existing progress-log permissions and public bucket. |
| **21** | [`21-form-submission-access.sql`](./21-form-submission-access.sql) | Limits signature writes to the selected swimmer’s active or pending enrollment and fixes daily submission identity. Apply after 07 and 10. |
| **22** | [`22-payment-method-access.sql`](./22-payment-method-access.sql) | Restricts direct payment-column reads. The read RPC returns all methods to their owner and only visible methods to other signed-in users. |
| **23** | [`23-instructor-branding.sql`](./23-instructor-branding.sql) | Adds per-instructor business identity, student terminology and private logo storage. |
| **24** | [`24-group-session-capacity.sql`](./24-group-session-capacity.sql) | Rule-owned Session capacity (legacy default 1), 5–60 minute durations, atomic group claims and student conflict checks; aggregate public/parent availability. |
| **25** | [`25-student-billing.sql`](./25-student-billing.sql) | Enrollment-specific price overrides, Session payment-plan revisions, immutable payment/provider records, structured document settings, private receipts, RLS and retained enrollment history. |
| **26** | [`26-receipt-upload-cleanup.sql`](./26-receipt-upload-cleanup.sql) | Gives the owner SELECT visibility needed to delete unattached receipt uploads; parents still require attached receipt metadata. |
| **27** | [`27-instructor-reminder-status.sql`](./27-instructor-reminder-status.sql) | Owner-scoped reminder outcome counts for the instructor calendar. |
| **28** | [`28-receipt-branding.sql`](./28-receipt-branding.sql) | Receipt business details, locale/page/number settings validation and private image upload limits. |
| **29** | [`29-instructor-locations.sql`](./29-instructor-locations.sql) | Instructor-owned reusable Course locations. |
| **30** | [`30-instructor-location-coordinates.sql`](./30-instructor-location-coordinates.sql) | Adds validated latitude/longitude coordinates to reusable locations. |
| **31** | [`31-instructor-location-photos.sql`](./31-instructor-location-photos.sql) | Adds private location photos under the existing instructor-branding bucket. |
| **32** | [`32-course-payment-schedules.sql`](./32-course-payment-schedules.sql) | Validated Course installment guidance and parent course-code display; collection stays manual. |
| **33** | [`33-course-waitlist.sql`](./33-course-waitlist.sql) | Course booking rules, age/cancellation limits, waitlist offers and booking RPCs. Apply after 32. |
| **34** | [`34-schedule-change-notifications.sql`](./34-schedule-change-notifications.sql) | Parent-scoped in-app and optional push notices for dated Session changes and individual recurring time changes. |
| **35** | [`35-course-types.sql`](./35-course-types.sql) | Instructor-owned reusable Course types, optional Session-length defaults, and type metadata on Courses. Apply after 33. |
| **36** | [`36-form-builder-workspace.sql`](./36-form-builder-workspace.sql) | Per-form field labels, placeholders, multiline answer sizing and private form logo paths. Apply after 35. |
| **37** | [`37-location-and-assignment-cleanup.sql`](./37-location-and-assignment-cleanup.sql) | Removes unused live-only `latitude`/`longitude` location columns if empty and a covered Course assignment index. Apply after 36. |
| **38** | [`38-profile-photos.sql`](./38-profile-photos.sql) | Adds private profile/swimmer photo paths and the `profile-photos` bucket with owner/roster policies. Apply after 37. |
| **39** | [`39-profile-auth-grants.sql`](./39-profile-auth-grants.sql) | Restores authenticated profile columns required by auth/session loading, including `avatar_path`, without exposing private payment methods. Apply after 38. |
| **40** | [`40-public-booking-requests.sql`](./40-public-booking-requests.sql) | Public instructor facilities, course offerings and capacity-aware open slots, plus parent booking requests and instructor review RPCs. Apply after 39. |

For a fresh project, follow the table from top to bottom. For an existing installation:

1. Apply missing prerequisites in the table. Confirm 12a (pricing), 12b (slots) and 16 are in place before 17.
2. Apply 17 and 18, reapply 13b (payment methods), then apply missing migrations in numerical order. Migrations 29–36 are recorded on the connected project; see the migration record below.
3. Deploy the updated client, then apply 22. Earlier builds request the payment column during profile loads. Refresh any already-open clients after rollout.

If 12b or 16 is reapplied, reapply 17, 18, 24, 25 and 26 afterward. **Never replay 12b over populated group assignments:** its old unique-cell index is incompatible with multiple students; replay 24/25/26 directly instead. Never rerun 03 or 04 after slots. If 07 or 10 is rerun, reapply 21 to restore the current signature policies. If 01 is rerun, reapply 22 to restore the restricted profile SELECT grants. If 23 is rerun, reapply 25 and 26 to restore historical-invoice branding access and upload cleanup. If 25 is rerun, reapply 26 afterward. Deploy 24/25/26 before this client; older clients do not preserve weekly group capacities when saving a Course.

Scripts are **idempotent** (`CREATE OR REPLACE`, `DROP POLICY IF EXISTS`, `IF NOT EXISTS`). Safe to re-run after a partial failure.

Apply migrations 29–36 in order after the existing schedule, enrollment, and payment prerequisites. Migration 33 replaces the class-code resolver after creating the waitlist objects; migration 35 then adds Course-type fields and installs the final resolver. Migration 34 stores parent notices in-app; the existing `send-form-reminders` Edge Function dispatches optional push notifications on its 15-minute schedule. Migration 36 adds form-editor fields and logo paths. Email delivery is not configured.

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
| `17-public-instructor-pages.sql` | Public instructor landing pages, owner-only publishing and aggregate availability |
| `18-class-integrity.sql` | Atomic pricing and enrollment, capacity enforcement, compliance agenda |
| `19-payment-method-validation.sql` | Strict server-side checkout method validation |
| `20-progress-log-photos.sql` | Five-photo limit, additive URL array and legacy URL backfill |

Legacy files at `docs/supabase-*.sql` were removed; use this folder only.

## Public instructor pages

Apply 17, then use **Account → Public instructor page** to enter a profile, choose courses and publish. `/learn/<instructor UUID>` works without a login. Unpublished pages return no public data. Anonymous callers receive only the published profile, selected course information and aggregate availability, never swimmer records.

Set `PUBLIC_APP_URL` to the HTTPS web deployment for share links from Android. Configure the Supabase Auth Site URL and allow the deployed `/enroll` and `/account/password` redirect URLs for invite confirmation and password reset. Leave `PUBLIC_ANDROID_APP_URL` and `PUBLIC_IOS_APP_URL` blank until the app is published. The preview then offers web registration and says the mobile app is coming soon.

Availability describes recurring weekly lesson slots. Single-date cancellations and overrides are handled in the enrolled lesson schedule. Registration rechecks available slots using migration 16; migration 17 aligns its valid-weekday helper with current/future schedules. Reapply 17 if 16 is rerun afterward.

## Student billing and group Sessions (24/25)

Numbers 24 and 25 were free when allocated on 2026-12-07. Run them after 23, in order. Both are rerunnable, including with populated group/billing records. They preserve existing Course prices and defaults; no provider account or money movement is connected. Billing tables have RLS and authenticated users receive read-only table grants; owner writes use validated RPCs. Receipt files use a private bucket and metadata-scoped read policies. See [implementation assumptions, routes and verification](../BILLING_AND_GROUP_SESSIONS.md).

Migration 28 is rerunnable and extends payment document settings using backward-compatible JSON defaults. Applied to the connected project on 2026-12-10 after migration 27. It limits the existing private instructor-branding bucket to 2 MB while preserving its existing MIME behavior. Generated payment-record PDFs remain browser-rendered from current settings; immutable issue-time profile snapshots and a receipt issuance endpoint do not exist yet.

## Connected project migration record — 2026-12-11

The connected **swim form app** project (`nczochnuyrrpvbihfhqx`) was inspected with schema prerequisites through 23 present. Those earlier scripts had no entries in Supabase migration history; they were not blindly replayed or backfilled. The applied entries are:

| Script | Supabase version | Migration name |
| --- | --- | --- |
| 24 | `20261208020241` | `splashpass_24_group_session_capacity` |
| 25 | `20261208020439` | `splashpass_25_student_billing` |
| 26 | `20261208051151` | `splashpass_26_receipt_upload_cleanup` |
| 27 | `20261210133339` | `splashpass_27_instructor_reminder_status` |
| 28 | `20261210133347` | `splashpass_28_receipt_branding` |
| 32 | `20261210210744` | `splashpass_32_course_payment_schedules` |
| 29 | `20261211121141` | `splashpass_29_instructor_locations` |
| 30 | `20261211121144` | `splashpass_30_instructor_location_coordinates` |
| 31 | `20261211121150` | `splashpass_31_instructor_location_photos` |
| 33 | `20261211125721` | `splashpass_33_course_waitlist` |
| 34 | `20261211130032` | `splashpass_34_schedule_change_notifications` |
| 35 | `20261211130038` | `splashpass_35_course_types` |
| 36 | `20261211130041` | `splashpass_36_form_builder_workspace` |
| 37 | `20261211132345` | `splashpass_37_location_and_assignment_cleanup` |

Migrations 29–31 were idempotently applied on 2026-12-11 to the connected project. The location schema and private image policies already existed live, but these scripts were absent from migration history. The project has no history entries for the original schema scripts 01–23; do not blindly backfill them. Migration 32 is live. With user authorization, migrations 33–36 were applied on 2026-12-11. Migration 33 required quoting the `position` return column in two waitlist RPCs before it would apply. Migration 35 adds `public.classes.course_type_id`, resolving the missing-column error. The hosted two-account demo reset is in [`scripts/seed-hosted-demo.sql`](../../scripts/seed-hosted-demo.sql). Database rollout does not establish that the new web client or Edge Function is deployed; see the [security release blockers](../SECURITY_CHECKLIST_2026-12-07.md).

Migration 40 adds public bookings. Apply the corrected 40 before [41](../../supabase/migrations/20261216000100_41_booking_paypal.sql). Migration 41 supersedes its approval logic and connects public bookings to recurring assignments, notifications and single-merchant PayPal checkout. Reapply 41 after any replay of 40. Course-code enrollment and manual billing remain separate.

Migration 37 was applied on 2026-12-11 after a live data/dependency check. It removes only empty, unmigrated `instructor_locations.latitude`/`longitude` columns and a `class_id` assignment index covered by retained indexes. It refuses to discard non-null legacy coordinates if rerun on another environment.

Number 32 was free when allocated on 2026-12-10. It adds optional Course-level manual payment guidance without creating obligations or charging families. Migration 33 must precede 35 because the final class-code resolver uses waitlist tables; migration 36 follows 35 for one linear rollout.

**41 · Step 1, December 16.** Apply the full 41 SQL after corrected 40. If an earlier draft of 41 is already installed, rerun 41 alone. The script keeps prior receipt numbers and uses the last recorded update for missing historical approval timestamps. New receipts use a six-character base-36 sequence. The payment default is `created`. The existing checkout RPC explicitly opens `pending` attempts for compatibility with the order writer. Guest submissions require review and cannot reserve seats without a linked student. Duplicate active requests block index creation without deleting records.

**42 · Booking policy.** Applied after 41 on December 16. Requires a linked parent and explicit policy acknowledgement. Existing unpaid bookings can acknowledge through Payments. The sandbox functions use Supabase Auth and return the public PayPal client ID to authenticated clients. Set PAYPAL_ENV=sandbox and PAYPAL_SANDBOX_CLIENT_ID, PAYPAL_SANDBOX_CLIENT_SECRET and PAYPAL_SANDBOX_WEBHOOK_ID in Supabase secrets. No booking mail or SMS provider is used.

### Instructor approval and sandbox checkout

After migration 42 apply [43](../../supabase/migrations/20261216000300_43_instructor_booking_review.sql) then [44](../../supabase/migrations/20261216000400_44_paypal_refund_recipients.sql). New requests use the signed-in parent's email and require instructor acceptance before checkout. Existing decisions remain intact. Migration 44 corrects the two refund recipients in PayPal settlement.

### PayPal sandbox sellers

Apply [45](../../supabase/migrations/20261216000500_45_paypal_sellers.sql) after 44. Deploy paypal-seller, paypal-platform-webhook, paypal-sandbox-webhook, paypal-create-order and paypal-capture-order. Keep the original Merchant credentials and webhook separate. In the new sandbox Platform app register paypal-platform-webhook for capture completed, declined, denied and refunded. Set PAYPAL_PLATFORM_MERCHANT_ID (platform account), PAYPAL_PLATFORM_CLIENT_SECRET, PAYPAL_PLATFORM_WEBHOOK_ID and optional PAYPAL_PLATFORM_BN_CODE. Set PAYPAL_PLATFORM_CLIENT_ID last. This switches new checkout to instructor recipients and blocks checkout for unconnected instructors. Use distinct platform, seller and buyer accounts. Instructors open Payments → Connect PayPal, sign in, then Check connection. Recipient changes require administrative review.

### Notification delivery

After 45, [46](../../supabase/migrations/20261216000600_46_close_competing_booking_requests.sql) closes competing booking requests. Apply [47](../../supabase/migrations/20261216000700_47_notification_delivery.sql) after 46 with preferences (08) and the private schema (34) installed. Follow the [worker setup and event map](../NOTIFICATIONS.md). Existing inbox rows are never resent.

### In-app inbox

Apply [50](../../supabase/migrations/20261217000100_50_private_progress_photos.sql) last after 20 and 49. It makes progress photos private, checks file ownership and limits parent linking to trusted creation RPCs. Deploy the authenticated timeline client together with this change. Never replay 01 or 05 over these policies.

Apply [49](../../supabase/migrations/20261216000900_49_in_app_events.sql) after 47 for additional inbox events and schedule read synchronization. It does not depend on the separate capacity migration 48. No worker is required for in-app delivery. See [in-app review](../NOTIFICATIONS.md#in-app-review).

### Upload and course security · December 17

[51](../../supabase/migrations/20261217194846_51_upload_access.sql) checks upload ownership using the caller's JWT. [52](../../supabase/migrations/20261217195500_52_progress_upload_permits.sql) preserves instructor ownership through a temporary permit. [53](../../supabase/migrations/20261217200000_53_course_lookup_limit.sql) restricts course previews to signed-in users with a shared five-minute window for five misses. [54](../../supabase/migrations/20261217210000_54_require_validated_upload.sql) blocks direct Storage writes. Stage 54 separately after deploying the validated-upload function and updated client to avoid interrupting older uploads. See [verification and rollout](../SECURITY_CHECKLIST_2026-12-17.md).

### Enrollment season preview · December 17

[55](../../supabase/migrations/20261217220000_55_enrollment_season_preview.sql) uses the guarded code lookup from 53 or an exact discoverable rule and start time from 48. It is independent of Storage migration 54. Only signed-in callers can request a preview. Counts use inclusive course-local dates and exclude cancellations. An unassigned preview counts distinct course days. Open-ended rules have no finite total. Run [the synthetic fixture](../../scripts/verification/enrollment-season.mjs) with NODE_PATH pointing to the directory containing @electric-sql/pglite.

[56](../../supabase/migrations/20261217230000_56_booking_decision_feedback.sql) supersedes the approval function in 48. It rechecks the request after acquiring the course lock to distinguish filled places from other stale decisions. See the [concurrency rerun](../BOOKING_RACE_2026-12-17.md#approval-feedback-after-migration-56).

[57](../../supabase/migrations/20261218000100_57_instructor_opening_alerts.sql) adds private, family-level [opening preferences and instructor approval](../INSTRUCTOR_WAITLIST.md). Apply after 48 and 49. Independent of staged 54.

[58](../../supabase/migrations/20261218000200_58_family_today_openings.sql) follows 57 and adds an authenticated family lookup for [Parent Today](../INSTRUCTOR_WAITLIST.md#parent-today).

[59](../../supabase/migrations/20261228000100_59_public_page_and_private_notes.sql) requires 53. It restores the public instructor page for signed-out visitors, removes course codes from that page and adds instructor-only student notes. Safe to replay. Replaying 24 afterwards undoes the page repair, so run 59 again.

[60](../../supabase/migrations/20261228000200_60_student_next_session.sql) requires 33 and the private schema from 34. A booking's next Session and its cancellation cutoff now follow the student's own weekly time, with cancelled and shifted days applied. `get_my_course_bookings` also returns the course time zone. Live December 28. Safe to replay. Replaying 33 afterwards undoes it, so run 60 again.

### Stripe and Square test checkout

Apply [61](../../supabase/migrations/20261229000100_61_stripe_square_checkout.sql) after 45, before deploying the matching client. It adds private `payment_connections`, records each payment's provider and pins its recipient. Safe to replay. Never replay 45 afterwards, because that restores the PayPal-only recipient trigger. Then deploy `payment-accounts`, `hosted-checkout`, `stripe-webhook`, `square-webhook` and the updated `paypal-create-order` and `paypal-capture-order`, all with JWT verification off (they check the user or the provider's signature themselves).

Secrets, test values only: `STRIPE_TEST_SECRET_KEY` and `STRIPE_TEST_WEBHOOK_SECRET`; `SQUARE_SANDBOX_APPLICATION_ID`, `SQUARE_SANDBOX_APPLICATION_SECRET` and `SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY`. Optional `APP_ORIGIN` overrides the web address families return to. A live Stripe key is refused. Changing the Square application secret means instructors reconnect.

- Stripe: enable Connect in the sandbox. Add a webhook for **connected accounts** at `/functions/v1/stripe-webhook` with `checkout.session.completed`, `checkout.session.expired`, `charge.updated`, `charge.refunded`, `refund.updated` and `account.updated`.
- Square: set the sandbox OAuth redirect URL to `https://swim-app-corps01s-projects.vercel.app/instructor/payments/providers`. Add a sandbox webhook at `/functions/v1/square-webhook` with `payment.created`, `payment.updated`, `refund.created`, `refund.updated` and `oauth.authorization.revoked`. The URL must match exactly because it is part of the signature.

### Dated Sessions, locations and cancellations · December 30

Local only until applied. Follow the [release steps](../RELEASE_62-71.md), which start with a read-only [preflight](release-62-71-preflight.sql). Run in number order after 61, then deploy the matching client. Each is safe to replay, but later files adjust functions from earlier ones. After replaying any file, also replay every later one through 71. Replaying anything from 03 to 60 restores older booking rules, so run 62 to 71 again.

- [62](../../supabase/migrations/20261230000100_62_locations_and_access.sql): more fields for saved locations, and gate codes in a private table. It moves existing location notes and access notes into the private entry instructions, and removes them from saved booking and payment snapshots. A course that points at another instructor's location loses that link, and the database refuses new ones. Instructors should check which details they want to show publicly afterwards.
- [63](../../supabase/migrations/20261230000200_63_dated_sessions.sql): one resolver for every dated Session, plus requests, group reviews, reschedules and moves. Families and instructors can no longer write enrollments directly, so older clients cannot enroll a linked student after this runs. Release the client at the same time.
- [64](../../supabase/migrations/20261230000300_64_cancellations_and_outcomes.sql): versioned course policies, dated cancellations, no-shows and one billing record for each. Existing courses start at version 1 with their current deadline and no fees, credits or refunds.

- [65](../../supabase/migrations/20261230000400_65_payment_refunds.sql): Session refunds through Stripe, Square and PayPal test accounts. Apply it before deploying functions. Deploy `payment-refund` with `verify_jwt=false` (it checks the user itself). Redeploy `hosted-checkout`, `payment-accounts`, `stripe-webhook`, `square-webhook`, `paypal-create-order`, `paypal-capture-order`, `paypal-seller`, `paypal-webhook`, `paypal-sandbox-webhook` and `paypal-platform-webhook`. PayPal sellers connected earlier may need to reconnect to allow refunds.
- [66](../../supabase/migrations/20261230000500_66_family_records.sql): family record functions and location rename.
- [67](../../supabase/migrations/20261230000600_67_session_completion.sql): Session completion.
- [68](../../supabase/migrations/20261230000700_68_owner_metrics.sql): business figures. Reads only.
- [69](../../supabase/migrations/20261230000800_69_messages.sql): message wording, consent, quiet hours, reminders, delivery log, announcements and public Session pages. Deploy `notification-worker` and `send-form-reminders` with it. Setup: [NOTIFICATIONS.md](../NOTIFICATIONS.md).
- [70](../../supabase/migrations/20261230000900_70_message_audiences.sql): several courses, chosen families and channel setup status.
- [71](../../supabase/migrations/20261231000100_71_coherence.sql): booking answers, course cancellation and public times. Deploy `notification-worker` and `send-form-reminders` again with it, because they share the notice links and wording, and release the client at the same time. It adds `withdraw_booking_request` and `count_instructor_requests`. Opening and closing dates now limit families only. A credit is recorded only when the course has a payment or billing plan, otherwise the instructor decides. Cancelling a course declines its waiting requests and removes its weekly times. When first applied, it does the same for courses already cancelled, and families with a request still waiting there get a notice. It also makes `get_session_openings` and `get_instructor_sessions` read each schedule once, because the versions in 63 could exceed the hosted time limit.

65 to 70 need no backfill. Changing a weekly time, course hours, zone, location or enrollment first saves that course's past Sessions in `private.past_sessions`, so history does not change.

A Session keeps the date and time its weekly schedule first gave it as its identity, even after a move. Checks: `scripts/verification/pg-lab.mjs` starts a disposable PostgreSQL server with every migration, then run the scripts beside it. For a migration newer than a running server, set `EXTRA_SQL` to its path and each test database gets it too. Database checks: `locations`, `dated-sessions`, `cancellations`, `payment-refunds`, `families`, `completion`, `metrics`, `messages`, `message-audiences`, `instructor-calendar` and `edge-cases`. Browser checks use the real client on that database in Chrome through `app-lab.mjs`: `parent-schedule-browser`, `instructor-calendar-browser`, `billing-outcomes-browser`, `instructor-mobile`, `messages-browser`, `offline-progress`, `form-safety-browser` and `coherence-database`. Stop the server with `pg-lab.mjs stop`. Provider replies are stand-ins. For several browser suites at once, build once with `node scripts/verification/app-lab.mjs <folder>` and set `APP_DIST` to it. `app-tour.mjs` opens every screen.
