# SplashPass structured gap analysis and implementation plan

**Date:** 2026-12-03
**Status:** Planning only. No application code was changed for this analysis.
**Current-state basis:** the working tree, including its uncommitted changes, is the source of truth for local capability. `origin/main` is not deployment evidence.

## Executive summary

SplashPass is already a coherent swim-session product locally. Its strongest implemented loop is domain-specific: an instructor creates a Course and scheduled Sessions, a parent enrolls a student with a six-character code, the parent signs required forms and the daily BUDS check-in, the instructor runs a live roster with attendance and health clearance, and the instructor can publish progress notes/photos that the family can cheer.

The supplied prototype is a different kind of product. The captured evidence is centered on administrator operations: recurring schedule blocks, locations, student/account records, fees, invoices, balances, communications, forms administration, operational reports, and audit history. It is useful as a reference for reducing administration, but it is not a complete product specification for SplashPass and it does not show SplashPass's teaching/progress loop.

The recommended direction is therefore:

- Close release and live-verification gaps before expanding the product surface.
- Build the payment UI first, then add a provider-neutral record model and hosted PayPal/Square checkout with provider authorization and signed webhooks. Keep money movement and card data with the external provider and do not imply verification before a valid provider event.
- Improve schedule visibility, family context, notification observability, and document/report discoverability where these directly reduce instructor administration or parent friction.
- Preserve BUDS, attendance, progress logs/photos, and future structured teaching records as SplashPass-specific capabilities rather than replacing them with the prototype's management-heavy model.
- Treat passwordless SMS login, autopay/provider settlement, gift certificates/packages, mailing labels, duplicate merging, and the prototype's broad support/report suite as later or out-of-scope unless a product decision changes that.

Update 2026-12-07: migrations 24/25/26 and targeted live Auth/billing isolation, private Storage and concurrent group enrollment were verified with disposable data. Web deployment, broader forms/auth/email/push, provider integration and Android behavior remain open. The [security assessment](SECURITY_CHECKLIST_2026-12-07.md) records deployed credential exposure and upload validation as release blockers.

## Source and classification rules

Sources used:

- Current application source under `src/`, Supabase migrations under `docs/sql/`, and the Edge Function under `supabase/functions/`.
- Existing status and verification documents: `TODO.md`, `docs/FEATURE_CHECKLIST.md`, `docs/CODEBASE_MAP.md`, `docs/database-schema-reference.md`, `docs/DECISIONS.md`, `docs/DESIGN_PRINCIPLES.md`, and recent entries in `docs/LOG.md`.
- Prototype evidence and stable IDs in [`docs/reference/prototype-app-map.md`](reference/prototype-app-map.md).
- Candidate requirements and product topics in [`Ticket drafts.md`](../Ticket%20drafts.md).
- `git status` and the recent local commit history, checked on 2026-12-03.

Classification meanings:

- **Already implemented:** local source provides the capability with an identifiable route, component, API, or migration.
- **Partially implemented:** a local slice exists, but persistence, workflow depth, roles, or coverage is incomplete.
- **Missing but relevant:** not found after code/documentation review and aligned with SplashPass's product direction.
- **Missing and probably unnecessary:** present in the prototype but not justified by current product direction or release value.
- **Intentional product difference:** a deliberate SplashPass behavior or teaching-domain capability that should not be judged against the prototype.
- **Needs user decision:** scope, policy, or product-model uncertainty prevents responsible implementation.
- **Needs live/browser/device verification:** local implementation exists, but evidence is insufficient for release confidence.

Priority meanings:

- **P0:** release blocker, safety/access risk, or deployment prerequisite.
- **P1:** high customer or instructor value after release foundations.
- **P2:** useful enhancement with meaningful scope or dependency cost.
- **D:** decision before implementation; priority is not assigned until the decision is made.
- **V:** verification-only work; do not create a feature TODO unless verification finds a defect.

## 1. Current-state audit

### Module inventory

| Module | Current local evidence | Current state |
|---|---|---|
| Release foundation and environments | `TODO.md` R1/C10/Q6; `vite.config.ts`; `docs/sql/README.md`; `package.json` | Migrations through 26 and targeted billing/Storage/concurrency checks are complete live; web security rollout, broader live form/auth checks, email/push and device behavior remain open. |
| Scheduling, Sessions, and locations | `InstructorAgendaPage`, `InstructorCreateCoursePage`, `InstructorEditCoursePage`, `CourseDetailSchedulePanel`, `src/lib/api/courseSchedule.ts`, `courseSlots.ts`, migrations 03/12/16/18 | Recurring weekly rules, seasons, pool time zones, slot assignments, open-day claims, Day/Week/Month instructor calendar, BUDS-first daily alerts, recurring available places, and single-date exceptions are implemented locally. Location is free text; there is no location entity or school-wide calendar. |
| Students, enrollments, and family accounts | `children.ts`, `enrollment.ts`, parent swimmer/course pages, instructor swimmer pages, migrations 01/02/13/15/18 | Parent-linked students, instructor rosters, course-code enrollment, atomic capacity/slot claims, search, health notes, and account contact phone are present. A unified family/account workspace, sibling operations, waitlist, archive, duplicate cleanup, and account-level finance record are not. |
| Payments, fees, invoices, and balances | `src/lib/api/billing.ts`, payment URL screens, migrations 24/25 | Student price overrides, Session payment plans, persisted records/reports, structured PDFs and private receipt metadata are implemented locally. Targeted live billing/receipt access and persistence checks passed. Web deployment, security remediation, provider OAuth/checkout APIs/signed events and device verification remain open. |
| Forms, waivers, BUDS, and document history | `forms.ts`, form builder/submission pages, parent questionnaire, `ParentDocumentHistoryPage`, `SignedDocumentHistory`, BUDS PDF services, migrations 07/10/21 | Custom forms, course assignment, signatures, date-aware BUDS, instructor review, historical parent downloads, and BUDS exports are implemented locally. The broad administrator form-report workflow, bulk ZIP/analyzed summaries, and staff forms are not. |
| Email, text messaging, and notifications | `notificationPreferences.ts`, local alarms, OneSignal integration, `send-form-reminders`, notification settings | Per-user reminder preferences, local Session alarms, and server BUDS reminder logic exist. The local daily calendar includes owner-scoped BUDS attempt counts via migration 27. Production delivery, general history, email/SMS composition, templates, inbound replies, and distinct event catalogs are absent or unverified. |
| Reports and audit history | BUDS daily/weekly/monthly reports, instructor submission/PDF views, payment-demo reports, attendance and progress timelines | Domain-specific health/document/progress views exist. A general operational report center, account/financial reports, exports, and immutable Activity Log are missing. |
| Settings, branding, and business administration | `Settings`, instructor account, public-page settings, `InstructorBrandingPage`, `BrandingContext`, migration 23 | Notification settings, external payment links, public-page settings, business name/logo/student terms, and linked parent branding are implemented locally. Migration 23 and branded PDF/browser verification remain open; colors, locations, lesson types, email/text administration, cleanup, and support tools are not present. |
| Parent/customer portal and public acquisition | Parent shell, Today, Swimmers, Courses, Course detail, enrollment, public instructor page, migration 17 | Mobile-first authenticated parent portal, code enrollment, course/session preview, forms, document history, progress feed, external checkout links, and opt-in public instructor/course page exist. There is no general self-scheduling, rescheduling, policy/disclosure funnel, gallery/lightbox, testimonials/FAQ, or full public marketing site. |
| Instructor operations and teaching/progress | Agenda, live Session/deck roster, attendance, BUDS clearance, progress log/photos, cheers, custom forms | Pool-deck workflow and lightweight progress communication are strong. Structured skill evaluation, milestones, instructional notes, lesson plans, teaching guidance, and progress analytics are not implemented; these are SplashPass-specific product opportunities, not prototype gaps. |
| Authentication, roles, onboarding, and permissions | `AuthForm`, `AuthContext`, `auth.ts`, `useRoleHomeRedirect`, role shells, migrations 01/15/18/21/22/23 | Email/password signup/sign-in, password recovery, one role per account, role redirects, invite preservation, parent/instructor RLS paths, and onboarding to branding exist locally. Live redirect/email/RLS verification remains open; passwordless SMS/4-digit login is not present. |
| Mobile and platform behavior | Capacitor Android shell, `NativeNotificationEngine`, local notifications, file input/photo flow, external links, PDF generation | Web and Android packaging paths exist; local browser verification covers some responsive flows. Android device behavior, native permissions, PDF save/share, camera, exact alarms, push, and external checkout need a device pass. iOS is not released or verified. |

### What is already working locally

The current source and log support these as implemented locally, subject to the verification boundary above:

- Course creation/editing with price, payment notes, pool time zone, recurring schedule, seasons, capacity and rule-owned one-on-one/group Session validation.
- Course code enrollment with capacity enforcement, retry-safe enrollment, slot claims, and parent course/session previews.
- Instructor agenda, course roster, live deck attendance, BUDS clearance, health notes, signed-form access, and next-student progress logging.
- Parent Today, Swimmers, Courses, Course detail, enrollment, profile editing, BUDS/waiver signing, progress activity, cheers, and document history.
- Custom form/questionnaire templates, course assignment, instructor submission review, signature capture, and BUDS PDFs/reports.
- External payment-link settings, course-linked pricing, development-only parent payment walkthrough, and demo instructor payment center/reports/settings.
- Opt-in public instructor pages with public course/session price, schedule, location, open slots, and enrollment links.
- Local notification scheduling, OneSignal registration path, server BUDS reminder function, and notification preferences.
- White-label business name/logo/student terms behind migration 23, with local parent-linked branding behavior.

### SplashPass teaching/progress capabilities

These belong to SplashPass's product identity even though they are not evidenced in the prototype:

- Attendance and pool-deck readiness via BUDS, including safety flags and parent/instructor status visibility.
- Instructor progress notes and up to five photos per post, parent timeline, and family cheers.
- Student context for health notes, forms, attendance, prior progress, and the current Session.
- Future structured teaching records: skill/milestone evaluation, goals, instructional notes, and parent-readable progress summaries. These need a product decision and design before implementation; do not infer them from the prototype's operational reports.

## 2–3. Reference comparison and gap report

The evidence IDs below are defined in the prototype map. Rows are grouped by the SplashPass module that would own a decision or implementation.

| Module | Reference evidence | Current SplashPass state | Gap | Classification | Priority | Recommendation |
|---|---|---|---|---|---|---|
| Release foundation | Existing `TODO.md` R1/C10/Q6; migrations through 26 | Local code/build/fixtures and targeted live billing/Storage/concurrency verification exist | Web security rollout, broader form/Auth redirects, email, push and device release gate | Needs live/browser/device verification | P0 | Run the target-environment release pass before adding broad operational features. |
| Scheduling | `HOME-DAILY-01`, `CAL-DATE-01`, `WEEKLY-DETAILS-01`, `SCHEDULE-ADD-01` | Instructor Day/Week/Month calendar, Course/location filters, per-Session roster links, recurring available-place assignment and date exceptions exist locally | No school-wide multi-instructor calendar, recurring-block wizard, one-off bookings or drag-to-reschedule workflow | Partially implemented | P1 | Release migration 27 and the updated calendar/reminder function, then verify live behavior; broader rescheduling remains a separate decision. |
| Scheduling | `WEEKLY-DETAILS-01`, `SCHEDULE-ADD-01` | Parent can see scheduled course/session details and available recurring slots before enrollment | No general parent self-booking, rescheduling, sibling sequencing, or preferred-time alerts | Missing but relevant | D | Decide whether SplashPass remains instructor-scheduled or becomes a self-booking platform. |
| Locations | `SETTINGS-MENU-01`, `SCHEDULE-ADD-01`, `HOME-DAILY-01` | Course and schedule rows have free-text location/location detail | No reusable location records, maps, parking, access instructions, or multi-location administration | Missing but relevant | D | Start with structured location detail/parking only if families need it; defer a location entity until multi-location operations are real. |
| Students | `STUDENTS-01` | Parent and instructor student lists, search, profiles, enrollment status, health notes, and course context exist | No archive, duplicate merge, mailing labels, unformatted export, waitlist, or account-check workflow | Partially implemented | P2 | Add only the family/account actions that reduce current support work; leave office-data cleanup tools later. |
| Family accounts | `ACCOUNT-DETAILS-01`, `ACCOUNT-DETAILS-02` | Parent account and linked students exist, but finance is mostly course-scoped/demo | No unified family record containing contacts, all Sessions, balances, payments, notes, forms, and communications | Missing but relevant | P1 | Define a read-only family workspace first; add finance sections only after payment scope is decided. |
| Enrollment | `HOME-DAILY-01`, `SCHEDULE-ADD-01` | Six-character course code, public course preview, slot preview/claim, capacity, retry-safe atomic enrollment | No policy/disclosure acknowledgement, waitlist, staff booking, or phone-first funnel | Partially implemented | P1 | Reduce enrollment friction and add explicit policies if required; do not copy passwordless auth without a decision. |
| Payments | `SETTINGS-FEES-01`, `ACCOUNT-DETAILS-01`, four-ticket implementation 2026-12-07 | Persisted student/Course billing, Session stages, invoice snapshots, structured PDFs, private receipts and separate provider status | Web deployment/security remediation, provider integration, reminders, credits and native downloads | Implemented; targeted live billing/Storage checks passed | P1 | Follow PAY-04 and the billing implementation notes before release. |
| Payments | `SETTINGS-FEES-01` | PayPal/Square provider setup and external handoff are documented in the UI; no provider API calls exist | No real authorization, hosted checkout, signed webhooks, automatic verification, or reconciliation | UI preview / integration planned | P1 | Implement hosted provider checkout and signed events only after persistence, ownership, and provider configuration are approved; keep card data and provider passwords out of SplashPass. |
| Payments | `SETTINGS-FEES-01` | Billing settings now identify deposits, accrual, sibling discounts, packages, and gift certificates as later finance decisions | No records or workflows for these features | Discovery / deferred | D/P2 | Keep these as later product decisions until the core provider flow and balance semantics are settled. |
| Forms | `FORMS-REPORT-01`, `FORM-REVIEW-01` | Form builder, course assignment, parent signing, instructor review, saved history, PDFs, and BUDS reports exist | No broad admin form report with year/review filters, bulk ZIP, analyzed summaries, staff forms, or reviewer audit history | Partially implemented | P2 | Improve teacher document discovery and review status before building batch administration. |
| Documents | `FORMS-REPORT-01`, existing parent document history | Parent document history is dated/month-grouped with per-record PDFs; instructor signed forms are reachable from student/course/deck views | Teacher downloads are not a unified report/archive; native save/share remains unverified | Partially implemented | P1/V | Keep the existing history model, add clear teacher download affordances, and verify browser/device output. |
| Communication | `HOME-COMMS-01`, `SETTINGS-EMAILS-01`, `TEXT-REPORT-01` | Local BUDS push reminder, local Session alarms, phone call action, and notification preferences exist | No email/SMS composer, templates, invoice messages, conversation view or general delivery log; local BUDS outcome counts are available | Missing but relevant | P1 | First define event/channel ownership and add notification logs; add outbound messaging only after provider/consent decisions. |
| Communication | `SETTINGS-EMAILS-01` | Reminder timing and BUDS reminder function are modeled locally | No separate teacher/parent event catalog or tested T-7/T-24 payment/session messaging | Partially implemented | D/P1 | Decide which events are launch-critical; avoid promising email/SMS until delivery is configured and observed. |
| Reports | `REPORTS-MENU-01`, `LESSON-STUDENT-REPORTS-01`, `PRINT-WEEK-01` | BUDS reports, signed-form PDFs, progress timeline, attendance, and demo payment reports exist | No general schedule/attendance/financial/utilization report center or printable weekly operational schedule | Missing but relevant | P2 | Add the smallest teacher calendar/roster export that supports operations; defer the full report catalog. |
| Audit | `ACTIVITY-LOG-01` | Supabase and app state changes exist, but no user-facing general Activity Log | No chronological before/after audit trail for schedule, enrollment, payment-status, form review, or message events | Missing but relevant | P1 | Define immutable event fields and audit only high-risk operations first. |
| Settings | `SETTINGS-MENU-01`, `SETTINGS-ACCOUNT-01` | Account, notification, payment-link, public-page, and branding settings exist | No Locations, Lesson Types, Emails/Invoices, Text Messages, cleanup/reset, support, or staff-form settings | Partially implemented | P2 | Build settings around SplashPass workflows, not a copy of the prototype's menu. |
| Branding/public | `SETTINGS-MENU-01`, current branding/public-page code | Business name/logo/student terms and public instructor page exist locally | Custom colors, slug/domain, gallery/lightbox, testimonials/FAQ, preview/publish workflow are incomplete | Partially implemented | D/P2/V | Verify migration 23 and PDFs; decide whether marketing/public-site expansion is a release goal. |
| Parent portal | `ACCOUNT-DETAILS-01`, `HOME-DAILY-01` | Parent Today, student/course views, forms, document history, progress feed, and external checkout links exist | No unified account dashboard, invoices/financial history, self-scheduling, portal policies, or impersonation | Partially implemented | P1/D | Improve the current family journey first; require a decision before self-scheduling or impersonation. |
| Instructor operations | `HOME-DAILY-01`, `WEEKLY-DETAILS-01` | Instructor daily agenda, live deck, course roster, form review, and student detail are implemented | No school-wide command center, book-on-behalf flow, drag scheduling, cancellation/no-show policy engine, or family workspace | Partially implemented | P1 | Prioritize daily Session operations and safe rescheduling over administrative breadth. |
| Teaching/progress | Prototype map scope boundary; current progress APIs/UI | Progress notes/photos, cheers, attendance, BUDS, health notes, and student history are implemented | No structured skills, assessments, lesson plans, milestones, instructional guidance, or progress analytics | Intentional product difference | D/P1 | Define a SplashPass teaching model independently; do not classify it as a prototype omission. |
| Authentication | Candidate findings in `Ticket drafts.md`; `SETTINGS-ACCOUNT-01` | Email/password auth, recovery, one role/account, invite preservation, and profile setup exist | No passwordless SMS/4-digit login or multi-role account switching | Missing and probably unnecessary | P2/D | Keep email/password until phone-first conversion is a confirmed requirement. |
| Permissions | Existing RLS and migrations 15/18/21/22/23 | Role and ownership checks are implemented locally and fixture-verified | Migrations through 26 and billing/receipt cross-account checks passed; broader forms/Auth scope and deployed credential remediation remain open | Needs live/browser/device verification | P0 | Verify with two instructor accounts and two parent accounts before release. |
| Mobile | Android release ticket and `FEATURE_CHECKLIST.md` | Capacitor Android shell, file/photo input, external links, PDF generation, OneSignal/local notification paths | No device proof for camera, PDF save/share, external checkout, push/exact alarms, signing, or offline media | Needs live/browser/device verification | P0 | Run an Android device pass; keep iOS as a decision until an iOS release is funded and configured. |
| Offline | Existing `TODO.md` deferred enhancement | Failed photo uploads clean up and allow retry | No durable offline queue or restart-safe pending media | Missing but relevant | P2 | Keep separate from the reference comparison; design a native queue only if poolside connectivity justifies it. |
| Support/admin breadth | `SUPPORT-MENU-01`, `SETTINGS-MENU-01` | No equivalent support menu, diagnose issues page, user guide, cleanup/reset tools, or testimonials workflow | Prototype has a broader administrative help surface | Missing and probably unnecessary | P2 | Use project documentation and support process first; add in-app support only when usage shows the need. |

## 4. Plan per module

### 4.1 Release foundation and environments

**Objective:** establish trustworthy evidence for the local product before declaring a release or using reference gaps to expand scope.

**Current state:** local builds, fixtures, migrations, browser passes, and targeted checks exist. The branch is dirty and contains work not established on `origin/main`. Migrations through 26 are live; targeted billing/Storage isolation and a real two-parent final-place race passed. Web rollout and credential retirement, upload validation, broader Auth/form access, email/push and Android remain open.

**Relevant reference patterns:** none are a reason to delay release; the prototype's operational breadth increases the value of a stable base but does not replace it.

**Gaps:** deployed credential retirement and clean web rollout, trusted upload validation, deployment configuration, broader form/Auth access, real email confirmation/recovery, push/cron behavior and Android verification. Targeted billing/Storage and final-group-place contention are now verified live.

**Recommended scope:** complete the existing release checklist, record target environment/version evidence, and reconcile the release date/scope decision. Do not add a new product area until the P0 evidence is available.

**Proposed TODO items:** `REL-01` target deployment/migration pass; `REL-02` live RLS/concurrency pass; `REL-03` release evidence and rollback record.

**Dependencies:** target Supabase project, Auth provider settings, Vercel/web origin, OneSignal/cron configuration, Android device/build access.

**Acceptance criteria:** the target environment has documented migration state through 26; two-account isolation and concurrent enrollment are observed; recovery/confirmation and reminders are observed; build/release artifact/version is recorded; unresolved defects have owners.

**Verification method:** `docs/FEATURE_CHECKLIST.md`, target Supabase SQL checks, browser pass with real accounts, Android device pass, and `npm run build` before any implementation change.

**Explicit non-goals:** no new report center, payment integration, or broad marketing work in this phase.

### 4.2 Scheduling, Sessions, and locations

**Objective:** make instructor schedule operations and parent time selection clear without losing pool-time-zone correctness.

**Current state:** Course create/edit stores weekly days, start/end, session duration/slot interval, season dates, location text, capacity, and price. Slots can be assigned per weekday; parents can preview/claim open slots; agenda and deck honor selected dates and exceptions locally.

**Relevant reference patterns:** the prototype's Daily Details, Calendar, Weekly Details, and recurring Add Lessons wizard (`HOME-DAILY-01`, `CAL-DATE-01`, `WEEKLY-DETAILS-01`, `SCHEDULE-ADD-01`) show day/week navigation, availability rows, assignment, location, and week-level actions.

**Gaps:** no reusable location model, drag/reschedule, recurring block wizard, parent reschedule/self-booking, or sibling sequencing. The local instructor calendar now covers Day/Week/Month; duration validation supports 5–60 minutes in five-minute increments.

**Recommended scope:** release and verify the implemented read-oriented instructor calendar and explicit Session roster/recurring assignment access. Separately decide whether parents may book/reschedule. If yes, define conflict, capacity, cancellation, timezone, and payment consequences before implementation. Consider structured location detail before a full location table.

**Proposed TODO items:** `SCH-01` instructor calendar overview; `SCH-02` parent slot-preview refinement; `SCH-03` scheduling policy decision; `SCH-04` location model decision.

**Dependencies:** route builders, schedule/slot RPCs, pool-time-zone helpers, exception semantics, possible payment ledger and notification events.

**Acceptance criteria:** instructor can move from a chosen date/week to a Session and roster; displayed days/times use pool zone; availability and slot conflicts are accurate; any new booking/reschedule policy is explicit and testable.

**Verification method:** browser at phone/desktop widths, DST/time-zone fixtures, live concurrent claims, and Android date/time input only if mobile booking is approved.

**Explicit non-goals:** no drag-and-drop or school-wide schedule mutation until the scheduling policy decision; no copying prototype lesson-type/session-boundary complexity without a concrete use case.

### 4.3 Students, enrollments, and family accounts

**Objective:** reduce family and instructor administrative effort while preserving strict parent/instructor access boundaries.

**Current state:** students are children linked to parents and instructors through Supabase relationships. Parent and instructor lists, search, course context, health notes, enrollment status, and course-level details exist. Enrollment is code-based and retry-safe.

**Relevant reference patterns:** `STUDENTS-01` and `ACCOUNT-DETAILS-01/02` show a student directory, linked siblings, account summary, contact details, portal access, forms, schedule, and financial context.

**Gaps:** no unified family/account workspace, archive/waitlist/duplicate cleanup, mailing/export tools, account checks, or family-wide communications. Parent self-service course withdrawal was intentionally removed.

**Recommended scope:** add a read-only family context view that consolidates linked students, Courses/Sessions, forms, contact, progress, and (if approved) payment status. Add only the student lifecycle actions that real support work requires. Preserve instructor access to historical progress according to the existing policy unless the user changes it.

**Proposed TODO items:** `FAM-01` family workspace; `FAM-02` student lifecycle policy; `FAM-03` enrollment policy/disclosure review.

**Dependencies:** RLS policy design, parent/instructor relationship semantics, payment decision, route/deep-link conventions.

**Acceptance criteria:** a parent can understand all linked students and active Courses from one place; an instructor can find a student and relevant family contact without exposing unrelated families; all operations have explicit role checks and history behavior.

**Verification method:** two-parent/two-instructor live isolation pass, browser deep links/back behavior, duplicate-click handling, and accessibility checks.

**Explicit non-goals:** no parent-view impersonation, duplicate merge, or bulk archival until security/audit requirements are approved.

### 4.4 Payments, fees, invoices, and balances

**Objective:** make payment follow-up understandable without moving money or falsely claiming provider confirmation.

**Current state (2026-12-07):** Migrations 24/25 implement student/Course price overrides, per-Session payment stages, persisted instructor records and separate provider events, structured invoice/record PDFs, private receipt metadata and role-scoped payment/report screens. Provider setup and the development parent walkthrough remain previews; OAuth, provider API checkout and signed webhooks are not connected. See [implementation assumptions and verification](BILLING_AND_GROUP_SESSIONS.md).

**Relevant reference patterns:** `SETTINGS-FEES-01` and `ACCOUNT-DETAILS-01` show fees, deposits, weekly accrual, upcoming fees, sibling discounts, payments/credits/charges, invoices, packages, gift certificates, and account balances.

**Gaps:** target deployment and private Storage verification; provider authorization/hosted-checkout API/signed webhooks; payment reminders; partial allocations and manual credits. Provider integration is approved direction under the 2026-12-03 decision but is not connected locally.

**Recommended scope:** verify and deploy the implemented provider-neutral ledger, Session plans and private receipts; then connect approved provider authorization and signed event delivery. Keep automatic settlement and reconciliation separate.

**Proposed TODO items:** `PAY-01` provider-flow contract; `PAY-02` persistence/live verification; `PAY-03` provider integration; `PAY-04` student billing/document deployment checks.

**Dependencies:** user decision, RLS/storage design, family workspace, notification events, migration numbering and provider-link semantics.

**Acceptance criteria:** an instructor can record a due status and attach a provider-generated receipt; a parent sees only their family's status/receipt; every UI copy distinguishes “recorded in SplashPass” from “paid/verified by provider”; no app action captures money.

**Verification method:** local fixture, live two-account RLS/storage pass, browser reload/persistence, receipt download, and Android external-link/PDF pass. Provider authorization and signed-event delivery remain a separately verified integration phase.

**Explicit non-goals for this implementation:** automatic settlement, autopay, payment-password collection, in-app refunds and automatic reconciliation. Provider webhooks remain future approved integration work.

### 4.5 Forms, waivers, BUDS, and document history

**Objective:** preserve safe, auditable signed-document workflows and make records easy for families and instructors to retrieve.

**Current state:** custom templates/questions, course assignment, parent signatures, daily BUDS, instructor review, parent history, per-record PDFs, and BUDS reports are implemented locally. Migrations 21/22 tighten access; migration 23 changes branding context for PDFs.

**Relevant reference patterns:** `FORMS-REPORT-01` and `FORM-REVIEW-01` show filterable form archives, review state, history, PDF, bulk download, analyzed summaries, and a separate reviewed checkbox.

**Gaps:** instructor-facing document discovery is distributed; no broad form report, batch ZIP/analyzed summary, reviewer history, staff forms, or native PDF save/share verification.

**Recommended scope:** keep the unified parent Document history; add clear teacher entry points and review status where needed; define whether staff forms and batch exports are actually required. Do not change immutable signed records to emulate editable prototype forms.

**Proposed TODO items:** `DOC-01` instructor document index/downloads; `DOC-02` review/audit requirements; `DOC-03` PDF device verification.

**Dependencies:** RLS/migration 21/22/23, PDF branding, storage access, Android/iOS decision.

**Acceptance criteria:** parent and instructor can find the correct saved record, download the correct answers/signature/branding, and see loading/error/retry states; any review change records who/when; saved records remain immutable.

**Verification method:** live parent/instructor access tests, browser PDF inspection, Android PDF save/share and touch-signature test.

**Explicit non-goals:** no form editing of previously signed records; no ZIP/analyzed summary until batch-administration need is confirmed.

### 4.6 Email, text messaging, and notifications

**Objective:** make safety reminders dependable and diagnosable, then add only the communication channels and events the product can support.

**Current state:** per-user reminder preferences, local Session alarms, OneSignal registration, and `send-form-reminders` exist. Local source makes missing BUDS pushes eligible from two hours before the effective assigned Session start until it begins, with cron/deduplication. The daily calendar shows aggregate recorded outcomes through local migration 27, without claiming delivery or scheduled/suppressed states. There is no general notification log or email/SMS composer/history.

**Relevant reference patterns:** `HOME-COMMS-01`, `SETTINGS-EMAILS-01`, and `TEXT-REPORT-01` show email/invoice/text actions, configurable event timing, canned messages, attachments, and chronological/conversation history.

**Gaps:** production delivery verification, notification logs, event ownership, separate teacher/parent channels, message templates, inbound replies, and T-7/T-24 payment/session messages.

**Recommended scope:** first define a notification event matrix and durable delivery log for safety reminders and approved payment/session reminders. Then choose provider/channel support. Do not build a chat-like text report from screenshot evidence alone.

**Proposed TODO items:** `COM-01` event/channel matrix; `COM-02` notification log; `COM-03` delivery verification; `COM-04` email/SMS decision.

**Dependencies:** provider credentials, Edge Function/cron configuration, payment ledger if reminders are included, consent and timezone policy.

**Acceptance criteria:** every supported automated event has recipient, channel, scheduled time, provider result, retry state, and user-visible status; parent and instructor messages are not conflated; unsupported channels are not shown as enabled.

**Verification method:** target Supabase/OneSignal logs, email provider inbox, Android permission/device tests, timezone fixtures, and browser retry/error states.

**Explicit non-goals:** no two-way chat, bulk blasts, or SMS reply workflow until provider, consent, and support ownership are decided.

### 4.7 Reports and audit history

**Objective:** provide the smallest operational visibility needed to run Courses and defend high-risk changes.

**Current state:** BUDS reports, form PDFs, persisted payment reports, attendance and progress timelines exist. Billing now has scoped mutation history; a general report navigator/Activity Log remains absent.

**Relevant reference patterns:** `REPORTS-MENU-01`, `LESSON-STUDENT-REPORTS-01`, `PRINT-WEEK-01`, and `ACTIVITY-LOG-01` show date-ranged operational/financial reports, printable schedules, exports, and before/after audit entries.

**Gaps:** no consolidated schedule/attendance report, manual payment report, utilization report, export contract, or immutable Activity Log.

**Recommended scope:** build audit events alongside any new payment/schedule/status mutations. Add one focused instructor Session/calendar export only if it solves a confirmed workflow. Keep BUDS reports separate from generic finance/operations reports.

**Proposed TODO items:** `RPT-01` audit event model; `RPT-02` focused operational export; `RPT-03` report scope decision.

**Dependencies:** payment/family decisions, database event schema, user/record IDs, privacy policy.

**Acceptance criteria:** selected changes show actor, timestamp, affected Course/student, before/after or resulting status, and source; exports are deterministic and access-controlled; no report implies instructional assessment where none exists.

**Verification method:** live RLS, browser export/PDF, date/timezone cases, and audit replay against controlled fixture data.

**Explicit non-goals:** no nine-destination prototype report suite, annual comparison, or financial analytics until usage justifies it.

### 4.8 Settings, branding, and business administration

**Objective:** let an instructor present a trustworthy business identity and configure real SplashPass behavior without a management-heavy settings maze.

**Current state:** account, notification, payment-link, public-page, and local white-labeling settings exist. Branding migration 23 adds private logo storage and parent-linked reads; colors remain deferred.

**Relevant reference patterns:** `SETTINGS-MENU-01`, `SETTINGS-FEES-01`, `SETTINGS-EMAILS-01`, and `SETTINGS-ACCOUNT-01` show centralized business configuration, identity, payments, notification timing, email presentation, and account security.

**Gaps:** complete branding UI/PDF verification (schema and linked-parent/outsider private-logo access are checked live); custom colors; structured location and lesson-type settings; email/text settings; cleanup/support tools.

**Recommended scope:** verify and stabilize business name/logo/terms first. Add color tokens only with a contrast/accessibility plan. Keep settings grouped by SplashPass use cases: General, Notifications, Payment links/ledger, Branding, Public page, Account.

**Proposed TODO items:** `SET-01` migration 23/branding verification; `SET-02` color decision; `SET-03` settings IA cleanup.

**Dependencies:** live migration, private storage, PDF service, design principles, public-page decision.

**Acceptance criteria:** owner saves identity, linked parent sees correct identity, unrelated parent cannot read it, PDFs use it, and disabled/unconfigured settings do not appear active.

**Verification method:** browser screen pass, two-account storage/RLS pass, PDF output inspection, contrast/accessibility review.

**Explicit non-goals:** no prototype-style cleanup/reset or support menu without a documented operational requirement.

### 4.9 Parent/customer portal and public acquisition

**Objective:** make it easy for a family to discover a suitable Course, enroll a student, complete forms, follow progress, and understand next steps.

**Current state:** parent portal and opt-in public instructor page are implemented locally; public pages expose Courses, price, schedule, location, open slots, and enrollment links. Public download/store links are conditional on configured URLs.

**Relevant reference patterns:** `HOME-DAILY-01`, `CAL-DATE-01`, `ACCOUNT-DETAILS-01`, and candidate requirements in `Ticket drafts.md` suggest mobile-first discovery, account detail, registration, and customer-facing pages.

**Gaps:** phone-first enrollment polish, policies/disclosures, self-scheduling, family financial view, gallery/lightbox/testimonials/FAQ, custom slug/domain, and real published mobile links.

**Recommended scope:** complete the current enrollment/public-page journey and add only the public content that supports trust and conversion. Keep public page and authenticated parent portal separate in permissions and data exposure.

**Proposed TODO items:** `PORTAL-01` enrollment friction/policy pass; `PORTAL-02` public page decision; `PORTAL-03` family home/workspace.

**Dependencies:** branding, scheduling policy, payments, environment URLs, auth confirmation flow.

**Acceptance criteria:** an unauthenticated visitor can inspect an available Course and understand time/location/price, a parent can complete enrollment with retry-safe feedback, and a signed-in parent can find forms/progress/document history without false empty states.

**Verification method:** browser at 390/1280 px, email confirmation in a second browser, public URL/deployment, external-link checks, accessibility and copy review.

**Explicit non-goals:** no customer impersonation, broad marketing CMS, or anonymous access to family/payment data.

### 4.10 Instructor operations and teaching/progress

**Objective:** strengthen the unique SplashPass teaching loop while keeping the pool-deck workflow fast and safe.

**Current state:** live Session roster, attendance, BUDS status, health notes, signed forms, progress notes/photos, family cheers, and student activity history exist. The prototype does not evidence teaching assessment or progress tracking.

**Relevant reference patterns:** use the prototype only for operational context—student context, Session access, and schedule navigation—not as a teaching specification.

**Gaps:** no structured skills/milestones, instructor assessment rubric, lesson plan, instructional guidance, goal tracking, or parent progress summary beyond posts.

**Recommended scope:** decide whether to add a lightweight structured progress model that complements, rather than replaces, freeform progress posts. Start with instructor-authored milestones/observations and parent-readable history only if teaching outcomes are a confirmed product goal.

**Proposed TODO items:** `TEACH-01` teaching model decision; `TEACH-02` structured progress discovery; `TEACH-03` poolside/offline reliability.

**Dependencies:** user/product decision, student terminology/branding, course/session semantics, possible offline queue.

**Acceptance criteria:** if approved, an instructor can record a structured observation in a few poolside taps, the parent sees an understandable historical summary, and the record is scoped to the correct student/Course/Session with clear authorship.

**Verification method:** usability walkthrough with an instructor, phone/device pass, accessibility, live ownership/RLS, and offline/network interruption if media is involved.

**Explicit non-goals:** do not implement prototype-style financial lesson reports as a substitute for teaching progress; do not infer clinical or developmental assessment requirements.

### 4.11 Authentication, roles, onboarding, and permissions

**Objective:** keep account creation, role routing, enrollment invites, and access control predictable and safe.

**Current state:** email/password signup/sign-in, recovery/change password, role tabs, one role per profile, pending invite preservation, instructor branding onboarding, public pages, and role-aware routes exist. Local fixtures cover several edge cases.

**Relevant reference patterns:** the prototype's phone/passwordless login is only a candidate finding; `SETTINGS-ACCOUNT-01` supports standard account/security administration.

**Gaps:** live Auth redirect/email confirmation, two-account RLS proof, role-switching/multi-role behavior, and any phone-first auth.

**Recommended scope:** complete live verification and document the one-role-per-account rule. Consider phone auth only if conversion evidence and provider ownership justify its cost.

**Proposed TODO items:** `AUTH-01` live auth/redirect pass; `AUTH-02` cross-account RLS pass; `AUTH-03` phone-auth decision.

**Dependencies:** target Supabase Auth settings, web origin, migration 21/22/23, release plan.

**Acceptance criteria:** confirmation/recovery links return to the intended flow; parent/instructor cannot read/write another account's records; invalid role/path combinations recover safely; no unverified action is presented as successful.

**Verification method:** real accounts in separate browsers/devices, Supabase policy checks, direct-link/back tests, and Android WebView auth.

**Explicit non-goals:** no dual-role account switching or passwordless SMS implementation without a decision.

### 4.12 Mobile and platform behavior

**Objective:** verify that the web experience's critical safety, document, camera, notification, and external-payment paths work in the shipped platform.

**Current state:** Capacitor Android configuration and native notification/photo/PDF/external-link paths exist; Android is unpublished and iOS is not configured for a release pass.

**Relevant reference patterns:** the reference is desktop/administrative, so it does not define native behavior. The mobile ticket in `Ticket drafts.md` defines the current verification intent.

**Gaps:** Android WebView PDF save/share, touch signature, camera/file capture, external links, notification permission/exact alarms, OneSignal push, and offline behavior; iOS release decision.

**Recommended scope:** run Android verification after the web build and `npx cap sync android`; keep the app “coming soon” until a real store URL exists. Decide separately whether iOS is a supported launch platform.

**Proposed TODO items:** `MOB-01` Android release pass; `MOB-02` iOS scope decision; `MOB-03` offline media decision.

**Dependencies:** Android device/build, real URLs, OneSignal, Supabase function/cron, PDF/storage behavior.

**Acceptance criteria:** device can sign, submit, open external checkout, capture a photo, download/share a PDF, receive/cancel/update reminders, and recover from denied permissions with accurate UI.

**Verification method:** physical Android device with release-like build; iOS only if approved; record OS/version and evidence in `docs/FEATURE_CHECKLIST.md`.

**Explicit non-goals:** no store publication, iOS implementation, or durable offline queue is implied by this plan alone.

## 5. TODO-file convention

The repository currently has one cross-cutting `TODO.md` and several planning drafts, but no module TODO-file convention. This plan adopts one canonical register at [`docs/SPLASHPASS_MODULE_TODOS.md`](SPLASHPASS_MODULE_TODOS.md):

- `TODO.md` remains the release/backlog summary and deployment gate.
- `docs/SPLASHPASS_GAP_ANALYSIS.md` remains the evidence, comparison, scope classification, and roadmap.
- `docs/SPLASHPASS_MODULE_TODOS.md` contains actionable module items with the requested fields and stable IDs.
- `Ticket drafts.md` remains the client/Trello candidate list; it is not the source of truth for implementation status.
- New observations should update the gap report or the relevant module section rather than creating duplicate facts in multiple files.

## 6. Overall phased roadmap

### Phase 1 — Foundational fixes and release blockers

1. Migrations through 26 are verified in the connected project. Deploy the corrected web client, retire exposed credentials and resolve upload-content validation before release.
2. Configure web origin, Auth redirects, public URL, OneSignal/cron, and release environment values.
3. Run two-account RLS/access tests, concurrent enrollment, duplicate-signature, interrupted-network, email-confirmation, and recovery checks.
4. Verify branding settings, parent-linked branding, and branded PDFs.
5. Run the Android pass for signing, PDFs, camera, external links, notifications, and alarms.

Exit gate: release evidence exists for auth, access isolation, enrollment concurrency, forms, notifications, PDFs, and the target platform; open defects have owners.

### Phase 2 — Operational management improvements

1. Deploy and verify the implemented student billing/Session-plan ledger and private receipts (24/25); define approved reminder semantics and complete provider integration separately.
2. Add a notification event/delivery log and confirm parent/instructor event ownership.
3. Release and verify the local instructor calendar and owner-scoped reminder outcome counts (migration 27).
4. Add a minimal immutable Activity Log for schedule/enrollment/payment/form-review changes.
5. Improve teacher document/PDF discovery.

Exit gate: instructors can understand schedules, outstanding follow-up, document status, and high-risk changes without relying on hidden fixture state.

### Phase 3 — Parent/customer experience

1. Reduce enrollment friction and clarify policies/disclosures.
2. Improve public instructor/course discovery and verify public URL/store-link behavior.
3. Add a family workspace that brings together students, Courses/Sessions, forms, progress, contacts, and approved payment status.
4. Decide whether parent self-scheduling/rescheduling is a product change; if yes, implement policy and conflict handling before UI polish.

Exit gate: a new family can discover, enroll, complete required documents, understand upcoming Sessions, and follow progress with clear failure/retry states.

### Phase 4 — Teaching and progress capabilities

1. Decide whether structured teaching records are required in addition to notes/photos.
2. Prototype a lightweight milestone/observation model with instructor and parent views.
3. Add progress summaries or goals only after instructor/family validation.
4. Keep health/safety data, instructional progress, and financial records separate in both data and UI.

Exit gate: teaching records are useful poolside, understandable to families, scoped to the correct Session/student, and not confused with BUDS or payment status.

### Phase 5 — Mobile and platform verification

This phase overlaps Phase 1 for release blockers and continues after feature work: repeat the Android pass for new flows, decide iOS support, and only then consider native offline media or store publication.

### Phase 6 — Later enhancements

Consider only after usage evidence: multi-location entities, recurring self-booking blocks, advanced financial reports, packages/gift certificates, public gallery/testimonials/FAQ, bulk communication, full report catalog, user guide, support center, and durable offline upload queue.

## 7. Decisions and questions requiring user input

1. Which release includes the now-implemented student billing/Session-plan ledger and private receipts, and which payment reminders are approved?
2. Should parents ever self-book or reschedule Sessions, or should instructors remain the sole scheduler?
3. Which broader scheduling changes beyond the approved calendar and recurring assignment belong in a later release?
4. Is a unified family workspace a near-term priority, and what must it include beyond students, Courses, forms, progress, and contact?
5. Is multi-location support required now, or is structured location/parking text sufficient?
6. Should public pages become a marketing surface with custom colors, gallery, testimonials, FAQ, and custom slug/domain, or stay a lightweight course preview?
7. Are structured teaching evaluations/milestones part of SplashPass's product roadmap, and who defines the rubric?
8. Is iOS a supported release target, or should the mobile plan remain Android-only for now?
9. What notification channels are approved for parents and instructors, and what consent/provider accounts are available?
10. Does Cynthia want a user manual, support workflow, and maintenance plan in the product roadmap or as separate service deliverables?

## 8. Items still needing verification

### Browser/local screen verification

- Branding settings, post-login identity replacement, parent-linked branding, and branded PDFs.
- Course edit/create navigation, capacity/slot validation, session-duration bounds, public-page settings, payment-center/report/settings routes, and payment demo persistence behavior.
- Parent public-course discovery, slot preview, enrollment retry, forms/document history, and all role/deep-link/back states.

### Live Supabase/Auth/RLS verification

- Migration 23 application and rerun safety, instructor-branding table/storage policies, and branded PDF reads.
- Parent/instructor cross-account isolation for students, Courses, forms, submissions, progress, payment methods, and branding.
- Real email confirmation/recovery redirects, duplicate signing, interrupted enrollment, and concurrent final-place enrollment.
- Production schedule exceptions, pool/device timezone boundaries, and reminder Edge Function/cron behavior.

### Payment verification

- Production payment centers/reports now use migration-25 billing records; provider setup and the development walkthrough remain preview state. Live receipt storage/access was verified with synthetic data; web rollout, upload-content validation, provider synchronization and payment reminders remain open.
- External checkout links need target-account save/reload and parent routing verification.
- Provider authorization and signed-webhook integration are approved direction but unimplemented. Capture stays external; autopay and automatic reconciliation were not added.

### Email/push verification

- Supabase Auth email delivery and redirect behavior.
- OneSignal registration, server BUDS reminder delivery, `form_reminders_log`, cron authentication, and parent/instructor recipient behavior.
- Native local Session alarm permission, timing, updates, cancellation, exact-alarm behavior, and the in-app foreground banner.

### Android/iOS verification

- Android touch signatures, camera/file capture, PDF generation/save/share, external checkout links, push/local notifications, WebView back behavior, and network interruption.
- iOS remains a scope decision; there is no completed iOS release verification in the workspace.

## Related planning files

- [`docs/SPLASHPASS_MODULE_TODOS.md`](SPLASHPASS_MODULE_TODOS.md)
- [`TODO.md`](../TODO.md)
- [`Ticket drafts.md`](../Ticket%20drafts.md)
- [`docs/reference/prototype-app-map.md`](reference/prototype-app-map.md)
- [`docs/FEATURE_CHECKLIST.md`](FEATURE_CHECKLIST.md)

## Implementation update — 2026-12-07

The four requested pricing/documents/payment-plan/group-capacity tickets are implemented locally. Rule-owned capacity and 5–60 minute full Sessions extend existing enrollment rather than replacing the Course maximum. Source-of-truth assumptions, limitations, routes and verification are in [BILLING_AND_GROUP_SESSIONS.md](BILLING_AND_GROUP_SESSIONS.md); migrations 24/25/26 and targeted live billing/Storage/group contention checks are complete. Web/security/provider/device follow-up is tracked as PAY-04 and SCH-05 in the module register, with the [security assessment](SECURITY_CHECKLIST_2026-12-07.md) as the security evidence source. Earlier reference-app gaps such as planned breaks, mixed-duration windows, parent rescheduling, credits and multi-instructor scheduling remain separate.
