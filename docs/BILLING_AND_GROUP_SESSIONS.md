# Student billing and group Sessions

**December 16, 2026 — Public booking checkout.** Migration 41 adds a separate single-merchant PayPal path. Earlier statements about unconnected providers apply to the manual Session billing workspace. A published booking reserves one weekly time on approval. The configured PayPal merchant collects the saved USD price once per booking. Instructor totals attribute captures by course ownership and do not represent payouts. Net earnings use capture net less refunded principal. Full refunds release the original seat. Partial refunds retain it. Guests require a linked account to enroll. Published facility notes are visible to families. This path has not been deployed or exercised.


Implemented on 2026-12-07. This describes implementation assumptions, not a new binding product decision. Migrations **24, 25 and user-approved 26** are applied to the connected Supabase project. The updated web client remains local; no provider integration, email delivery or native release was performed. The [security assessment](SECURITY_CHECKLIST_2026-12-07.md) records release blockers, including privileged credentials in the currently deployed JavaScript.

## Pricing and plan ownership

- `classes.price` remains the **per-Session Course base price**. `enrollment_pricing` is a nullable override on the existing student/Course relationship. Blank means use the Course default; zero is a valid override. Currency and an optional reason belong to the override.
- `classes.payment_schedule` is separate, instructor-authored Course guidance. Percentage/fixed installment splits preview an estimated Course total (per-Session price × scheduled teaching days in the Course date range; one Session when dates are omitted) and show enrollment/first-Course-day timing to families. This does not create billing obligations, invoices, reminders, charges, or provider events; manual payment records and selected-Session billing plans keep their existing ownership.
- Plans are **student/Course-specific, for an explicitly selected Session date**. They divide that Session's effective price, not an inferred season total. There is no automatic recurring invoice generation, autopay, capture or reconciliation. Courses without plans continue to work.
- Each plan uses either percentage stages totaling 100%, or fixed stages totaling the effective price. USD/EUR/GBP use cents. Percentage stages truncate to cents; the final stage receives the rounding remainder so the exact total stays non-negative and deterministic. Array order is stage order; stages can be reordered explicitly.
- Due-at-enrollment uses the enrollment timestamp's date in the **Course/location timezone**. First Session means the first non-cancelled scheduled Course date on or after enrollment; selected Session means the date being billed. Offsets are 0–365 calendar days. Dates before enrollment can be meaningful deposit deadlines and are shown explicitly. A non-scheduled or cancelled selected date is rejected. This plan does not auto-reschedule an already issued invoice when an instructor later changes a schedule.
- Only an entirely future, untouched invoice is repriced/replaced: every stage must be due today or later in the Course timezone, with no instructor record, provider event or attached receipt. If any stage is historical or has activity, the **entire Session invoice** stays immutable financially. This conservative boundary avoids rewriting part of a previously issued agreement. A current effective price can therefore differ from an old invoice's saved amount, and the UI labels both.
- Price changes and Course-default changes refresh eligible invoices transactionally. A mismatched fixed plan rejects the price save; convert an eligible future plan to percentages, change the price, then restore fixed amounts if desired. There is no silent conversion of fixed amounts or currencies.
- Plan revisions retain superseded obligations. Issued base price, effective amount and currency are snapshots, deliberately separate from current pricing so old invoices do not misrepresent a later price change. Records/events/receipts keep their original obligation IDs and amounts. Price/plan/document mutations append actor, timestamp and before/after audit information; manual payment records are append-only with actor/timestamp.
- Optimistic revisions reject stale price/plan saves. Manual records use a stable request UUID for retry. Each manual record describes the full stage amount; partial allocation, credits and manual refunds are not introduced.

## Status and documents

- Scheduled/expected obligations, recorded-in-SplashPass notes and awaiting-provider notes are distinct from provider-confirmed, declined and refunded events. Only a verified event matching the obligation amount and currency can establish provider confirmation in the UI/totals.
- Browser users cannot insert or modify provider events. Webhook reconciliation must match a server-created order to its instructor and obligation, verify the amount/currency and merchant, and handle duplicate and out-of-order deliveries before recording a provider event. Existing validated external checkout links and provider preview pages remain available. Returning from checkout does not mark a payment complete.
- Invoice/receipt settings are structured text, labels and visibility flags, with a business display-name fallback and the existing private branding logo. Logo uploads validate MIME, file signature and size; missing logos fall back to the business name. Calendar/student-roster templates remain separate.
- Invoice PDFs and stage payment-record PDFs use the same settings and issued financial snapshots as their previews. A generated payment record always explains that an instructor entry or attachment does not verify settlement. Attached provider receipts have their own clearly labeled download actions. Current signed-form/BUDS answers and signatures are not modified.
- Generated downloads are created locally in the authorized browser; they are not put in public storage. Uploaded provider receipts use the private **`payment-receipts`** bucket (PDF/PNG/JPEG, up to 10 MB). Metadata authorizes short-lived URLs. Receipt writes belong to the Course owner; reads belong to that owner or the student's own parents, including retained historical invoices after enrollment becomes inactive.
- Removing a student from a Course now retires enrollment and releases assignments in one transaction, preserving invoices and receipts. A billed relationship cannot be reassigned to a different student/Course/instructor. Existing general family/profile deletion policy is not expanded.

## Instructor payment reports

Open **Payments → Payment reports**. Choose one or more students and an inclusive date range based on the installment due date. The report totals the matching installments by currency. An instructor record and a verified provider confirmation can both describe the same installment. Each row links to the original Session documents.

## PayPal sandbox webhook

The `paypal-sandbox-webhook` Edge Function verifies signed PayPal sandbox deliveries. Use the function URL in the Sandbox REST app's webhook settings and select **Payment capture completed** for the first delivery check. The Webhook ID from that registration and the credentials from the same REST app belong in Supabase Edge Function Secrets as `PAYPAL_SANDBOX_WEBHOOK_ID`, `PAYPAL_SANDBOX_CLIENT_ID` and `PAYPAL_SANDBOX_CLIENT_SECRET`.

Complete a sandbox transaction created and captured by that REST app, then check its webhook delivery for HTTP 204 and the function logs for the verified event ID. PayPal's webhook simulator cannot validate this listener because the listener uses PayPal's signature verification API, which excludes simulator events. The sandbox listener logs the verified delivery and leaves payment records untouched. Hosted checkout, merchant authorization and billing reconciliation require separate implementation. [PayPal webhook verification](https://developer.paypal.com/api/rest/webhooks/rest/)

## Group scheduling

- `class_schedule_rules.max_students` is the source of truth per weekly day. Default **1** preserves one-on-one Courses; a larger value creates group Sessions. Different weekdays may have different capacities. Course maximum enrollment is a separate upper bound and cannot exceed full Session count × capacity on any selected day.
- Duration remains Course-owned, expanded consistently in client and SQL to **5–60 minutes in five-minute increments**. Weekly days share the Course form's start/end window and duration. Legacy whole-block/no-assigned-time Courses remain supported.
- Only full Sessions are generated. Four hours with 45-minute Sessions yields five Sessions and **15 minutes unused**. The form shows the remainder's start/end as buffer time. No partial Session or inferred planned break is created.
- Assignment writes lock the Course and serialize by student; all enrollment/claim/instructor/direct-assignment paths use the same capacity and conflict trigger. Instructor assignment never evicts another student to create space. Enrollment plus all requested weekday claims remains atomic and request-idempotent; full claims roll back student creation and enrollment.
- Public and parent availability exposes only aggregate duration/capacity/remaining places. Instructor Session pages show all assigned students. Public listings include partially filled groups.
- Weekly overlap and dated-exception conflicts are rejected for a student. Existing assignments cannot be silently discarded by a duration/window change or capacity reduction. Date changes are rechecked for overlaps and partial Sessions.
- **Limits:** no mixed durations or mixed types within one daily availability window, no planned-break editor, and no parent rescheduling policy. The Course editor refuses to collapse existing differing windows/season ranges. Concurrent overlapping enrollments in different Course timezones are conservatively rejected for instructor review rather than inferred through DST conversions. Live multi-connection contention remains a release check; PGlite serializes its fixture queries.

## Routes

- `/instructor/payments`: persisted relationships/balances and existing Course base-pricing workspace.
- `/instructor/payments/reports`: persisted currency-separated records and provider status; existing `?student=` scoping remains supported.
- `/instructor/payments/enrollments/:id/pricing`: owner pricing, stages, records, receipt uploads, checkout links and history.
- `/instructor/payments/enrollments/:id/plan`: student-specific Session plan editor; optional `?session=YYYY-MM-DD`.
- `/instructor/payments/enrollments/:id/documents?plan=:planId`: invoice/record previews and downloads.
- `/instructor/payments/documents/settings`: structured document settings and shared private logo.
- `/payments` and `/payments/enrollments/:id/pricing`: parent read-only effective pricing, plans, records and receipt downloads.
- `/payments/enrollments/:id/documents?plan=:planId`: parent invoice/record previews and downloads.
- Existing Course create/edit, Course schedule tab, Session-time detail and `/enroll` routes now expose rule-owned group capacity. Navigation uses the path builders and retains role shells.
- `/demo/payments/parent` remains development-only fixture UI. Provider setup/checkout previews remain previews.

## Verification and release boundary

- Final local verification: `npm run build` succeeded; `npm run lint` exited 0 with 57 warnings (including React state-hydration effects); `git diff --check` was clean. There is no test suite.
- `scripts/verification/database.mjs` exercises fresh/replayed migrations, populated replay of 24/25/26, legacy enrollment, one-on-one and group capacity, safe final-place rejection, overlap rollback, student pricing, exact 50/50 dates, immutable recorded invoices, future repricing, stale writes, provider-write denial, cross-family/instructor RLS, private receipts and retained history after Course removal.
- Run it with a local PGlite package available through `NODE_PATH`. Optional `SPLASHPASS_FIXTURE_OUTPUT=/absolute/path/fixture.json` exports only synthetic data for browser fixtures. It never connects to live Supabase.
- The completed browser runner returned no page errors and captured 390px/1440px screenshots, including the development parent demo. Evidence is in `/private/tmp/splashpass-browser-evidence/result.json` and adjacent screenshots/PDFs. Browser checks use intercepted synthetic Auth/API responses at 390px and 1440px, direct URLs, browser back, loading/error/retry/empty/unavailable states, saves, instructor/parent visibility, enrollment capacity and PDF downloads. Database permissions and transaction behavior are checked separately in PGlite; browser interception is not live integration evidence.
- Generated invoice and payment-record PDFs were rendered with Poppler and visually inspected. Missing-logo fallback was used. Real Auth sign-in, scoped billing RLS, concurrent final-place group enrollment, private receipt upload/signed download and shared private-logo access were subsequently verified live with synthetic accounts. Provider webhooks/OAuth, actual logo rendering inside a generated PDF and native Android/iOS save/share remain unverified. Email and notifications were not changed or verified.

## Live Supabase verification — 2026-12-07

- Target: **swim form app**, project `nczochnuyrrpvbihfhqx`, matching local configuration. Prerequisites through 23 were inspected before applying new DDL; older slot migrations were not replayed live.
- Migration history: 24 → `20261208020241`; 25 → `20261208020439`; 26 → `20261208051151`. Migration 26 corrects owner SELECT visibility needed for deleting unattached receipt uploads; attached receipts retain their deletion protection and parents still need receipt metadata. It was applied after explicit user approval.
- Six isolated synthetic Auth accounts signed in using real password Auth. Two parent HTTP connections raced for a group's last place: exactly one succeeded, one received full, and remaining places became zero. Weekly capacities, full 45-minute Sessions and the availability remainder were checked.
- A student override of 80 against Course base 100 produced 40/40 stages with the second due seven days before the selected Session. A later override of 60 preserved the recorded invoice's 80 total and 40 stage. Parent price changes, invalid stage totals/negative capacities, cross-family/instructor reads/writes and browser-forged provider confirmation were denied.
- An actual private receipt uploaded, attached and downloaded via the linked parent's signed URL; outsiders and public URLs were denied. Shared private logo reads respected linked-parent/outsider boundaries. Migration 26 was checked with real owner/parent/other-instructor Storage requests and with fresh/populated/replayed PGlite fixtures.
- Existing price, assignment and saved-form fingerprints matched before/after 24/25. Cleanup removed all six Auth accounts, three students, the Course/public page, billing rows and five files; temporary credentials were deleted. Original counts returned to 13 Courses, 13 profiles, 11 students, 16 assignments and 14 enrollments. No real payment or provider event was created.
- The separate [14-item security assessment](SECURITY_CHECKLIST_2026-12-07.md) records deployed credential exposure and a raw-Storage content-validation bypass. The build exposure cause is corrected locally; deployed-key retirement and web rollout remain urgent. The normal-token RLS checks do not offset leaked privileged credentials.

## Repeating the isolated browser pass

1. Export the synthetic database fixture with `SPLASHPASS_FIXTURE_OUTPUT=/private/tmp/splashpass-fixture.json NODE_PATH=/path/to/pglite/node_modules node scripts/verification/database.mjs`.
2. Start Vite with `SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=fixture-anon-key ONESIGNAL_APP_ID='' npm run dev -- --host 127.0.0.1 --port 4175`. Port 54321 is intercepted; no Supabase server or real credentials are used.
3. Run `scripts/verification/billing-browser.mjs` with Playwright installed. `SPLASHPASS_PLAYWRIGHT_MODULE` can point to its absolute module path, `SPLASHPASS_BROWSER_EXECUTABLE` to an isolated Chrome executable, `SPLASHPASS_FIXTURE_INPUT` to the synthetic JSON and `SPLASHPASS_BROWSER_EVIDENCE` to a screenshot/download directory. Defaults for fixture/evidence use `/private/tmp`.

The runner deliberately uses separate browser contexts for parent/instructor and clears no real browser profile. Screenshots and downloaded sample PDFs are synthetic verification artifacts, not customer receipts.

## Files changed in this implementation

- `AGENTS.md`
- `TODO.md`
- `Ticket drafts.md`
- `docs/BILLING_AND_GROUP_SESSIONS.md`
- `docs/LOG.md`
- `docs/SPLASHPASS_GAP_ANALYSIS.md`
- `docs/SPLASHPASS_MODULE_TODOS.md`
- `docs/sql/24-group-session-capacity.sql`
- `docs/sql/25-student-billing.sql`
- `docs/sql/26-receipt-upload-cleanup.sql`
- `docs/SECURITY_CHECKLIST_2026-12-07.md`
- `docs/FEATURE_CHECKLIST.md`
- `.gitignore`
- `vite.config.ts`
- `src/lib/env.ts`
- `scripts/verification/browser-env.mjs`
- `docs/sql/README.md`
- `scripts/verification/billing-browser.mjs`
- `scripts/verification/database.mjs`
- `src/App.tsx`
- `src/components/enrollment/SessionCapacityPreview.tsx`
- `src/components/instructor/CourseScheduleFormFields.tsx`
- `src/components/ui/ActionButton.tsx`
- `src/hooks/useBillingWorkspace.ts`
- `src/lib/api/billing.ts`
- `src/lib/api/branding.ts`
- `src/lib/api/courseRoster.ts`
- `src/lib/api/courseSchedule.ts`
- `src/lib/api/courseSlots.ts`
- `src/lib/appNavigation.ts`
- `src/lib/billing.ts`
- `src/lib/courseSchedule.ts`
- `src/lib/errors.ts`
- `src/pages/instructor/InstructorEditCoursePage.tsx`
- `src/pages/instructor/InstructorPaymentReportsPage.tsx`
- `src/pages/instructor/InstructorPaymentSettingsPage.tsx`
- `src/pages/instructor/InstructorPaymentsPage.tsx`
- `src/pages/instructor/courseDetail/CourseDetailSchedulePanel.tsx`
- `src/pages/instructor/slots/InstructorTimeSlotPage.tsx`
- `src/pages/instructor/slots/useCourseSlotData.ts`
- `src/pages/parent/EnrollChild.tsx`
- `src/pages/parent/ParentPaymentsPage.tsx`
- `src/pages/payments/BillingOverviewPage.tsx`
- `src/pages/payments/CoursePaymentWorkspace.tsx`
- `src/pages/payments/PaymentDocumentSettingsPage.tsx`
- `src/pages/payments/PaymentDocumentsPage.tsx`
- `src/pages/payments/PaymentPlanPage.tsx`
- `src/pages/payments/PaymentShell.tsx`
- `src/pages/payments/StudentBillingPage.tsx`
- `src/services/budsPdfService.ts`
- `src/services/paymentPdfService.ts`
