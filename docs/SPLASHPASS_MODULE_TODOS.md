# SplashPass module TODO register

**Date:** 2026-12-09
**Purpose:** actionable follow-up from [`SPLASHPASS_GAP_ANALYSIS.md`](SPLASHPASS_GAP_ANALYSIS.md) and the requested December 8 meeting checklist.
**Convention:** [TODO.md](../TODO.md) is the canonical backlog. This file preserves module details, decision context, and stable IDs for reference.

## Release foundation and environments

### REL-01 — Complete target deployment and migration verification

- **Why it matters:** Local source and fixtures are not evidence that the deployed app has the intended schema, redirects, policies, or branding.
- **Current behavior:** Migrations through 26 are applied in the connected project; the updated web client/security fix is not deployed.
- **Desired behavior:** A documented target environment has the intended migrations, public URLs, Auth redirects, Edge Function/cron configuration, and rollback notes.
- **User/role affected:** All users; deployment owner/instructor during setup.
- **Dependencies:** Target Supabase/Vercel/OneSignal access; migration order in `docs/sql/README.md`.
- **Acceptance criteria:** Migration state through 26 is recorded; `PUBLIC_APP_URL` and Auth redirects are verified; production build/revision is identifiable; no credentials are committed.
- **Verification status:** Open — configuration/live verification, not a local feature gap.
- **Priority:** P0.
- **Source reference:** `TODO.md` R1/C10/Q6; `docs/sql/README.md`.

### REL-02 — Run live access, concurrency, and recovery pass

- **Why it matters:** Enrollment, signatures, branding, payment-method visibility, and progress records are safety/privacy-sensitive.
- **Current behavior:** PGlite/fixtures and browser checks cover many paths; live billing/receipt/logo isolation and a real two-parent final-group-place race passed. Broader form/Auth/email/device checks remain open.
- **Desired behavior:** Real parent/instructor accounts prove correct RLS, duplicate handling, concurrent final-place enrollment, email recovery, and interrupted retry behavior.
- **User/role affected:** Parents, instructors, and support/deployment owner.
- **Dependencies:** REL-01; two parent and two instructor test accounts.
- **Acceptance criteria:** Unrelated users cannot read/write each other's records; concurrent last-place claims have one valid winner; duplicate waiver/enrollment retries are safe; recovery links return to the intended flow.
- **Verification status:** Targeted live billing/Storage/contention completed; broader form/Auth/recovery scope and security remediation remain open.
- **Priority:** P0.
- **Source reference:** `docs/FEATURE_CHECKLIST.md` flow audit and `TODO.md` R4/R5/C6/Q6.

## Scheduling, Sessions, and locations

### SCH-01 — Add an instructor calendar overview

- **Why it matters:** A daily agenda is useful poolside, but instructors need a quick view across days and seasons to plan and open a Session roster.
- **Current behavior:** Local instructor calendar has Day/Week/Month URL views, Course/location filters and one shared calendar workspace. Day restores morning/afternoon/evening brackets and the wave/greeting banner; day pills show open counts, while scheduled Session rows/cells carry student BUDS/reminder status and recurring assignment actions.
- **Desired behavior:** A real URL-based calendar/overview lets an instructor change date range, see Courses/Sessions, and open the correct roster/detail view.
- **User/role affected:** Instructors.
- **Dependencies:** `appNavigation.ts`, agenda/schedule APIs, pool timezone rules, migration 27 and updated client/Edge Function release.
- **Acceptance criteria:** Date selection is deep-linkable and timezone-correct; each event opens Course, Session, and enrolled-student context; no drag mutation is implied by a read-only view.
- **Verification status:** Implemented locally on December 9; isolated calendar/reminder planning and migration access/replay checks completed. Browser verified date/view/filter context, BUDS review, shifted Session roster and recurring assignment. Live migration 27, client/Edge rollout and provider/device delivery remain open.
- **Priority:** P1.
- **Source reference:** Prototype `CAL-DATE-01`, `WEEKLY-DETAILS-01`; `Ticket drafts.md` teacher calendar ticket.
- **December 8 checklist evidence:** Caleb, 2026-12-08 10:11 AM: "calendario". Reaffirmed as a backlog request on December 9; this extends the existing calendar item rather than creating a duplicate. The [meeting transcript](</Users/caleb/Movies/2026-12-08 09-48-46/2026-12-08 09-48-46-transcript.txt>) also records P01/SPK_2 at 00:23:28: "¿Qué te parece si te mando como varias opciones del calendario?" User subsequently approved Day/Week/Month with daily BUDS/notifications focus and saved recurring-place assignment in this chat. No drag or one-off booking behavior is included.

### SCH-02 — Refine parent slot preview and enrollment explanation

- **Why it matters:** Families need to know whether a recurring time fits before they create a student/enrollment.
- **Current behavior:** Public and enrollment flows show available recurring slots with day/time labels and claim them atomically.
- **Desired behavior:** The selected slot preview clearly states weekdays, start time, duration, pool timezone, season window, remaining availability, and what is reserved on submit.
- **User/role affected:** Parents.
- **Dependencies:** Slot RPCs, course schedule/season data, enrollment retry UI, timezone helpers.
- **Acceptance criteria:** Preview matches the server's open-day result; stale/full slots explain failure without losing the invite; the confirmation summarizes the actual weekdays claimed.
- **Verification status:** Local phone/desktop capacity previews and live final-group-place contention verified; broader enrollment/email/device release checks remain.
- **Priority:** P1.
- **Source reference:** Prototype `SCHEDULE-ADD-01`; existing third ticket in `Ticket drafts.md`; `TODO.md` R4/R5.
- **December 15 follow-up:** Summarize a full-season recurring reservation as its date range, weekdays, start time and duration. Verify the six-week Monday–Thursday ISR example reads as one recurring commitment across 24 Sessions. [Client meeting context](../TODO.md#client-meeting-context--december-15-recording)

### SCH-03 — Decide scheduling ownership and location model

- **Why it matters:** Parent self-booking, rescheduling, multi-location support, and conflict rules materially change the data model and notification/payment behavior.
- **Current behavior:** Instructors create Courses and assign slots; location is free text; no reusable locations table exists.
- **Desired behavior:** A written decision states who may create/move/cancel Sessions, whether multiple locations are needed, and whether structured location/access information is required.
- **User/role affected:** Instructors, parents, and product owner.
- **Dependencies:** User decision; payment/notification policy if booking changes are allowed.
- **Acceptance criteria:** Decision records launch scope, cancellation/no-show policy, conflict behavior, timezone source, and explicit non-goals.
- **Verification status:** Blocked on user decision.
- **Priority:** D.
- **Source reference:** Prototype `SCHEDULE-ADD-01`, `SETTINGS-MENU-01`; `Ticket drafts.md` scheduling candidates.

## Students and family accounts

### FAM-01 — Define a unified family workspace

- **Why it matters:** The current parent and instructor views are student/Course centered; support and payment follow-up may need a family-level context.
- **Current behavior:** Parent links to students; students have Courses, Sessions, forms, progress, and health history. Instructor search finds students and courses.
- **Desired behavior:** A role-appropriate family view consolidates linked students, contact details, active Courses/Sessions, forms, progress, and approved payment status.
- **User/role affected:** Parents and instructors.
- **Dependencies:** Payment scope, RLS, family/contact semantics, navigation design.
- **Acceptance criteria:** A parent sees only their family; an instructor sees only families connected through owned Courses; linked-student context is explicit; financial status is labeled as recorded/manual if applicable.
- **Verification status:** Not implemented; discovery required.
- **Priority:** P1.
- **Source reference:** Prototype `ACCOUNT-DETAILS-01/02`, `STUDENTS-01`; reference findings in `Ticket drafts.md`.
- **December 15 follow-up:** Keep enrolled students’ upcoming Sessions first on Parent Today. Define when relevant openings appear as secondary content, including the state where the family has no enrollments. [Client meeting context](../TODO.md#client-meeting-context--december-15-recording)

### FAM-02 — Decide student lifecycle and enrollment policies

- **Why it matters:** Archive, waitlist, duplicate cleanup, policies, and staff booking can become risky mutations if introduced without ownership/audit rules.
- **Current behavior:** Code-based enrollment, active/pending/inactive relationships, instructor roster actions, and parent profile editing exist; parent self-service Leave course was intentionally removed.
- **Desired behavior:** A decision defines archive, merge, staff-created enrollment, disclosure acknowledgement, cancellation, and historical record retention. Waitlist is now a requested backlog item tracked separately under FAM-03; its detailed policy remains to define.
- **User/role affected:** Parents, instructors, and support.
- **Dependencies:** Security/audit requirements; scheduling/payment decisions.
- **Acceptance criteria:** Each approved action has role, confirmation, audit, data-retention, and notification rules; rejected actions are documented non-goals.
- **Verification status:** Blocked on user decision.
- **Priority:** D.
- **Source reference:** Prototype `STUDENTS-01`, `ACCOUNT-DETAILS-01`; `docs/DECISIONS.md` parent withdrawal decision.

## Payments, fees, invoices, and balances

### PAY-01 — Define the UI-first provider payment flow

- **Why it matters:** The prototype's central value is financial administration, while SplashPass still needs to keep card data and money movement with the provider.
- **Current behavior:** Course price/terms and external links remain; migrations 24/25 add student overrides, persisted Session plans/records, reports, document settings and private receipts. Provider setup and hosted-checkout API authorization remain previews.
- **Desired behavior:** A parent can understand the provider handoff; an instructor can understand authorization, hosted checkout, and signed webhook states; provider references/status are distinct from SplashPass record state.
- **User/role affected:** Instructors and parents.
- **Dependencies:** User decision; release timing; support expectations.
- **Acceptance criteria:** The model specifies provider ownership, family/student/Course association, expected amount/currency, due date, provider status values, notes/reminders, receipt behavior, parent visibility, audit/history, and explicit handling for refunds, credits, and waived balances. UI copy does not claim SplashPass processed or verified payment.
- **Verification status:** UI direction approved; live provider design and backend contract remain open.
- **Priority:** P1.
- **Source reference:** `docs/DECISIONS.md` 2026-11-10; Prototype `SETTINGS-FEES-01`, `ACCOUNT-DETAILS-01`; `Ticket drafts.md` payment ticket.

### PAY-02 — Replace demo payment state with provider-neutral persistence

- **Why it matters:** LocalStorage demo state cannot support multiple instructors, parent visibility, audit, or reload across devices.
- **Current behavior:** Production payment centers and reports use `src/lib/api/billing.ts` and migration 25. The old local provider store remains only for provider/checkout previews. See [billing implementation](BILLING_AND_GROUP_SESSIONS.md) for ownership and snapshot rules.
- **Desired behavior:** Screens read/write scoped Supabase records for Course/family/student context, expected amount/currency, due date, provider reference/status, notes/reminders, provider receipt metadata/attachment, and audit history; live provider connection state remains separate from payment records.
- **User/role affected:** Instructors and parents.
- **Dependencies:** PAY-01, family workspace, RLS/storage design, private receipt bucket, migration number, notification log, provider event contract.
- **Acceptance criteria:** Owner-only writes; parent reads only linked records; reload/device change preserves data; receipt URLs are private; records distinguish SplashPass-recorded state from provider-confirmed state; refunds, credits, and waived balances have explicit audit semantics.
- **Verification status:** Implemented locally for student overrides, Session plans, manual records, report views, structured PDFs and private receipt metadata; PGlite replay/RLS and isolated browser verification completed. Targeted live billing/private Storage RLS and saved plan reads passed. Web deployment/security remediation and cross-device UI persistence remain open.
- **Priority:** P1.
- **Source reference:** Current `src/lib/payments.ts`, payment pages, migrations 19/22; `TODO.md` Q1/C8.

### PAY-03 — Connect hosted PayPal/Square checkout and signed provider events

- **Why it matters:** The approved direction needs a safe external checkout path and a trustworthy provider-to-SplashPass status update without collecting card data.
- **Current behavior:** Provider setup and parent checkout pages are sandbox previews; no OAuth, hosted checkout, webhook, capture, reconciliation, or provider API call exists.
- **Desired behavior:** Instructor authorization uses the provider’s approved OAuth flow; parents are redirected to provider-hosted checkout; signed provider events update scoped records and receipt history idempotently.
- **User/role affected:** Instructors, parents, and support.
- **Dependencies:** PAY-02, provider app credentials/configuration, OAuth redirect policy, signed webhook verification, private receipt storage, live Supabase/RLS verification.
- **Acceptance criteria:** No provider password or card data is stored; authorization ownership is scoped to the instructor; checkout references the intended family/student/Course and amount; duplicate/out-of-order events are safe; declined, pending, refunded, credited, and waived states are explicit; parent and instructor surfaces never claim a payment is complete without a verified provider event.
- **Verification status:** Not implemented; integration remains the final phase after UI approval.
- **Priority:** P1.
- **December 15 follow-up:** Make the next payment action clear during parent enrollment and verify the hosted handoff on iPhone and iPad. Keep demo testing within the existing PayPal/Square scope. [Client meeting context](../TODO.md#client-meeting-context--december-15-recording)

## Forms, waivers, BUDS, and documents

### DOC-01 — Improve instructor document index and PDF discovery

- **Why it matters:** Parents have a dedicated Document history, but teacher access is distributed across Course, student, deck, and submission routes.
- **Current behavior:** Instructor can open signed submissions from Course/student/deck and export BUDS reports; parent history is month-grouped with per-record PDFs.
- **Desired behavior:** Relevant instructor screens expose clear, role-appropriate links for signed forms, BUDS history, and PDF downloads without creating a modal or hidden overlay.
- **User/role affected:** Instructors and parents.
- **Dependencies:** Existing routes, form access policies, branded PDF verification.
- **Acceptance criteria:** A teacher can find a selected student's or Course's saved document from a stable URL; download action names the record/date; loading/error/retry states are visible; signed snapshots remain unchanged.
- **Verification status:** Partially implemented; browser/device verification open.
- **Priority:** P1.
- **Source reference:** Prototype `FORMS-REPORT-01`, `FORM-REVIEW-01`; fifth ticket in `Ticket drafts.md`; `docs/DECISIONS.md` document history decisions.

## Email, text messaging, and notifications

### COM-01 — Define the notification event and channel matrix

- **Why it matters:** The current app supports BUDS pushes and local reminders, while the draft asks for separate teacher/parent notifications without defining events or channels.
- **Current behavior:** Notification preferences cover reminder timing and push/local behavior; no general event catalog is visible.
- **Desired behavior:** A small matrix names event, recipient, channel, timing/timezone, consent, template, retry, and source record for safety, Session, enrollment, form, and approved payment events.
- **User/role affected:** Parents, instructors, and support.
- **Dependencies:** Provider availability, payment decision, user consent, pool/device timezone rules.
- **Acceptance criteria:** Every enabled notification setting maps to an implemented event; unsupported channels are labeled unavailable; duplicate/suppression rules are explicit.
- **Verification status:** Not implemented; requirements open.
- **Priority:** P1.
- **Source reference:** Prototype `HOME-COMMS-01`, `SETTINGS-EMAILS-01`, `TEXT-REPORT-01`; fourth ticket in `Ticket drafts.md`.

### COM-02 — Add notification delivery history and investigation state

- **Why it matters:** Instructors/support need to distinguish not scheduled, sent, delivered, failed, retried, and suppressed.
- **Current behavior:** BUDS reminder function writes `form_reminders_log`; the local daily calendar shows owner-scoped aggregate pending/sent-to-provider/failed counts through migration 27. General delivery history and provider callbacks remain absent.
- **Desired behavior:** Supported automated events create scoped log records with recipient role, event, scheduled/sent time, provider result, failure reason, and retry/deduplication key.
- **User/role affected:** Instructors, parents indirectly, and support.
- **Dependencies:** COM-01, Edge Function/provider callbacks, retention/privacy policy.
- **Acceptance criteria:** A teacher can inspect why a supported reminder did or did not send; logs do not expose unrelated family data; repeated cron runs do not duplicate the same event.
- **Verification status:** Partially implemented for BUDS backend and daily outcome-count UI; migration 27 is local only. Detailed failure reasons, suppression/scheduling events, provider delivery callbacks and general history remain open.
- **Priority:** P1.
- **Source reference:** `supabase/functions/send-form-reminders`, migration 09, prototype `TEXT-REPORT-01`.

## Reports and audit history

### RPT-01 — Add a minimal immutable Activity Log for high-risk changes

- **Why it matters:** Schedule, enrollment, payment status, form review, and branding changes can affect safety, money, or trust.
- **Current behavior:** Billing mutations now have append-only actor/timestamp and before/after history, surfaced on the student payment view. Schedule/form/general activity still has no consolidated Activity Log.
- **Desired behavior:** High-risk mutations append actor, timestamp, entity, action, before/after or result, and affected family/Course context to an access-controlled audit record.
- **User/role affected:** Instructors and support; parents only where a change affects their records.
- **Dependencies:** Data model/migration, all mutation entry points, privacy/retention policy.
- **Acceptance criteria:** Entries are append-only to clients, searchable by relevant entity/date, scoped by role, and generated for approved event types; no audit claim is made for uninstrumented paths.
- **Verification status:** Not implemented.
- **Priority:** P1.
- **Source reference:** Prototype `ACTIVITY-LOG-01`; `REPORTS-MENU-01`.

## Settings, branding, and business administration

### SET-01 — Verify and complete migration-23 white-labeling behavior

- **Why it matters:** Branding affects trust, public pages, authenticated shells, parent context, and generated legal documents.
- **Current behavior:** Branding schema/private bucket are present live; owner/linked-parent/outsider private-logo reads were checked. Full branding UI/PDF output and native behavior remain open; colors are deferred.
- **Desired behavior:** Instructor identity, private logo, student terminology, parent-linked reads, shell/splash labels, and BUDS/signed-form PDFs are consistent and isolated per instructor.
- **User/role affected:** Instructors, parents, and document recipients.
- **Dependencies:** Migration 23 is present; remaining PDF/browser/device verification and security release remediation.
- **Acceptance criteria:** Owner save/reload works; linked parent sees only the relevant instructor brand; unrelated accounts cannot read logo/branding; PDFs use the selected snapshot/identity; empty branding has safe defaults.
- **Verification status:** Live private-logo ownership checked; full branding UI/PDF/native verification remains open.
- **Priority:** P0/V.
- **Source reference:** `docs/sql/23-instructor-branding.sql`, `AGENTS.md` branding status, first two white-labeling requirements in `Ticket drafts.md`.

### SET-02 — Decide whether custom colors and deeper admin settings are in scope

- **Why it matters:** Custom colors and prototype-style settings expand theming/accessibility and maintenance cost.
- **Current behavior:** Business name/logo/terms exist locally; colors, locations, lesson types, email/text settings, cleanup, and support tools do not.
- **Desired behavior:** A decision defines the minimum business administration surface and contrast/branding rules.
- **User/role affected:** Instructors and their parent families.
- **Dependencies:** Branding verification, design principles, marketing decision.
- **Acceptance criteria:** Approved settings have an owner, persistence model, access policy, and non-goals; unsupported prototype settings are explicitly deferred.
- **Verification status:** Blocked on user decision.
- **Priority:** D/P2.
- **Source reference:** Prototype `SETTINGS-MENU-01`, `SETTINGS-ACCOUNT-01`; `Ticket drafts.md` white-labeling/maintenance tickets.

## Parent/customer portal and public acquisition

### PORTAL-01 — Finish public discovery and enrollment handoff

- **Why it matters:** The public instructor page is the best current path for a new family, but production URL, policy copy, and platform links remain incomplete.
- **Current behavior:** Opt-in public page lists Courses, price, schedule, location, slots, course code, and registration links; app download links appear only when configured.
- **Desired behavior:** A visitor understands the offering and can enter enrollment with clear policy/disclosure, slot, timezone, price, and account-confirmation expectations.
- **User/role affected:** Prospective and current parents; instructors publishing a page.
- **Dependencies:** Branding, environment URLs, enrollment policy decision, live Auth confirmation.
- **Acceptance criteria:** Public URL works off-device; unavailable/full/stale slots are explained; registration preserves the selected Course/slot across account confirmation and retry; no store link appears without a real URL.
- **Verification status:** Partially implemented; live/browser verification open.
- **Priority:** P1.
- **Source reference:** Prototype `HOME-DAILY-01`, `CAL-DATE-01`; first candidate section in `Ticket drafts.md`; `TODO.md` R1/C2/C6.
- **December 15 follow-up:** Check that a first-time family can reach the correct instructor and Course through a shareable instructor link or Course code. Scope the proposed location-based Explorer separately from those entry points. [Client meeting context](../TODO.md#client-meeting-context--december-15-recording)

### PORTAL-02 — Decide whether to expand the public page into marketing

- **Why it matters:** Gallery/lightbox, testimonials, FAQ, custom slug/domain, and preview/publish add value only if acquisition is a near-term goal.
- **Current behavior:** Public page is a lightweight instructor/course preview with published/private toggle.
- **Desired behavior:** A decision states whether SplashPass needs a marketing site, a course catalog, or only a trustworthy enrollment page.
- **User/role affected:** Instructors and prospective parents.
- **Dependencies:** Branding/colors, marketing plan, content ownership, public URL.
- **Acceptance criteria:** Scope, content responsibilities, publish review, and privacy/data exposure are documented before implementation.
- **Verification status:** Blocked on user/content decision.
- **Priority:** D/P2.
- **Source reference:** Reference candidate section in `Ticket drafts.md`; prototype `SETTINGS-MENU-01` customer-page pattern.

## Instructor operations and teaching/progress

### TEACH-01 — Decide whether structured teaching progress is a product requirement

- **Why it matters:** Progress notes/photos are useful, but SplashPass may need a durable teaching model distinct from BUDS, attendance, and financial status.
- **Current behavior:** Instructor posts freeform notes/photos after Sessions; parents view a timeline and can cheer. No skills/rubric/goal model exists.
- **Desired behavior:** Product owner and instructor define whether to add milestones, skills, assessments, lesson notes, or instructional guidance, and what parents should see.
- **User/role affected:** Instructors, parents, and students indirectly.
- **Dependencies:** Instructor discovery, student terminology/branding, data retention and privacy, poolside usability.
- **Acceptance criteria:** A written model names the minimum record, author, Course/Session scope, parent visibility, edit/delete rules, and explicit non-goals.
- **Verification status:** Not a prototype gap; requires product discovery.
- **Priority:** D/P1.
- **Source reference:** Prototype scope boundary in `docs/reference/prototype-app-map.md`; current `progressLogs.ts`/`InstructorProgressLogPage`.

### TEACH-02 — Improve poolside/offline reliability for progress capture

- **Why it matters:** Pool connectivity can be unreliable, and media loss is costly to families and instructors.
- **Current behavior:** Failed multi-photo uploads clean up partial objects and allow retry; no durable queue survives restart/offline state.
- **Desired behavior:** If approved, a native-safe queue shows pending/retry/sent state and deduplicates uploads across restarts.
- **User/role affected:** Instructors using the live deck; parents viewing progress.
- **Dependencies:** Device target, storage model, native queue design, privacy/security review.
- **Acceptance criteria:** A network interruption does not lose a captured note/photo; retries are idempotent; pending state is visible; orphan cleanup is bounded and observable.
- **Verification status:** Deferred enhancement; not implemented.
- **Priority:** P2.
- **Source reference:** `TODO.md` deferred offline upload queue; `docs/sql/20-progress-log-photos.sql`.

## Authentication, roles, and permissions

### AUTH-01 — Verify live Auth redirects and role isolation

- **Why it matters:** Local role routing cannot prove real email confirmation, recovery, and cross-account access behavior.
- **Current behavior:** Email/password auth, recovery/change-password, one role/profile, role redirects, and pending invite handling exist.
- **Desired behavior:** Real confirmation/recovery links return to the intended Course/enrollment or password flow; parent/instructor route corrections are safe.
- **User/role affected:** All users.
- **Dependencies:** REL-01; Supabase Auth redirect configuration; separate test browsers.
- **Acceptance criteria:** Confirmation in another browser preserves the intended invite/slot; password reset works; signed-out/public routes remain accessible only where intended; no role can load the other role's private routes.
- **Verification status:** Local browser pass; live email/Auth verification open.
- **Priority:** P0.
- **Source reference:** `docs/FEATURE_CHECKLIST.md`; `AuthForm.tsx`; `useRoleHomeRedirect.ts`.

### AUTH-02 — Decide whether phone-first/passwordless auth is needed

- **Why it matters:** The prototype uses a phone-oriented login pattern, but adding it introduces provider, recovery, rate-limit, consent, and account-linking complexity.
- **Current behavior:** SplashPass uses email/password and recovery; no SMS/4-digit login.
- **Desired behavior:** A decision either keeps the current model or defines a phone-first migration and account-recovery policy.
- **User/role affected:** Prospective parents and instructors.
- **Dependencies:** Product conversion evidence, SMS provider, privacy/consent policy.
- **Acceptance criteria:** Decision records why the chosen auth model fits SplashPass and what happens to existing accounts; no candidate ticket implies implementation until approved.
- **Verification status:** Blocked on user decision.
- **Priority:** D/P2.
- **Source reference:** Authentication comparison finding in `Ticket drafts.md`; prototype comparison notes.

## Mobile and platform

### MOB-01 — Complete Android critical-flow verification

- **Why it matters:** The shipped mobile shell can fail on permissions, WebView downloads, alarms, or external links even when the browser works.
- **Current behavior:** Capacitor Android shell, native notifications, file/photo input, PDF generation, and external links are implemented locally; Android is unpublished.
- **Desired behavior:** A release-like Android build completes sign/submit, photo capture, PDF save/share, external checkout, reminders, push, and back navigation.
- **User/role affected:** Parents and instructors on Android.
- **Dependencies:** Build environment/device, real public URLs, OneSignal/cron, Supabase target.
- **Acceptance criteria:** Device evidence records OS/build; denied permissions produce accurate recovery; no false success on PDF/payment/push; `npx cap sync android` follows web build.
- **Verification status:** Open — device verification.
- **Priority:** P0.
- **Source reference:** `TODO.md` C10; eighth ticket in `Ticket drafts.md`; `docs/FEATURE_CHECKLIST.md` Android section.

### MOB-02 — Decide iOS release scope

- **Why it matters:** The draft mentions Android and iOS, but the project card says the app ships as Android and current store URLs are not configured.
- **Current behavior:** iOS dependency exists in `package.json`, but no completed iOS release/device verification is recorded.
- **Desired behavior:** A decision names Android-only, web-plus-Android, or a funded Android+iOS release target and verification schedule.
- **User/role affected:** Product owner, instructors, parents.
- **Dependencies:** Release plan, Apple developer/device access, native notification/PDF/camera requirements.
- **Acceptance criteria:** Supported platforms and “coming soon” copy match real store URLs and tested capabilities.
- **Verification status:** Blocked on product/release decision.
- **Priority:** D/P2.
- **Source reference:** `AGENTS.md` project card/open tasks; mobile ticket in `Ticket drafts.md`.

## Intentional non-goals for the current product direction

These are recorded so they are not accidentally created as TODOs from the prototype comparison:

- Direct card handling, provider passwords, and SplashPass-side money movement remain outside the payment decision. Hosted PayPal/Square checkout, provider authorization, and signed webhooks are approved as a later integration phase after the UI and persistence contracts are complete; autopay and broader reconciliation still require a separate decision.
- Passwordless SMS/4-digit login and dual-role account switching are not required by current evidence.
- The prototype's full administrator report catalog, mailing labels, duplicate merge, cleanup/reset, support menu, and staff forms are not launch requirements without a demonstrated SplashPass need.
- A full multi-location entity, drag-to-reschedule school-wide calendar, and parent self-booking/rescheduling are not implied by the existing slot preview; they require decisions first.
- Prototype administrative reports do not replace SplashPass teaching/progress goals. Structured evaluation and instructional guidance, if approved, must be designed from instructor/family needs.

## Four-ticket implementation follow-up — 2026-12-07

### PAY-04 — Deploy and verify student billing and documents

- **Why it matters:** Local fixture checks do not prove live private storage, provider delivery or native downloads.
- **Current behavior:** Student-specific prices, per-Session plans, record/provider separation, document settings/PDFs and private receipt metadata are implemented in migration 25 and role-protected URL screens.
- **Desired behavior:** Deploy the verified local client/security fix; retire exposed keys, add trusted upload validation, verify signed-URL expiry, real branded PDF output and Android/iOS download/share. Migrations 24/25/26 and targeted live owner/parent/outsider reads/writes, saved plans and private receipt/logo access are complete.
- **User/role affected:** Instructors and parents.
- **Dependencies:** REL-01/02, migration 23 branding, private storage, future trusted provider events.
- **Acceptance criteria:** Historical invoices remain unchanged; future untouched invoices reprice; unrelated families cannot read receipts; provider confirmation cannot be forged by a browser.
- **Verification status:** Local PGlite/browser/PDF inspection and live Auth/billing RLS/private receipt/logo checks completed; all synthetic fixtures removed. Deployed credential exposure, raw-upload validation, web rollout, provider/device verification remain open. See [security assessment](SECURITY_CHECKLIST_2026-12-07.md).
- **Priority:** P1.
- **Source reference:** [Implementation and assumptions](BILLING_AND_GROUP_SESSIONS.md).

### SCH-05 — Verify rule-owned group Session capacity live

- **Why it matters:** A shared final place must have one winner across real concurrent clients.
- **Current behavior:** Migration 24 supports weekly-rule capacity, one-on-one defaults, 5–60 minute full Sessions, remainder display, aggregate parent/public availability and shared assignment checks.
- **Desired behavior:** Run two real parent connections against the last group place; verify exception conflicts, legacy Courses and instructor capacity reductions.
- **User/role affected:** Instructors and parents.
- **Dependencies:** REL-01/02; migration 24.
- **Acceptance criteria:** No overbooking, partial Session, silent eviction or conflicting student assignment; old one-on-one Courses remain usable.
- **Verification status:** Local final-place/rollback/replay and browser views checked. Two real authenticated parent HTTP requests raced for one remaining group place: exactly one succeeded and one failed full. Weekly live capacities/full Sessions were checked; broader live exception conflicts and native behavior remain open.
- **Priority:** P1.
- **Source reference:** [Implementation and limits](BILLING_AND_GROUP_SESSIONS.md).

## December 8 meeting checklist — requested additions recorded 2026-12-09

The source excerpts below are from Caleb's December 8 chat checklist, supplied in this chat and explicitly requested for addition on December 9. They are source evidence for backlog work, not instructions to execute integrations or proof of implemented behavior. The seven-item index is in [TODO.md](reference/previous-backlog.md#december-8-meeting-checklist--added-2026-12-09); the calendar request extends SCH-01 above. Unspecified owners and deadlines remain unset. Acceptance criteria below describe proposed completion checks; unresolved product choices are named explicitly.

### PAY-05 — Support the requested 50/50 payment schedule

- **Why it matters:** Families and instructors need an explicit enrollment payment and a remaining balance due before instruction begins.
- **Current behavior:** Course create/edit now saves a configurable manual schedule; parent code enrollment and instructor Course details show the estimate, upfront/later totals, and installment timing. See [billing assumptions](BILLING_AND_GROUP_SESSIONS.md#pricing-and-plan-ownership).
- **Desired behavior:** Offer the requested schedule as a configurable example: 50% at enrollment and 50% before classes begin.
- **Acceptance criteria:** Instructor and parent see both amounts and due dates; percentages total 100%; actual payment collection stays with the external provider and manual records remain distinct from provider confirmation.
- **Open questions:** A one-week, one-day, or first-day deadline can be selected; instructor policy and actual payment arrangements remain manual. An omitted Course date range estimates one Session until dates are supplied.
- **Verification status:** Implemented locally and migration 32 is applied to the connected project. Build/lint pass; authenticated visual enrollment verification and release remain open.
- **Source evidence:** Caleb, 2026-12-08 10:10 AM: "sheduled payments 50% en cuanto te inscribes, y el 50% antes de que empiezen las clases."
- **Additional evidence:** [09:50 walkthrough](reference/prototype-app/2026-12-10-walkthrough-transcript.txt), 00:13:43–00:15:18 and 00:28:27–00:29:19; 2026-12-10 Course payment reference image. Supports family-visible manual percentage/amount splits and due-now, one-week, one-day, or Course-start timing.

### PAY-06 — Complete customizable payment plans

- **Why it matters:** The 50/50 example must not force every instructor to use the same split.
- **Current behavior:** Enrollment-scoped plans still support percentage or fixed stages for an explicitly selected Session. A separate Course-level manual guide supports one to six percentage/fixed installments and enrollment or first-Course-day triggers.
- **Desired behavior:** Instructors can configure the supported amounts/percentages and deadlines, and parents can read the agreed plan.
- **Acceptance criteria:** Course splits validate to 100% or the estimated Course total; the example is supported without being the only option; existing selected-Session invoice snapshots remain unchanged. Payments remain manual.
- **Open questions:** Estimate can be provisional when Course end dates are omitted. Autopay, generated obligations and recurring charges are not implied.
- **Verification status:** Course-level UI and migration 32 implemented locally and applied to the connected project. Build/lint pass; authenticated browser path remains open.
- **Source evidence:** Caleb, 2026-12-08 10:11 AM: "customizable payments plans"
- **Additional evidence:** [09:50 walkthrough](reference/prototype-app/2026-12-10-walkthrough-transcript.txt), 00:13:43–00:15:18 and 00:28:27–00:29:19; 2026-12-10 Course payment reference image.

### PAY-07 — Support invoice format or logo customization

- **Why it matters:** Instructors need documents that use their own business identity or existing format.
- **Current behavior:** Structured invoice/payment-record settings, a shared private logo and generated PDFs exist locally. Arbitrary uploaded invoice templates are not implemented. PAY-04 owns deployment, real branded-PDF and device verification.
- **Desired behavior:** An instructor can use their own invoice format or upload a logo for generated documents, according to the format workflow selected after discovery.
- **Acceptance criteria:** Demonstrate the selected customization path in a generated downloadable document; preserve recorded invoice amounts and distinguish generated payment records from attached provider receipts. Reuse PAY-04 for release verification rather than duplicating it.
- **Open questions:** Does "formato" mean an editable template, a background/layout, or a finished document attachment? Which file formats and editable fields are required? Do not treat structured settings as support for arbitrary template uploads.
- **Verification status:** Existing structured/logo path is partial coverage; the requested format-upload path needs definition.
- **Source evidence:** Caleb, 2026-12-08 10:11 AM: "invoice que suban su formato o que puedan subir sus logos"

### INT-01 — Connect with ChatGPT

- **Why it matters:** Instructors want an assistant entry point into the app's operational workflows.
- **Current behavior:** No ChatGPT integration was found in the local source review.
- **Desired behavior:** Define and build the approved ChatGPT connection after documenting feasibility and the allowed operations.
- **Acceptance criteria:** First document account/plan requirements, authentication, role-scoped permissions and supported operations; then verify the selected workflow against app records. These are implementation planning checks, not claims about current ChatGPT capabilities.
- **Open questions:** Which operations should launch first, and which require confirmation? The meeting discussed schedule queries, attendance and rescheduling, but no complete integration contract was settled. Do not assume general assistant access to family records or unrestricted schedule changes.
- **Verification status:** Requested feature; discovery and implementation remain open.
- **Source evidence:** Caleb, 2026-12-08 10:11 AM: "conectar con chatgpt". Supporting [meeting transcript](</Users/caleb/Movies/2026-12-08 09-48-46/2026-12-08 09-48-46-transcript.txt>), P01/SPK_2 at 00:15:43: "ChatGPT habla con la aplicación".

### FAM-03 — Add a waitlist

- **Why it matters:** Interested families need a path when an offering has no suitable place available.
- **Current behavior:** Enrollment capacity and available slots exist; no dedicated waitlist workflow was found in the local source review. Broader student-lifecycle policies remain in FAM-02.
- **Desired behavior:** Define and add a waitlist connected to the relevant instructor/offering.
- **Acceptance criteria:** After policy approval, families can register interest and the owning instructor can review it; waitlisting does not silently enroll a student or consume a confirmed place. These are proposed implementation checks; the original checklist supplies only the feature name.
- **Open questions:** Course-level or time-slot-level list? Who can add/remove entries? What ordering, notification and promotion process applies? Automatic promotion is not assumed.
- **Verification status:** Requested feature; policy and implementation remain open.
- **Source evidence:** Caleb, 2026-12-08 10:12 AM: "waitlist"
- **December 15 follow-up:** Define a shareable future-season waitlist with multiple location preferences and a time window. Evaluate prompting the instructor to send an email and in-app alert when an opening matches. Confirm matching, ordering and promotion rules before implementation. [Client meeting context](../TODO.md#client-meeting-context--december-15-recording)

### SCH-06 — Define and complete the booking workflow

- **Why it matters:** "Booking" is a separate checklist request whose intended scope must be distinguished from the existing enrollment flow.
- **Current behavior:** Course-code/public-page enrollment, recurring slot selection and atomic capacity/conflict checks exist. General parent self-booking/rescheduling is not implemented.
- **Desired behavior:** Define the intended booking journey, then reuse or extend enrollment and availability for the approved scope.
- **Acceptance criteria:** First record who books, what is booked (Course enrollment, recurring slot or individual Session), where the journey starts and what confirmation means. The approved flow then preserves student/Course/time context, respects capacity/conflicts and explains stale availability without duplicate bookings.
- **Open questions:** Is this easier initial enrollment, individual Session booking, instructor booking on behalf of a family, or parent rescheduling? Cancellation, payment and notification behavior must be agreed if the scope adds schedule mutations; see SCH-03.
- **Verification status:** Requested feature; detailed booking scope remains open. Existing enrollment support is not evidence that this request is complete.
- **Source evidence:** Caleb, 2026-12-08 10:13 AM: "booking"
