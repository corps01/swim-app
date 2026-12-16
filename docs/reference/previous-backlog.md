# Previous SplashPass backlog

Historical reference. Track active work in [TODO.md](../../TODO.md). The [December 15 client meeting context](../../TODO.md#client-meeting-context--december-15-recording) remains at its original link.

Reviewed 2026-12-09 against local source, isolated fixtures and the connected Supabase project. Migrations 24/25/26, targeted billing/Storage access and concurrent group enrollment are verified live. Deployed credential exposure, upload-content validation, web rollout, email/push and native behavior remain release checks. See the [security assessment](../../docs/SECURITY_CHECKLIST_2026-12-07.md).

The current branch and working tree are the implementation source of truth; local builds and fixtures do not establish what is deployed. See [student billing and group Session implementation](../../docs/BILLING_AND_GROUP_SESSIONS.md) for this change’s assumptions and release boundary.

## Current capability snapshot

| Area | Present in local source | Remaining gap |
| --- | --- | --- |
| Accounts | Parent/instructor signup, sign-in, recovery and password change | Editable profile details; actual email-provider reset delivery |
| Enrollment | Course-code flow, capacity enforcement and atomic slot enrollment; live final-group-place race verified | Course-code abuse controls; broader release/device verification |
| Courses | Transactional pricing, preserved location timezone, rule-owned group capacity, 5–60 minute full Sessions, weekly slots and checked date exceptions | Device reminders and broader live schedule-exception verification |
| Pool deck | Persisted attendance, BUDS clearance, progress logging and next-swimmer flow | Durable offline upload queue |
| Forms | Templates, course assignments, signed submissions and date-aware BUDS compliance | Production form/RLS verification and native PDF save/share |
| Payments | Course base prices, student overrides, persisted Session payment plans and ledger/report views, structured invoice/record PDFs, private receipt metadata and external links | Live billing/receipt RLS, Storage and contention verified; web deployment, upload-content validation, provider OAuth/checkout/signed webhooks remain open |
| Public previews | Opt-in instructor profiles, courses, prices and open recurring slots | Production migration, public URL/deployment and published store links |
| Calendar | URL-based Day/Week/Month, daily BUDS/forms alerts, recorded reminder outcomes and remaining recurring places | Apply migration 27, release updated client/reminder function and verify live outcomes |
| Notifications | Per-course preferences, local reminders and a two-hour BUDS reminder window in local server source | End-to-end provider/device delivery verification |

## P0 — Before a public release

- [ ] **R1 · Establish a reproducible deployment.** Blocked on deployment tooling/production configuration. `vercel` and `supabase` CLIs are unavailable, `PUBLIC_APP_URL` and real Android/iOS store URLs are unset, while migrations 24/25/26 are now live via the connector. Next: deploy the locally corrected browser environment exposure, retire exposed privileged keys, resolve upload-content validation, configure real URLs/redirects and verify external registration/email confirmation. Local source/build is not deployment evidence.
- [x] **R2 · Make the migration sequence reliable.** `docs/sql/README.md` now documents duplicate 12/13 script ordering and upgrade steps; pricing migration uses guarded columns. PGlite fixture applied the fresh sequence, replayed the upgrade with 03/04 skipped, then replayed 18, 21 and 22 against populated data. Fresh/full replay remains fixture-only; the existing connected project was subsequently inspected and upgraded with 24/25/26.
- [x] **R3 · Stop silent pricing-save failures.** Create/update pricing and schedule now go through transactional RPCs. Fixture confirmed failed negative-price saves roll back and preserve the old course. Browser fixture confirmed create form submits price, terms and timezone and displays failed-save errors.
- [x] **R4 · Enforce capacity at enrollment.** Migration 18 locks course rows before enrollment/reactivation counts, rejects full capacity, and also prevents instructor reductions below active/pending count. PGlite verified sequential final-place rejection and rollback; a subsequent live two-parent final-group-place race produced exactly one winner and one full rejection.
- [x] **R5 · Preserve the selected slot through failures.** Migration 18 records request IDs/results and transactionally enrolls plus claims every requested weekday. Retry returns the same result; slot conflicts roll back the new swimmer/enrollment. PGlite fixture verified retry, conflict rollback and parent ownership. Phone-width browser fixture forced an ambiguous gateway timeout, refreshed the enrollment screen, re-entered the same child details and verified the same request ID reached the confirmed result. Storage holds only the request UUID; child details are not persisted.

## P1 — Complete the core experience

- [x] **C1 · Preserve and select the pool timezone.** Create/edit form now stores and reloads the selected IANA timezone; no edit-time device-zone overwrite. Browser fixture checked the payload and saved value; PGlite checked New York's 2026 spring DST wall-clock jump and timezone validation. Real pool/device boundary behavior remains part of release verification.
- [x] **C2 · Carry prices into course-code registration.** Course-code lookup returns price, currency and terms; registration displays them before submit. PGlite checked returned price; browser fixture loaded the enrollment entry flow.
- [x] **C3 · Derive agenda alerts from real form compliance.** Migration 18 uses assigned forms, mandatory enrollment forms and date-specific BUDS submissions in pool-local dates. Parent course and swimmer views show the same signed/pending state and daily label. SQL structure and migration replay were fixture-verified; live RLS/data agreement remains unverified.
- [x] **C4 · Keep navigation visible throughout the main flows.** Routed course create/edit, enrollment, swimmer edit, questionnaire, builder and submission screens use the role shell. Existing browser fixtures covered create, schedule exceptions, swimmer detail/edit, progress log, recovery and enrollment reload. The 390/1280 px route pass entered course edit from Schedule, opened the builder from Forms, signed a waiver from course details and opened its signed-record screen from the coach's Swimmer → Waivers entry using fixture data. It also verified browser back/forward and a direct-link Back fallback on the password route for both roles. PDF download moved to the signed form's top bar so the phone tabs leave it reachable.
- [x] **C5 · Give parent swimmer tabs real URLs.** Activity/courses/waivers are represented by `?tab=`, with the app path builder and history navigation. Browser opened `?tab=courses` directly at phone/desktop widths and confirmed the parent navigation shell. The target release pass still includes swimmer tab deep links and browser history.
- [x] **C6 · Complete account recovery and remove misleading actions.** Recovery/change-password routes and APIs added; biometric, course-transfer, fake makeup-request, and inert chat/Pool desk actions removed or replaced with accurate guidance; account password action linked correctly. Recovery and swimmer-profile screens loaded at phone/desktop widths. Actual email recovery delivery depends on production Supabase redirect/provider configuration.
- [x] **C7 · Align notification controls with delivery.** Unsupported digest/summary toggles removed; settings describe per-course BUDS push reminders and local alarms accurately. Real push and native scheduling delivery are not established by local verification.
- [ ] **C8 · Verify instructor payment setup end to end.** Migration 19 validates destination URL structure and owner-only writes while preserving stored external-link model. PGlite checked valid PayPal link, malformed/invalid Square link, parent rejection, direct payment-column read/write rejection and isolation between two instructor accounts. Browser fixtures checked load retry, save, keep/remove confirmation and the Show to parents switch’s keyboard focus, track-relative thumb, toggle save/reload and parent course checkout link at both widths. The new UI-first provider preview covers setup, hosted checkout handoff, provider status, and reports; live OAuth, hosted checkout, signed webhooks, and provider authorization remain open.
- [x] **C9 · Add single-date cancellations and time changes.** Course schedule UI can save/edit/remove date exceptions; agenda, BUDS slot display, and local reminder time shift follow saved changes. Browser fixture covered cancel and time-change at phone/desktop. Actual device alarms and production cron not verified.
- [ ] **C10 · Validate Android reports and release flows.** `npm run build` and `npx cap sync android` regenerate local web assets; actual WebView PDF save/share, checkout, camera and notification behavior require an Android device. Android is unpublished; keep “Mobile app coming soon” until a real store URL exists. iOS release decision remains open.

## P2 — Reliability and product completion

- [x] **Q1 · Clarify the payment integration scope.** User decided 2026-11-05 to use external checkout links, clarified 2026-11-10 that actual transactions stay in external platforms, and reversed the provider-connection exclusion on 2026-12-03. The current direction is UI first, then hosted PayPal/Square checkout with provider authorization and signed webhooks; SplashPass may track the linked record and provider status but must not handle card data or provider passwords.
- [x] **Q2 · Recover cleanly from partial photo uploads.** Failed progress-log insert attempts delete the just-uploaded object and preserve a useful error if cleanup also fails. Upload and deletion go through `src/lib/api`; existing public bucket behavior is unchanged. Code/build verified, but cleanup failure has not been exercised against real Storage.
- [x] **Q3 · Make payment settings recoverable and accessible.** Retry, unsaved-change indication, inline keep/remove confirmation and accessible touch/focus treatment added; browser fixture covered these states and widths.
- [x] **Q4 · Consolidate obsolete screens and documentation.** Confirmed old standalone share and slots-list components had no callers, then removed them; checklist refreshed and account version/environment labels now use build metadata. Build validates route imports.
- [x] **Q5 · Centralize remaining data access.** Auth, progress-photo upload, alarm scheduling, and notification API calls are behind `src/lib/api`; legacy wrappers remain where callers need them. Source scan found no direct app Supabase calls outside the API module/client.
- [ ] **Q6 · Establish a repeatable release verification pass.** Local PGlite migrations/permissions and browser fixtures cover targeted saves, enrollment, retry, date exceptions, deck-next-swimmer, and key phone/desktop screens. Route-level lazy loading reduced the entry chunk from 926 kB to 529 kB (153 kB gzip); the build still warns about shared chunk size and the large PDF libraries remain lazy-loaded. `npm run lint` exits successfully with React warnings. Remaining: target Supabase two-account/deep-link/form-signing pass, broader live form/signature access, push/device behavior, and slow-phone bundle assessment. The targeted billing/Storage and genuine final-group-place race passed on 2026-12-07. Next: configure target environment and run the release/device checklist in [FEATURE_CHECKLIST.md](../../docs/FEATURE_CHECKLIST.md).

## Deferred enhancements retained from the previous backlog

- [x] Multiple photo attachments per progress log. Migration 20 adds/backfills `photo_urls`, enforces at most five, and leaves the public bucket/RLS contract intact. The deck UI previews multiple images; upload failures clean up prior uploads and allow retry; parent/instructor timelines render all saved images. PGlite verified legacy backfill, five-photo constraint and migration replay; browser fixture verified phone/desktop previews, failed second upload cleanup, retry and persisted two-URL payload.
- [x] Advance to the next swimmer after deck-side progress logging. On success, the deck flow advances to the next roster swimmer; final swimmer returns to the caller. Browser fixture posted a note and observed navigation from Ada Ames to Ben Baker; phone/desktop layouts loaded.
- [ ] Offline upload queue with visible pending/retry states for poor poolside reception. **Blocker / next action:** needs durable on-device queue, retry/deduplication and explicit pending UI across app restarts; localStorage-only upload is unsafe for swimmer media. Implement as a separately scoped native/offline feature and verify on a device with network interruption.

## Remaining release work

R3–R5, C1–C7, C9 and Q1–Q5 have local implementation and verification. C8 needs target-account verification. The remaining release gate is R1/C10/Q6. Follow the documented migration and deployment sequence, then verify live URLs, broader production form/auth access and Android behavior. Targeted billing/Storage isolation and concurrent group enrollment were verified; security blockers are recorded separately. Deferred offline queue work remains separately scoped above.

## New planning draft

The November 10 meeting ideas, superficial feature audit, and proposed ticket/release plan are drafts in [Client meeting notes - 2026-11-10.md](../../Client%20meeting%20notes%20-%202026-11-10.md), [Feature audit - 2026-11-10.md](../../Feature%20audit%20-%202026-11-10.md), and [Proposed tickets and timeline - 2026-11-10.md](../../Proposed%20tickets%20and%20timeline%20-%202026-11-10.md). The overview deck is [SplashPass release overview.pptx](../../presentation-output/SplashPass%20release%20overview.pptx). Nineteen proposed cards were added with `[DRAFT]` prefixes to the Swim App – Wavefront Trello board's To-do list; they are not committed backlog work until the original timeline and demo/beta/public-launch scope are reviewed.

## Reference app implementation candidates

The detailed candidate list from the December 3 feature comparison is recorded in [Ticket drafts.md](../../Ticket%20drafts.md). It covers public marketing/enrollment, the parent portal, payments, scheduling, school operations, communication, and instructor mobile workflow. These are candidate scope until prioritized and reconciled with the existing payment decision and release plan.

## Structured gap analysis and module plan

The evidence-based comparison, current-state audit, per-module implementation plans, phased roadmap, decisions, and verification matrix are in [docs/SPLASHPASS_GAP_ANALYSIS.md](../../docs/SPLASHPASS_GAP_ANALYSIS.md). Actionable module items are maintained in [docs/SPLASHPASS_MODULE_TODOS.md](../../docs/SPLASHPASS_MODULE_TODOS.md). The prototype remains a reference for management patterns, not an automatic SplashPass backlog; teaching/progress work is tracked separately from prototype-derived operational gaps.

## December 15 client follow-ups

- [ ] **Recurring enrollment:** Show the full-season reservation as a weekly pattern with dates and duration. [SCH-02](../../docs/SPLASHPASS_MODULE_TODOS.md#sch-02--refine-parent-slot-preview-and-enrollment-explanation)
- [ ] **Parent Today and discovery:** Keep enrolled Sessions first, scope secondary openings, verify link/code entry, and define the proposed location-based Explorer. [FAM-01](../../docs/SPLASHPASS_MODULE_TODOS.md#fam-01--define-a-unified-family-workspace) · [PORTAL-01](../../docs/SPLASHPASS_MODULE_TODOS.md#portal-01--finish-public-discovery-and-enrollment-handoff)
- [ ] **Waitlist:** Define shareable sign-up, location and time preferences, and an instructor prompt to notify matching families. [FAM-03](../../docs/SPLASHPASS_MODULE_TODOS.md#fam-03--add-a-waitlist)
- [ ] **Mobile checkout:** Clarify the payment action in enrollment and verify the hosted checkout handoff on iPhone and iPad. [PAY-03](../../docs/SPLASHPASS_MODULE_TODOS.md#pay-03--connect-hosted-paypalsquare-checkout-and-signed-provider-events)

## December 8 meeting checklist — added 2026-12-09

Requested by Caleb in the December 8 chat checklist and explicitly requested for addition on December 9. These are open follow-ups; existing local payment stages and document settings do not establish that the full requested workflows are complete. Details, source excerpts and unresolved scope live in the module register. This checklist does not assign owners or deadlines.

- [ ] **Scheduled 50/50 payments:** 50% at enrollment and 50% before classes begin. [PAY-05](../../docs/SPLASHPASS_MODULE_TODOS.md#pay-05--support-the-requested-5050-payment-schedule)
- [ ] **Customizable payment plans.** [PAY-06](../../docs/SPLASHPASS_MODULE_TODOS.md#pay-06--complete-customizable-payment-plans)
- [ ] **Invoice customization:** upload an instructor's own format or their logo. [PAY-07](../../docs/SPLASHPASS_MODULE_TODOS.md#pay-07--support-invoice-format-or-logo-customization)
- [ ] **Connect with ChatGPT.** [INT-01](../../docs/SPLASHPASS_MODULE_TODOS.md#int-01--connect-with-chatgpt)
- [x] **Instructor calendar (local).** Day/Week/Month, BUDS-first daily readiness, reminder outcome counts and recurring available-place assignment implemented under [SCH-01](../../docs/SPLASHPASS_MODULE_TODOS.md#sch-01--add-an-instructor-calendar-overview). Migration 27 and the updated client/Edge Function remain to release.
- [ ] **Waitlist.** [FAM-03](../../docs/SPLASHPASS_MODULE_TODOS.md#fam-03--add-a-waitlist)
- [ ] **Booking.** Clarify the requested flow before expanding the existing enrollment/slot selection. [SCH-06](../../docs/SPLASHPASS_MODULE_TODOS.md#sch-06--define-and-complete-the-booking-workflow)

## Four-ticket implementation — 2026-12-07

- [x] Student/Course pricing overrides and audit history, with immutable historical invoice amounts.
- [x] URL-based structured invoice/receipt settings, shared branding logo and instructor/parent PDF download actions.
- [x] Student-specific Session payment plans with percentage/fixed stages, Course-local due dates and separate recorded/provider statuses.
- [x] Weekly-rule group capacity, full Session generation/remainder display, parent aggregate availability and atomic capacity/conflict enforcement.
- [x] Apply 24/25 and user-approved 26; verify live billing RLS/private Storage and a genuine two-parent final-group-place race; remove all synthetic accounts/data/files.
- [ ] Deploy the browser-env security fix, retire leaked privileged keys, add trusted upload-content validation and verify Auth OTP protections.
- [ ] Complete provider events/OAuth, actual branded PDF rendering and Android/iOS verification. No live provider, autopay, reconciliation, planned-break editor or mixed-duration window was added.

Implementation details and verification evidence are maintained in [BILLING_AND_GROUP_SESSIONS.md](../../docs/BILLING_AND_GROUP_SESSIONS.md).
