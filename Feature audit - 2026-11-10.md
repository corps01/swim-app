# SplashPass feature audit — November 10, 2026

**Status:** Superficial local-source audit to support the scope/timeline discussion. This is not a full code review, production verification, or device pass.

**Scope:** Quick review of the current backlog snapshot and the main UI/API areas related to Cynthia's requests. The current checkout is `main` at `747f87b`; the working tree also contains local planning/documentation edits. Capabilities below describe local source, not what is deployed.

## Current feature snapshot

| Area | Present in the local app | Quick gap / planning note |
| --- | --- | --- |
| Accounts and roles | Parent/instructor signup and sign-in, account recovery/password change, role-based navigation, parent can manage multiple swimmers | Profile editing and production email delivery remain open. A swimmer is currently added through a parent enrollment flow. |
| Classes and schedules | Instructors create/edit classes with name, text pool/location, timezone, price/currency, payment terms notes, weekly days/times, capacity, and slot length. Date-specific cancellation/time exceptions exist. | The data/UI model is still “class”; no distinct course and lesson-type configuration. There is no saved facility/address model. |
| Course types and pricing | A class has one price and optional payment-terms text. Existing currency choices and external payment settings exist. | No separate Full ISR / Refresher / Maintenance types with independent duration, frequency, minimum weeks, and pricing. The demo's decimal-entry complaint is plausible: the form converts the controlled value to a number while typing; reproduce before filing a bug. |
| Enrollment | Parents enroll with a six-character class code, add a swimmer, see price/terms, choose an available recurring slot where offered, and claim capacity transactionally. | Production concurrency still needs verification. The current flow does not appear to be a course/lesson-type selection flow. |
| Instructor slots and roster | Instructor has a weekly slot board. It can place an already-enrolled swimmer into an open slot, remove/reassign a slot, and share a slot-specific QR/link. Unassigned enrolled swimmers are surfaced. | This covers part of Cynthia's manual assignment request. It does not appear to create/invite a swimmer from the board. Confirm what parents see after a coach changes a slot and whether a course-wide assignment is easy to understand. |
| Parent schedule and availability | Parent has class/swimmer pages and a Today view. Opt-in public instructor pages can show selected courses and open recurring slots. | No shared dynamic agenda where a parent browses teacher availability and requests a date/slot change. Public course availability is not a full rescheduling workflow. |
| Facility directions | Class has a plain text pool/facility label. | No reusable facility records, structured address, or Open in Google Maps action found in the quick scan. |
| Forms and safety | Instructors build/assign forms; parents sign waivers and complete date-aware BUDS check-ins; instructors see compliance and can export BUDS/signed-form PDFs. | Production access/RLS and email/device delivery still need release verification. |
| Progress and notes | Instructors post parent-visible progress notes/photos; parents can react with cheers. Parent-provided health notes are visible to instructors. | No separate instructor-only swimmer note feature found. Keep internal notes distinct from progress posts and parent health notes. |
| Payments | Instructors configure external payment details/PayPal or Square checkout links and optional terms notes; parents open the link/pay the instructor directly. | No manual due/paid ledger, deposit schedule, payment reminders, receipt attachment/history, or general payment reporting found. Actual provider connections/automatic verification remain out of scope. |
| Notifications | Per-class BUDS reminder preferences, local class alarms, OneSignal push setup, and server-side form reminders exist. | No general instructor announcement center, parent-to-teacher inbox, or absence/change request messaging found. End-to-end push/device delivery remains unverified. |
| Reports | BUDS and signed-form PDF exports exist. | No general enrollment, attendance, progress, or payment reports found in the instructor area. |
| Branding and language | Public instructor profiles/pages can show instructor-selected public information and classes, within the shared SplashPass app. | No per-instructor app branding/white-label settings or localization framework/language selector found in the quick scan. Separate branded apps/domains would be a larger scope. |
| Mobile and release | Vite web app and Capacitor Android project exist. Main routes use parent/instructor shells. | Android is unpublished. Release notes still require live Supabase/deployment checks and Android device verification; Cynthia also asked for iPhone testing. Treat iPhone app/store scope as undecided and include mobile Safari only if that matches the release target. |

## What this means for planning

1. **Do not rebuild recurring scheduling or slot claiming by default.** Audit shows these foundations already exist. Ticket work should target the gaps around course/type configuration, parent availability/change requests, coach-driven communication, and the usability of the existing agenda.
2. **The “course” request is a product-model/UI change.** Current `class` records already combine location, recurring schedule, capacity, and one price. Agree the course / lesson type / slot glossary before changing data structures.
3. **The lightest new features still require real data/access design.** Payment ledger/receipt attachments, private instructor notes, and parent/instructor messages all need permissions, retention, and notification decisions.
4. **Keep release gates in view.** Production deployment, migration/access checks, provider-link verification, push/email delivery, and Android/iPhone device passes are not established by this source audit.

## Audit limits

- Based on a quick source/backlog scan; no production data or live app was accessed.
- No build, lint, or automated verification was run for this audit.
- File presence and UI/API names are indicators of local features, not proof of complete behavior or security.
- The user has not yet supplied the original schedule, so no launch commitment is inferred here.

