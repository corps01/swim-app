# LOG — what happened

## 2026-12-31 — Release preparation for 62 to 71

- Merged `main` into `flat-layout`. Only this log and the project card conflicted. The branch already held the sign-in redesign and the website icon.
- Wrote the [release steps](RELEASE_62-71.md) and a read-only preflight that compares the live database with what the migrations expect.
- Rehearsed 61 to 71 on a disposable database with older bookings, payments and a cancelled course. No records or payments were lost, and a second run changed nothing. 25 database and browser suites passed. Nothing live was touched.

## 2026-12-31 — Website icon

- Replaced the starter-template icon with the Deep Goal logo on a white tile, so it reads on light and dark browser tabs. Added an iPhone home-screen icon. The `?v=2` in `index.html` makes browsers drop the old cached icon.

## 2026-12-31 — Loading transitions

- Audited 226 route and viewport combinations in synthetic Chrome sessions with staggered responses. Fixed disappearing placeholders and moved late optional content below stable controls on student, calendar and payment views. Coordinated dependent reads in enrollment and Payments.
- Verified that switching from Activity & photos to Courses & schedule keeps the tabs, course card and Add another course button stationary when notices arrive empty, populated or in error at phone and desktop widths.
- Follow-up: the phone week shows Requests once its Session list has loaded. Course discovery keeps its filter row from the start and shows Family courses after the results on phones, still in the sidebar on desktop. My bookings shows its filters and first results together.
- Repeated 48 route and viewport combinations; none scored above 0.04. The three phone screens went from 0.166, 0.186 and 0.079 to 0.001 or less. Slow, failed and reordered responses, discovery filters and focus on return were checked at 390 and 1280. The family scheduling and instructor calendar browser suites passed. Local only.

## 2026-12-31 — Deep Goal sign-in redesign

- Centered the sign-in layout, grouped the branding and feature icons, and restored contrast with a subtle shade behind the larger white wordmark. The translucent card blurs the pool behind it and becomes opaque for visitors who prefer reduced transparency.
- Kept the client’s full pool artwork sharp beside the desktop form and above the phone form. The same image also fills the viewport in soft focus behind a single sign-in surface. Decorative shapes move briefly when reduced motion is off.
- The next revision used ImageGen to remove the baked-in branding. The pool scene now sits directly behind the form. Redrew the Deep Goal mark and the three feature illustrations as SVGs and restored their copy as live text.
- Added the six-second pool GIF for visitors who allow motion and the still WebP for visitors who prefer reduced motion. Sign-in and sign-up now use the white SVG mark. The blue-and-orange mark remains available.
- Removed the panel behind Connect, Organize, and Achieve so the icons and labels sit directly over the artwork.
- Checked desktop and phone widths in Chrome, including sign-up, password recovery and reduced motion. The production build completed.

## 2026-12-31 — Coherence audit of every screen and setting

- Opened every screen for parents, instructors, new accounts and visitors at 390 and 1280, and checked what each setting changes. 86 problems were confirmed, 10 of them serious. Two reviews of the fixes found 16 more points. Local only, not committed.
- Main fixes: closed bookings keep their reason, families can withdraw a weekly request, cancelling a course answers its requests, invoices add up fees, settings live in one place, and the business's word for students appears on screens and invoices.
- Found while rechecking: open times for two months of a long-day course took over 20 seconds, and the instructor calendar 7. Migration 71 reads each schedule once. The new versions gave the same answers as the old ones in 96 and 24 comparisons and take under 0.2 seconds.
- `enrollment-season.mjs` had been failing since before this work, because it loaded two copies of React. It runs again.
- Ran the database and browser checks with made-up data, replayed 62 to 71, and completed lint, the build and Android sync. No hosted project, provider or phone was used.

## 2026-12-30 — Dated Sessions, cancellations, messages and offline notes

- Built all nine parts of the Deep Goal implementation request on the `flat-layout` branch. Migrations 62 to 70 and the matching client and functions are local only.
- One database resolver now supplies every dated Session. Families can book, reschedule and cancel. Instructors can move Sessions, record no-shows, send messages, open family records and see business figures. Progress notes work offline.
- Two reviews by area tried to break the work. The first found capacity, billing, privacy and notice problems. The second tried to break those fixes and found 17 more, including a second refund for one cancelled Session and past rosters that would not open after a student left. All are fixed. Most have checks in `edge-cases.mjs`, `messages.mjs`, `completion.mjs` and `form-safety-browser.mjs`.
- Ran the database and browser checks with made-up data, replayed 62 to 70, and completed lint and the build. No real provider, hosted project or phone was used.

## 2026-12-29 — Stripe and Square test checkout

- Added instructor connections, hosted card checkout, signed webhooks and shared receipts for Stripe and Square. Removed the old Square mock-up.
- Ran 23 scenarios through the real function code with stand-in providers: connecting, paying, refunds, duplicate events, switching provider, closed bookings, renewals and access. Checked the screens at phone and desktop width. Build completed. No real provider was contacted.
- Applied migration 61 to the live project (three existing payments unchanged) and deployed `hosted-checkout`, `payment-accounts`, `stripe-webhook` and `square-webhook`. Later the same day the sandbox accounts, webhooks and test keys were set up, Supabase's JWT gate was turned off for the four functions with the user's approval, and `paypal-create-order` and `paypal-capture-order` were updated. All six refuse unsigned requests. The client went live and one test instructor connected Square. Stripe rejected its older account API for new platforms, so account setup now uses Accounts v2. All 23 scenarios were run again and the three affected functions were redeployed. The Mexico-based platform can create US instructor accounts. No real test payment has run.
- Stripe now reads “Stripe is checking your details” and “In review” while it reviews an instructor. It used to say something was missing. Build completed. Viewed locally with a stand-in reply.
- Replaced the shared checkbox. It showed a tick when it was empty, including on the booking terms. Viewed locally in both states.
- Requested two labelled $25 test bookings on the live site for new students “Stripe Test Booking” and “Square Test Booking”. Both were accepted as the instructor and await a test payment.
- The first real Stripe checkout was refused: API version 2026-12-16 replaced `payment_method_types` with `allowed_payment_method_types`. Checkout also offered pesos to a visitor in Mexico, so Adaptive Pricing is now off and every page charges the booking's USD price. All 23 scenarios were run again and `hosted-checkout` was redeployed. Refused provider requests now log the setting's name.
- A simulated $25 Square payment completed, but `square-webhook` refused Square's events. The saved Square signature key has the same fingerprint as the Stripe webhook secret, so the user saved the right one. Square's next retry was accepted and the booking turned to paid with receipt RCP-20261229-000003, without anyone returning to the app.
- Stripe's page also showed a Bank option through Link. It is now hidden and the page shows cards and Apple Pay only.
- The first Stripe payment page expired before it was paid. Reopening the booking made a new $25 page. No Stripe payment has completed yet.
- Removed the demo wording from the app at the client's request: notices on sign-up, payments, course, billing and provider pages, plus “test” in payment labels. Receipts keep the short “Test receipt” title. Payments are still test only and families still can't see instructors' own payment links. Build and lint completed. Viewed locally with made-up data.
- Calendar students in a course without a check-in form now read “No check-in”. “Not assigned” looked like a missing Session time. Not viewed.
- Account shows “Loading…” until the saved phone number arrives. It briefly said “No number added”. The loaded state was viewed locally.
- The same test instructor now has Stripe connected on the live site, with card payments and payouts active in Stripe's sandbox. Stripe asked for the last four SSN digits, then the full test number, then a simulated ID check before it turned cards on.
- Released the changes above to the live site, first on their own and then together with the flat-layout redesign.
- The first Stripe test payment completed on the live site: $25, receipt RCP-20261229-000004, marked as paid with Stripe, and `stripe-webhook` accepted the event. A full refund made in Stripe’s sandbox showed on the receipt within a minute. A full refund also ends the enrollment and notifies the parent. The Square refund could not be made: its sandbox dashboard answered “Failed to cancel and refund items” and shows no refund button for this simulated payment, so RCP-20261229-000003 stays paid. Square refunds are checked only with stand-in replies.

## 2026-12-28 — Deep Goal sign-in artwork

- Added the client’s pool artwork to sign-in and sign-up. Desktop frames the full image beside the form and mobile places it above the form. Optimized image sizes keep smaller screens lighter.

## 2026-12-28 — Interface audit completion

- Completed the remaining 23 interface improvements for families and instructors, keeping Plus Jakarta Sans and the existing type scale.
- Shared keyboard tabs, improved profile and invite popup focus, split family Course links by student, and put instructor roster and calendar controls ahead of secondary tools.
- Updated the public profile and receipt editors to use shared controls. Chromium fixture checks covered family Course links, keyboard tabs, invite and profile dismissal, the weekly change dialog, roster order and document editor controls.

## 2026-12-28 — Deep Goal palette and record actions

- Centralized navigation, button, field and status colors under the Deep Goal palette. Kept Plus Jakarta Sans and its existing size scale.
- Added labeled edits and a desktop context menu for Course and family student records. Settings search and groups open individual destinations directly.
- Updated the remaining product labels in PayPal setup and Android. Kept the existing Android package and stored-data identifiers.

## 2026-12-28 — Mobile back button

- Styled the shared 44px back button with an iPhone-inspired circular surface and a monochrome chevron.

## 2026-12-28 — Desktop breadcrumbs and mobile back gesture

- The authenticated desktop role headers show linked ancestors of the current page. The phone headers keep a back button and support a rightward swipe from the left edge where the app handles touch navigation. iOS browser navigation uses the system gesture.
- Family bookings and waitlists use app history when going back. Direct links fall back to their section.

## 2026-12-28 — UI motion

- Added staggered list entry, a 0.97 press, page slides that follow history depth and an 8ms tap vibration in the Android app. CSS only, no new library.
- Reduced motion turns off every effect and loop, including scripted smooth scrolling.
- Fixed "Create and add" in the form builder, which saved a new field without adding it to the form.

## 2026-12-28 — Expand/collapse arrows removed

- The user found that dropdown sections break the flow and allowed modals. This replaces the earlier no-modal rule.
- Visible now: booking details, session students (first three), saved locations and unassigned students. Single-item "…" menus became buttons. Check-in answers open the signed form.
- `Popup` holds open times, filters, season dates, matching times, form fields, the question bank, public booking, the Session QR code, payment schedule and reviewed bookings. `Disclosure` and `MoreActions` are deleted.

## 2026-12-28 — Finished sessions left out of the check-in count

- The parent Today banner, student dots and card order no longer count a missing check-in once its session has ended. Pushed December 28.

## 2026-12-28 — Unstyled pages after a release

- Right after a push, one browser showed the live site without styling. A missing file under `/assets/` returned the home page with a one-year cache, so a stylesheet requested during the switchover was saved as HTML.
- `vercel.json` no longer rewrites `/assets/`. `index.html` fetches a broken file again and reloads, at most once a minute. Pushed December 28.

## 2026-12-28 — Colored-outline cards removed

- The user disliked cards with a colored outline over a pale tint. Notices, errors and health notes are now neutral gray with a colored icon. Booking requests, check-in cards and calendar rows are plain white cards. Calendar badges lost their outlines. Pushed December 28.

## 2026-12-28 — Calmer look across the app

- Method from a design video the user shared: one text scale, strong color only for actions, simpler layouts, light motion.
- Text: eleven sizes became six (13, 15, 17, 20, 24, 30px) plus 11px for the tab bar and calendar cells. Labels in capitals are now sentence case.
- Color: course cards use a white header with a small color marker. Avatars are soft tints. Side stripes, gradient washes and colored glows are gone. Tabs and view switches share one white-on-gray style.
- Attendance buttons stay outlined until one is chosen, so a marked student is easy to spot.
- Sign-in and sign-up use the app's own colors, one main button and a text link for the other. Sign-in no longer asks for a role, because the account already has one.
- Layouts: booking requests lost their outer box, Find a course lost its duplicate “All courses” filter, and calendar times read “Central Time”.
- Checked with synthetic data at 320, 390 and 1280px. Pushed December 28.

## 2026-12-28 — Live parent review

- Walked the live parent screens at phone width, looking only. Fixes are checked locally with synthetic data and pushed December 28.
- A weekly time change is stored as one row per weekday. Today, Student details and the inbox now show matching rows as one item, and one tap marks them all read.
- The payment note no longer squeezes the price on Course details, and a missing photo list no longer blanks the course times page.
- Check-in answers use neutral Yes and No styling because Yes is the healthy answer to some questions. Explanation boxes suggest writing “None”.
- Time zones read as “Eastern Time”, course card titles wrap, and the last visible “BUDS” wording for parents is gone.

## 2026-12-28 — Phone spacing

- Every screen in both roles was checked at 320, 390 and 1280 pixels with synthetic data. Page edges are 20px, cards are 16px apart and card padding is 16px on phones (20px from 640px) through `--card-padding`.
- Every dropdown draws its own arrow, inset from the edge. Notification switches were invisible because Cladd's switch sizes are missing from the Tailwind build, so `Switch` is now drawn in the app.
- Buttons had two layers of padding, which split labels on narrow phones. They now have one.
- Pushed to `main` December 28.
- Follow-up, pushed December 28: the calendar card’s Roster, Change and open-place buttons use 14px text and share the row on phones. Cladd’s own class merge drops custom sizes such as `text-label-sm`, so buttons need standard sizes such as `text-sm`.

## 2026-12-28 — Live instructor review

- Read every instructor screen on the live site without changing data. The camera button now sits on the profile photo.
- Calendar names courses with enrolled students who have no weekly time. Before this they were missing from the calendar and roster while parents still got a check-in.
- Closed courses no longer offer open places on the calendar. Course payment schedules collapse. The student page loads its records in parallel.

## 2026-12-28 — Interface pass and migration 60

- Checked every family and instructor screen at 390px and 1280px with synthetic data, for full and new accounts. Fixed missing field outlines, sticky headers, mixed fonts, button shapes and colors, uneven spacing, empty states, a dark map and an overlapping form builder.
- Cancel course moved away from Save, with its own confirmation. Decline now asks first. Cancelling inside the notice period says so before the attempt.
- My bookings uses the student's own weekly time and the course time zone. Migration 60 applied live after confirming the live functions matched migration 33.
- Siblings at different times now both show on a course card. Schedule updates drops days that have passed.
- Ran waiver, check-in, progress, decline, course type, cancel and reopen, and enrollment cancellation in a local copy. Viewed the family account on the live site without changing data. Instructor live review, phones and email remain open.

## 2026-12-28 — Demo release and migration 59

- Pushed the completion pass to `main` and confirmed the new client on Vercel. Ran migration 59 in the Supabase SQL editor, so it has no row in the migration history table. Three published instructor pages load signed out with no course codes; signed-out note reads are refused.

## 2026-12-28 — Feature audit and completion pass

- Audited every family and instructor feature. See [FEATURES.md](FEATURES.md). Fixed broken steps across booking, waitlists, check-ins, forms, courses, calendar, rosters, payments and notifications.
- Receipts and invoices: `src/services/pdfText.ts` embeds Noto Sans when a document holds characters built-in PDF fonts lack. One such character used to scramble its whole line. Titles shrink to fit instead of covering the receipt number. The "Your Logo" placeholder is gone.
- Found that migration 53 broke the public instructor page for signed-out visitors. Migration 59 repairs it, stops the page returning course codes and adds private instructor notes. Replayed twice locally; access checked for the author, another instructor, a parent and a visitor. Not applied live.
- An invite link no longer pulls the parent back to it on every later page load.
- Client build and lint completed. Journeys checked at phone width with made-up data. No live data, deployment or commit.

## 2026-12-16 — Booking capacity and waitlists

- Applied migration 48. Live offers hold course and requested Session capacity. Public requests that lose the last place queue when enabled, otherwise close. Course roster links to management. My waitlists shows time and expiry. Enabled the demo queue and confirmed the expiry job ran. TypeScript checked. Manual concurrent booking review pending.

## 2026-12-16 — Competing booking requests

- Applied migration 46. Approval locks the course before reserving a spot and closing other pending unpaid requests for that student and course. Confirmed the existing duplicate was already closed and the paid assignment remained active.

## 2026-12-16 — Parent Payment Center

- Adapted the instructor layout for family totals, payable bookings, receipt search, Session balances and student documents. TypeScript checked. Manual browser review pending.

## 2026-12-16 — Instructor Payment Center layout

- Used the Stitch instructor profile as a layout reference for Payments. Promoted PayPal KPIs, grouped Session totals beside revenue on wide screens, and consolidated billing tools, course pricing and student plans. Manual review pending per the requested quota.

## 2026-12-15 — Borderless course discovery grid

- Changed discovery to a course-first grid with an optional map, a filter and family-course rail, and student, code and search controls grouped at the top. Used existing sample data and initials, with borderless cards and controls. Chrome verified the layout, filters, map navigation and enrollment review at 320px and 1280px with synthetic responses.

## 2026-12-15 — Enrollment workspace mockup

- Adopted the mockup’s compact student and course-code bar, two-column family course strip and discovery layout. Student switching and code entry expand inline. Search and working format, specialty and teaching-location filters sit above the desktop map and instructor cards. Family cards use existing enrollment status and the directory identifies sample data. Chrome verified the disclosures, student switching, family cards, filters, and shared enrollment review at phone and desktop widths.

## 2026-12-15 — Unified parent enrollment

- Combined course-code lookup and instructor browsing inside the existing enrollment route. Preserved the selected student, family suggestions, direct invite links, and course and Session review before enrollment. Legacy Discover links redirect with their filter and instructor context. The directory displays a sample-data label and can hand off offerings that carry a Course code. Verified desktop and 320px Chrome flows using synthetic responses, including enrollment confirmation. The production build completes and lint reports warnings with no errors.

## 2026-12-11 — Form Builder workspace

- Replaced the question-list editor with a three-pane builder: API-backed field palette, live document preview, drag/drop reorder/insertion with click and move-button fallbacks, field/form settings, course assignment, active status and private form-logo controls. Added per-form label, placeholder and textarea-height persistence plus parent/BUDS rendering, retaining canonical BUDS answer snapshots. Added migration 36; it is local and must be applied before the new fields or logo path can be saved. `npm run build` and `npm run lint` complete; browser navigation reached the instructor login screen, but the builder could not be visually inspected without instructor authentication.

## 2026-12-10 — Rename product to Deep Goal

- Updated app title, boot splash, sign-in copy, default branding and user-facing payment/PDF references to Deep Goal. Kept legacy compatibility keys, technical identifiers and historical records unchanged. The required build check is currently blocked by three unrelated `EmptyState` icon-prop type errors in booking/waitlist pages.

Dated record of work done. Newest first. **Grep this file; never read it whole** — it is allowed to grow forever.

## 2026-12-10 — Unified settings hub

- Refactored `/settings` into an always-visible grouped settings hub with live search, clear-search control, icons on every group/row, inline Notifications and Account & Security controls, instructor Business & Operations rows, and Payments & Documents rows. Existing deep-link routes remain available; no tests, lint, build, or browser checks were run per request.

## 2026-12-10 — Shared switch control

- Extracted the Push reminders switch into the reusable `src/components/ui/Switch.tsx` primitive with proper switch semantics, keyboard focus treatment, disabled state, and consistent thumb movement. `SettingsToggle` now composes the shared control.

## 2026-12-10 — Settings navigation refactor

- Added Settings as a desktop sidebar item from the `md` breakpoint upward, kept it out of mobile bottom navigation, and added Account/Settings actions to the shared profile avatar menu for both roles. Settings now receives the active sidebar state while preserving existing routes and forms. Browser and automated checks were intentionally not run per request.

## 2026-12-10 — Configurable instructor locations

- Added instructor-owned reusable Locations settings with name, address, notes, CRUD API, settings navigation and migration 29. Course assignment and location photos remain the next step after this location foundation is deployed.

## 2026-12-10 — Course schedule teaching-day summary

- Added a course-form summary that calculates inclusive teaching days from selected weekdays and season dates, and total scheduled Sessions when per-day session times are configured. Kept per-Session capacity and Course enrollment limits separate. Build verification is pending.

## 2026-12-10 — Shared field validation and decimal inputs

- Updated `src/components/ui/Input.tsx` so required, range, step and type validation appears after blur as an inline red message with invalid-field styling and accessible error linkage.
- Number inputs now default to decimal keyboard/input behavior and `step="0.01"` unless a field explicitly supplies an integer step. Build completed successfully; browser verification was intentionally skipped at the user's request.

## 2026-12-10 — Courses card actions

- Renamed the instructor Courses page heading from “Courses & invites” to “Courses”. Kept invite codes and parent invitations within course management.
- Preserved the card tap target for opening roster/details and moved the secondary ellipsis control to the trailing edge of a compact footer; “Edit course” stays inside its menu. Production build succeeded. Visual browser verification could not run because the environment rejected starting Vite with `listen EPERM`.

## 2026-12-10 — Compact instructor course controls

- Applied the Apple design skill's guidance on grouping and restraint to the instructor course cards. The enrollment count and 44px More actions control now share a line; opening the disclosure still reveals Edit course in normal document flow. The shared parent card layout is unaffected.
- Loaded the live local Courses view at desktop and 375px widths and checked the collapsed and expanded controls. The viewport override was reset afterward.

## 2026-12-10 — Direct course edit action

- Replaced the instructor card's expanding More actions disclosure with a quiet 44px Edit course button beside the enrollment count. This keeps the edit route available without adding a row when pressed; parent cards are unaffected.
- Browser verification was skipped at the user's request. Review the Courses list at desktop and phone widths, and confirm Edit course navigates to the right course while the rest of the card opens details.

## 2026-12-10 — Remove card edit action

- Removed the instructor Courses list card's direct Edit course button and its action row. The full card opens Course details, where More → Edit course remains available.
- Removed the unused card edit props and list-page route builder. Browser verification was skipped at the user's request; inspect the Courses list and Course details edit path manually.

## 2026-12-10 — Small-roster avatars on course cards

- Reused the shared parent-home initials avatar for instructor Courses cards with one to four enrolled students, showing their names in the same compact row. Empty rosters and rosters of five or more retain the count.
- Used the instructor roster data already loaded by the page; no new request or route was added. Browser verification was skipped at the user's request; inspect one-, four-, and five-student cards at phone and desktop widths.

## 2026-12-10 — Compact course card previews

- Applied the Apple design skill's grouping and hierarchy guidance to instructor Courses cards: reduced body padding and the gap above facts, shortened “Course schedule” to “Schedule”, and labeled season dates.
- Kept all four initials avatars for small rosters, shortened visible names to first name plus last initial, and limited the text preview to two names with a remaining count. Full names remain on each avatar's hover title. Zero and five-or-more rosters use concise text.
- Browser verification was skipped at the user's request. Inspect one-, two-, four-, and five-student cards with long names at phone and desktop widths.

## 2026-12-10 — Course details action and workspace pass

- Applied the Apple design skill's action hierarchy and grouping guidance to Course details. The top row now shows Attendance as the primary action, with visible Edit course and Waitlist secondary actions; all use existing routes and 44px targets. The course roster tab is labeled Students, and the four URL-backed tabs share a quieter segmented track.
- Moved the enrolled-student list before the Add a student disclosure. Removed duplicate course facts from Schedule so session times appear sooner; date-change tools are collapsed, with load/save errors and retry visible outside the disclosure.
- Browser verification was skipped at the user's request. Manually inspect the three top actions, Students/Schedule tabs, loaded/empty/error states, keyboard focus and phone-width wrapping.

## 2026-12-10 — Instructor account Settings shortcut

- Routed the instructor navigation avatar directly to existing Settings and gave it the accessible name “Open settings”; the parent avatar still opens Account.
- Removed the instructor Account page's placeholder About card, including version, runtime, compliance and environment rows. Contact and Security now occupy the two desktop columns, with Sign out below Security. Browser verification was skipped at the user's request.

## 2026-12-10 — Apply pending Supabase migrations

- Read the Supabase skill, checked the connected `swim form app` project (`nczochnuyrrpvbihfhqx`) was healthy, and confirmed versions 24–26 were live while 27 and 28 were pending.
- Applied migration 27 (`20261210133339`, instructor reminder status), then migration 28 (`20261210133347`, receipt branding). Before applying 28, retained the branding bucket's existing MIME behavior so WebP business-logo uploads continue working; the migration adds the 2 MB cap.
- Verified both versions appear in migration history, the receipt settings RPC includes the added keys, and the branding bucket remains private with the 2 MB cap. The security advisor returned existing project-wide SECURITY DEFINER and leaked-password warnings; no findings were addressed in this migration task.

## 2026-12-10 — Receipt profile branding (local)

- Audited existing browser-generated payment-record PDFs (jsPDF/autoTable) and uploaded provider receipts (private Storage). Extended the per-instructor JSON settings with legal/contact/address/tax/signature, color, currency/locale/date, page size, visibility and receipt-number fields; added migration 28 and backward-compatible defaults.
- Added private branding-bucket asset upload controls, client MIME/signature/size checks, limited SVG active-content rejection, drawn signature support, reset controls, and PDF rendering of business identity, configured color/page/date/currency, receipt-number text and optional signature. Existing payment-record output remains browser-generated.
- Verification: `npm run build` succeeded; `npm run lint` exited 0 with repository warnings; loaded the settings screen in the existing synthetic-data preview. `git diff --check` is clean.
- Limits: there is no issuance API to snapshot settings or allocate receipt numbers atomically; normalization/EXIF stripping and authoritative server-side image validation are not implemented. SVG sanitization is client-side and not a security boundary. The current settings form is instructor-specific; there is no email path, sample-PDF preview, Unicode font embedding, generated line-item tax/discount model or server endpoint/rate limiting. Migration 28 is live; the client change and native/device checks remain outstanding.

Append at the end of any task that changed project files. One entry per session or per commit. Each line says *what* and, where it matters, *why*. Decisions get their full reasoning in [DECISIONS.md](DECISIONS.md) — link, don't duplicate.

> Seeded 2026-11-04 from `git log` (12 commits, 2026-10-06 → 2026-10-27). Everything before 2026-10-06 predates the repository, so it is not recoverable. Doc files were never committed, so their dates below are file timestamps, marked *(mtime)*.

- 2026-11-10 — Added `Cynthia input.md` as an unapproved planning draft for the new meeting ideas, documenting overlaps with existing recurring slots and external checkout links, the payment-scope decision that needs revisiting, and questions for replanning against the Jan 1 target. Updated the project card to point to the draft; did not promote ideas into committed backlog tasks.
- 2026-11-10 — Expanded `Cynthia input.md` after reviewing the full meeting transcript. Added lesson-type configuration, capacity visibility, manual roster assignment, payment schedules and reminders, reports, absence requests, private-note questions, demo pricing-input feedback, UI notes, and Android/iPhone verification; all remain unapproved planning input.
- 2026-11-10 — Renamed the meeting draft to `Client meeting notes - 2026-11-10.md` for archiving and incorporated the user's follow-up direction: course/slot terminology, recommended messaging and agenda approaches, instructor-only notes, manual payment tracking with receipt attachments, white-labeling, multilingual support, the pending original timeline, and a proposed follow-up time. Updated project-card links; recommendations remain unapproved.
- 2026-11-10 — Recorded the user's payment model direction in `docs/DECISIONS.md`: payments stay external, with optional manual status/dues tracking, reminders, and provider-generated receipt attachments in SplashPass; provider connections and automatic verification remain out of scope. Marked the Nov 5 checkout-only decision as partially superseded and updated the canonical project card.
- 2026-11-10 — Added `Proposed tickets and timeline - 2026-11-10.md` with draft ticket scopes, rough engineering-day estimates, release-gate carryover, Jan 1 sequencing, and recommended scope cuts because the full list exceeds the remaining calendar. Updated `TODO.md` to reflect the manual payment direction and link the planning drafts; no draft tickets were marked committed.
- 2026-11-10 — Added `Feature audit - 2026-11-10.md` as a superficial local-source comparison of current capability and Cynthia's ideas, explicitly separating local implementation from production/device verification. Updated the proposed schedule/roster ticket to account for existing slot assignment and capacity foundations; linked the audit from planning docs and the project card.
- 2026-11-10 — Strengthened the proposed Jan 1 plan with a Cynthia UAT workflow, fixed two-business-day feedback windows, preview release dates (Nov 27, Dec 4, Dec 11), feature freeze (Dec 18), acceptance/go-no-go (Dec 22–23), production deployment checks (Dec 28–30), and Jan 1 web launch gate. Added explicit web-vs-Android launch assumption and scope-freeze/change-control conditions.
- 2026-11-10 — Made Cynthia's testing a named P0 ticket with preview materials, parent/instructor test data, pass/bug/change-request triage, and four dated UAT windows. Added the web launch decision gate and refreshed the draft effort range to include UI, UAT coordination, go/no-go, and launch work.
- 2026-11-10 — Reworked the preview sequence so Preview 1 covers the core course/slot/location slice on Dec 4, Preview 2 covers at most one major feature (messaging or manual payments) on Dec 18, and final UAT closes Dec 22. Added a confidence rule tied to the original baseline, staffing, preview dates, and production gates.
- 2026-11-10 — Added a more realistic staged release recommendation to the planning draft: shareable synthetic-data teacher demo Dec 11, closed teacher beta Jan 11–22, and broader web launch Feb 1. Kept Jan 1 as the original target but marked it unsuitable for a first-time public rollout; documented that full feature scope may push broad release into March or later.

## 2026-11-04 — Remove unused `CLAUDE.md`

- Removed the Claude-specific pointer; `AGENTS.md` is the sole project agent guide.
- Updated the project card and decision history to reflect the user's Codex workflow.

## 2026-11-04 — Remove unused `.zcode/` folder

- Removed the stale `.zcode/plans/` implementation plan because the user no longer uses `.zcode/`.
- Kept `AGENTS.md` canonical and `CLAUDE.md` as its pointer; removed obsolete zcode references and recorded the updated decision.

---

## 2026-11-04 — Agent memory restructure *(mtime: AGENTS.md, docs/LOG.md, docs/DECISIONS.md)*

- Split the workspace context into the shape from the r/ClaudeCode "3 git repos of markdown" thread: **how I work** → `AGENTS.md` rules with weight + why; **what happened** → this log; **why** → `docs/DECISIONS.md`.
- `AGENTS.md` became canonical; `CLAUDE.md` reduced to a pointer (see DECISIONS 2026-11-04).
- Startup cost measured: 11 docs = 122,289 chars (~30k tokens) if all loaded; `CLAUDE.md` alone was 1,105 chars (~276 tok). New `AGENTS.md` ≈ 6.5k chars (~1.6k tok) so the whole session start fits in one file.
- **Discovered:** `docs/sql/` has duplicate numbers — `12-class-pricing` + `12-class-slots`, `13-enrollment-unique-fix` + `13-payment-methods`. Run order is alphabetical guesswork. Not yet fixed.
- **Discovered:** 5 of 11 docs were untracked in git (`CLAUDE.md`, `CODEBASE_MAP.md`, `DESIGN_PRINCIPLES.md`, `FEATURE_CHECKLIST.md`, `database-schema-reference.md`) — invisible to every other machine and every other agent. Committed with this change.
- Fixed stale `README.md` invite paragraph (claimed `?invite=<uuid>`; code uppercases a 6-char class code via `parentEnrollPath`).
- **Discovered (unresolved):** HEAD is a stale snapshot. Committing the docs revealed 96 modified files (+3094/−2222), 33 untracked, 11 deleted — sources touched up to 2026-11-03, while the last code commit is 2026-10-27. So the repo, not just the docs, was behind the machine. Migrations `12`–`16` are among the untracked files, meaning a fresh clone cannot reproduce the current schema. Left uncommitted pending a decision on how to slice it.

## 2026-10-27 — Stop tracking Firebase key · `fdac207`

- Removed `android/app/google-services.json` from git and added it to `.gitignore`. It carries a Firebase API key.
- Also the date `docs/CODEBASE_MAP.md` was last mapped (216 files, ~248k tokens).

## 2026-10-22 — BUDS clearance, deck roster, swimmer 360, notification settings · `fe61847`

- Instructor deck got live health clearance; swimmer detail became a 3-tab 360 view (activity / BUDS / waivers); notification preferences screen added.

## 2026-10-21 — Questionnaires · `b9783a4`

- Parents sign questionnaires; instructors review signed submissions from the deck. Backed by `07-questionnaire-engine.sql`.

## 2026-10-08 — Motion pass and enrollment polish

- `84203ec` slow water drift on class cards, staggered starts so they don't pulse in unison.
- `e8c1855` same drift shared with the class-code banner, progress button, coach greeting.
- `06c5481` parent enrollment and progress updates made easier to complete and find.
- `8bcaacf` instructor day schedules, deck sessions, parent progress diary.

## 2026-10-07 — Class-based enrollment · `59582a5`, `fdf727b`

- Replaced UUID invites with 6-character class codes; added role routing and refreshed both UX shells. This is the change that made `README.md`'s invite section stale.
- Brand mark simplified.

## 2026-10-06 — First three commits · `41d1cc0`, `48da4a6`, `abeb84d`

- `41d1cc0` SplashPass scaffolding: auth, parent enrollment, instructor signup UI.
- `48da4a6` parent join-class flow, instructor roster, RLS-backed enrollment.
- `abeb84d` refreshed home UIs; Supabase env vars simplified (this is when `envPrefix` dropped the `VITE_` default — see gotcha #1 in the codebase map).

## 2026-11-04 — Consolidate app and documentation changes for push

- User resolved the earlier decision to leave the large app/doc change set uncommitted by asking to push the current code.
- Includes class pricing and slots, payment settings, BUDS report exports, related UI changes, SQL migrations, and Android XML splash assets.
- `npm run build` passes. Deployment state has not been verified.


- 2026-11-04 — Linked instructor-owned checkout from parent class details, made payment settings navigable on mobile, and repaired payment RPC validation and ownership checks.

- 2026-11-04 — Added public `/learn/:instructorId` profiles with selected course details, session pricing, weekly schedules and open time slots, plus Account publishing/sharing controls. Added migration 17 with owner-only edits and a restricted anonymous read RPC. Registration preserves class/time through sign-up and confirmation URLs. Added public website/store configuration; mobile store buttons wait for publication.
- 2026-11-04 — Public-page verification completed with isolated PostgreSQL fixtures (migration replay, publication permissions and availability) and Chrome fixtures at phone/desktop widths (publishing, sign-up links, history and error states). Web build succeeded and Android assets synced. Production migration and public URL configuration remain pending.

- 2026-11-04 — Replaced the stale TODO list with a prioritized, source-backed gap review covering release readiness, enrollment consistency, pricing, timezones, compliance, navigation, payments and notifications. Corrected stale waiver-table and Android asset/Firebase tracking descriptions and marked legacy checklist routes. Documentation-only task; deployment and device behavior were not reverified.

- 2026-11-05 — Completed the feasible SplashPass backlog implementation: transactional pricing and enrollment, class capacity locks, atomic slot claims/idempotent request records, saved pool timezone handling, accurate date-aware form compliance, role shells/URL tabs, schedule exceptions propagated to BUDS and alarms, password recovery, recoverable external checkout settings, removal of inert actions, upload cleanup, route-level loading splits, next-swimmer deck flow, and multi-photo progress logs. Added/revised migrations 18–20 and replay/fixture verification, including legacy photo URL backfill, max-five constraint, instructor payment isolation, parent ownership, pricing rollback, enrollment retry/conflict rollback, and DST wall-clock conversion. Browser fixtures loaded key flows at 390px/1280px, including price-save failure, payment retry/removal, exception retry/cancel/time-change, swimmer detail/edit, multi-photo failed-upload cleanup/retry, and next-swimmer progression. `npm run build` passed; `npm run lint` exited 0 with existing React warnings; main entry chunk is 528.61 kB (153.30 kB gzip) and build still reports a chunk-size warning. `npx cap sync android` completed. Production migrations/deployment, real checkout destinations, push delivery, concurrent multi-connection capacity, native PDF/camera/alarms, and store publication remain unverified. Android stays unpublished and the “Mobile app coming soon” state remains until real store URLs exist.
- 2026-11-05 — Follow-up verification persisted the enrollment request UUID in session storage (no child data) and exercised an ambiguous gateway timeout, hard page refresh, identical re-entry and confirmed response at phone width. Re-ran `npm run build`, `npm run lint` (exit 0; 47 warnings), the isolated PGlite migration/permission fixtures (including migration 20 replay), and `npx cap sync android`. Enrollment's normal route is verified at phone width; TODO C4 records the remaining form-builder, submission, questionnaire and edit-class visual pass.
- 2026-11-05 — Changed the instructor agenda to place sessions from different pools in one two-column grid per time-of-day section at desktop widths, while retaining a single column on phones. Isolated browser fixture confirmed side-by-side cards at 1280px and stacked cards at 390px without horizontal overflow. Build passed; lint exited 0 with 47 warnings. Android assets synced; no device or deployment verification performed.
- 2026-11-05 — Fixed the payment-method “Show to parents” switch thumb, which was positioned relative to the full-height label and clipped vertically. Anchored it to the track and aligned it to the app’s existing switch treatment. Phone and desktop payment-settings screenshots show the corrected switch; build passed and lint exited 0 with 47 warnings. The broader fixture later stopped at an unrelated date-exception retry selector; that flow was not reverified in this pass.


## 2026-11-05 — Route verification and form access

- Added load retry to class edit, builder, questionnaire and signed review. Moved PDF download to the top bar and reserved icon dimensions to prevent horizontal overflow while fonts load. Fixed the password route’s role tab, deep-link Back fallback and whitespace handling to match sign-in.
- Added migration 21 for swimmer-specific signature permissions and fixed identity on daily updates. Migration 22 closes direct reads of hidden payment methods. Reused date-aware class-form lookup in the deck, with a neutral state for unavailable check results. Consolidated setup around the SQL run order and corrected the recovery redirect path.
- Ran isolated database fixtures for migration replay, signature access and payment visibility. Ran browser fixtures at 390 and 1280 px for the routed forms, payment switch, password navigation, deck compliance and public instructor registration handoff. `npm run build` and `npx cap sync android` completed. `npm run lint` exited 0 with 47 warnings. Production, push and device verification remain open.

- 2026-11-10 — Added 19 `[DRAFT]` planning cards with acceptance criteria, estimates, Cynthia review/UAT steps, and proposed dates to the Swim App – Wavefront Trello board; created an editable five-slide release overview PowerPoint for the demo/beta/web-launch recommendation. Cards remain unapproved pending reconciliation with the original timeline. PowerPoint package and layout validation passed.

## 2026-11-20 — Login layout stability

- Reserved shared grid space for Parent/Instructor header and account prompt copy to prevent role switching from shifting the centered login cards. Removed the small SplashPass label above the heading.
- Verified the login screen in the browser at desktop and 375px mobile widths: form card height and top position remain identical across roles. Build succeeded; lint completed with existing warnings elsewhere.

- 2026-11-20 — Moved Forgot password inside the login card below the sign-in button. Verified placement in the browser; `npm run build` succeeded.

## 2026-11-20 — Today loading follows request completion

- Parent Today now waits for swimmers and their lesson/BUDS outlook before showing metrics, filters, lessons or empty states. Outlook completion is tied to the swimmer data it belongs to; failures end loading with an error.
- Instructor Today waits for classes and the selected day’s agenda before displaying its summary. Obsolete agenda responses are ignored after day changes or unmount.
- Verified actual page components in a temporary browser fixture with manually completed requests: parent stays loading after swimmers resolve, renders after outlook resolves, and shows outlook errors; instructor waits for both agenda and classes, returns to loading on day changes, and displays failed-request errors. `npm run build` succeeded; lint completed with existing warnings. No production data was changed.

## 2026-11-20 — Rename Classes to Courses

- Renamed course screens, components, hooks, types, filenames, domain fields, navigation builders and query parameters across the application. Updated parent/instructor navigation, invitations and enrollment, public listings, form labels, PDFs and local/server reminder copy. CSS class names and installed notification identifiers retain their technical meanings.
- Added canonical course routes and redirects for old class URLs/query parameters, including nested Back links. API adapters map existing database fields and enrollment/public-page RPC payloads to course domain fields. Existing Supabase tables, columns, RPC names and migration files remain intact; no schema migration is required.
- Updated active setup, design, feature-checklist and code-map documentation and recorded the terminology decision. Existing planning drafts and historical log entries remain historical records.
- Verification: `npm run build` succeeded; `npm run lint` completed with existing warnings. Temporary checks verified 27 navigation, legacy-link, error-copy and API-adapter assertions and compared database query contracts across 28 API/Edge Function files with no changes. Browser fixtures loaded instructor course list/create/roster/share and parent course list/detail/invite enrollment with sample data, checked old-link redirects and a 390px mobile layout, and reported no console errors. No live records were changed. Web/Edge Function deployment and Android device verification remain separate release steps.

## 2026-11-20 — Courses contain sessions

- Audited individual-meeting references and standardized Session/Sessions across parent/instructor Today screens, schedule/session-time pages, creation/editing, enrollment, check-ins, public listings, exports, reminders and attendance copy. Course remains the offering used for enrollment, join codes and course settings; the instructor Today summary now labels its meeting count Sessions.
- Renamed session-related domain identifiers, timing fields, report types and alarm helpers/files. Existing slot URLs, schema identifiers and installed notification identifiers remain compatible.
- Added presentation normalization for legacy BUDS lesson wording and normalized fitness recognition, question deduplication and report grouping so old snapshots still work. Stored question/answer snapshots are not rewritten.
- Updated active terminology guidance and the dated decision. `npm run build` succeeded; `npm run lint` completed with existing warnings. Temporary checks verified 14 session/BUDS compatibility assertions plus the prior 27 course/navigation/API assertions; static comparison across 28 API/Edge Function files found unchanged database query contracts. Browser sample-data fixtures verified parent/instructor Today, course schedule and individual session pages, including 390px mobile Today, with no console errors. Production/device rollout remains pending.

## 2026-11-20 — Today card navigation

- Made the Today swimmer avatar a keyboard-accessible profile button and the full session-time preview a button opening the selected swimmer’s course details/schedule. Kept the existing swimmer-name profile action and course-name action. Added clear accessible labels and focus feedback; cards without navigation callbacks retain plain display elements.
- `npm run build` succeeded; lint completed with existing warnings. Browser fixtures clicked avatar and name to the correct swimmer profile, returned with browser Back, and clicked the time preview to the corresponding swimmer/course page. Verified the rendered Today layout.

## 2026-11-20 — Remove parent Leave course flow

- Removed the enrollment/Leave course section and spot-forfeiture warning from parent course details, plus Leave course and its confirmation from the swimmer’s Courses & schedule tab. Removed the unused parent enrollment deletion API helper and associated state/handlers. Preserved copy/payment error display after removing the enrollment section.
- Updated active feature/map documentation and recorded the decision. `npm run build` succeeded; lint completed with existing warnings. Browser fixtures loaded both parent views and confirmed zero Leave course buttons or forfeiture warnings. No existing enrollments or database policies were changed.

## 2026-11-20 — Embed health notes in swimmer profile card

- Moved parent swimmer Health notes into the main identity card. Added an embedded variant to the shared HealthNotesCard with a divider instead of a separate bordered card; retained note highlighting, empty guidance and Edit navigation. Default shared-card presentation remains available elsewhere.
- `npm run build` succeeded; lint completed with existing warnings. Loaded the user’s actual swimmer page and verified the note section is nested in the identity card, with the note and Edit control visible.

## 2026-11-20 — Simplify student details headings

- Changed the parent swimmer page shell title to Student details, removed the duplicate name beside Back, and promoted the profile-card name to the page h1. Back and Edit profile remain at opposite ends of the action row.
- `npm run build` succeeded. Verified the user’s actual page in the browser: Student details appears in the header and the name appears once in the profile card.

## 2026-11-20 — Clarify parent swimmer course cards

- Replaced the ambiguous course/form-chip block with an enrolled-course card: status, coach, labeled session time and pool, guidance when time is unassigned, Forms & check-ins rows with explicit Sign/Signed states and a count awaiting signature, plus a View course footer. Signed rows are informational; unsigned rows retain questionnaire navigation. Course links preserve the Courses tab as the return destination.
- `npm run build` succeeded; lint completed with existing warnings. Verified the user’s actual course/forms, clicked View course and returned to the Courses tab, and inspected 390px mobile and the existing viewport. Long titles wrap and all course/form actions remain visible.

## 2026-11-20 — Remove parent activity filter

- Hid the All/Photos/Notes selector on the parent swimmer timeline and ensured all logs display. Added an optional filter-display prop to the shared timeline; instructor views retain their default filtering behavior.
- `npm run build` succeeded. Verified the user’s Activity & photos screen has zero Filter activity controls and still renders the progress note, photo and cheer state.

## 2026-11-20 — Separate schedules, forms and waivers

- Removed forms/check-ins from parent swimmer course cards so Courses & schedule focuses on enrollment, coach, pool, session time and course navigation. Renamed Waivers to Forms & waivers while retaining the existing `?tab=waivers` URL.
- Added pending non-daily course forms grouped by course, signed documents grouped by stable course ID with signature dates, and a separate daily BUDS section linking to Today with check-in history. Extended signed-history API mapping with the existing database course ID; no schema change. Updated the three tabs to a responsive segmented control so all labels fit on phones.
- `npm run build` succeeded; lint completed with existing warnings. Verified both tabs on the user’s actual page, pending/signed separation, opening the pending questionnaire and browser Back, the empty daily-history state, no forms on course cards, and mobile layout without horizontal overflow. Browser console had no errors. No form was signed and no stored data changed.

## 2026-11-20 — Parent signed-document and BUDS download history

- Added parent PDF download actions reusing the existing signed-submission exporter for saved course forms and daily BUDS. Kept parent RLS and checked that a fetched submission belongs to the displayed swimmer; added busy, error and completion feedback.
- Reworked the archive into a dedicated Document history component with signing-month groups, individual dates/type/course context, ten entries at a time and Load older records. History API paginates in stable signing-date/ID order beyond the default response limit, with a missing-session-column fallback that does not swallow access errors. No existing form data or schema changed.
- `npm run build` succeeded; lint completed with existing warnings. Downloaded the real parent signed form and a sample daily BUDS PDF through the browser, rendered and visually inspected both layouts (including the BUDS signature page). Browser fixtures verified 10→12 older entries and the oldest entry’s correct submission ID. Temporary API checks verified 1,101 retrieved records, stable page ordering, legacy-column compatibility and permission errors without fallback. The actual swimmer currently has one saved historical submission, dated Oct 13, 2026.

## 2026-11-20 — Edit health notes through Edit profile

- Removed the Health notes Edit shortcut from the parent swimmer card and directed its empty-state guidance to Edit profile. The profile editor already contains the notes field.
- `npm run build` succeeded. Verified the actual parent page: notes remain visible, the separate Edit action is absent, and Edit profile remains available.

## 2026-11-20 — Move document history to its own screen

- Added a dedicated parent `/swimmers/:childId/documents` route. Forms & waivers now links to the separate screen; the full dated archive and PDF actions render there, with a Student details back link.
- Removed history fetching from the profile tab so it loads only when parents open the dedicated view. Updated the feature checklist and project status. Left `docs/CODEBASE_MAP.md` unchanged per user instruction.
- `npm run build` succeeded. Verified the dedicated route in the browser with two saved records across separate months and the individual PDF download controls visible.

## 2026-11-20 — Simplify parent swimmer cards

- Removed the course previews and the bottom Progress, health notes & forms action from `/swimmers`. Each full swimmer card now opens Student details; enrollment remains available from the page-level action. Updated the feature checklist and project status.
- Per user preference, skipped browser verification. `npm run build` succeeded.

- 2026-11-20 — Improved instructor Today session card hierarchy: course title first, compact session status, grouped time/duration, plain pool metadata, separated deck-check section, amber medical/form note chips, and a quiet forms summary with Open deck. Browser-verified real component fixtures at wide and 320px card widths and checked the deck callback. Lint completed with existing warnings and no errors. Build attempted; blocked by existing InstructorFormsPage.tsx:39 using unsupported activeTab="forms". Temporary preview files removed.

- 2026-11-20 — Kept instructor Today mounted during agenda requests: loading/errors now live in the pool agenda section, the date picker remains usable, hero totals show dashes until ready, and the daily prompt cannot open a stale session while loading. Verified pending, empty, failed and recovered date requests in the real screen with temporary browser fixtures; removed the fixtures afterward. Production build succeeded; lint completed with existing warnings and no errors.

- 2026-11-20 — Removed instructor Swimmers Missing/Issues/Completed filters and the enrollment-to-form-status mapping: the API returns active enrollment links, not form/check-in status, so Completed was misleading and Issues unreachable. Kept search, clarified its swimmer/parent/course scope and updated the empty-search reset copy. Production build succeeded. Visual checking left to the user as requested.

- 2026-11-20 — Clarified parent enrollment hierarchy: profile entry shows the preselected swimmer in a compact Enrolling swimmer summary with Change; shared selection comes first with compact Existing/New controls and a visible selected check. Added a Find the course section with code guidance, reduced the shared code input height/radius, simplified the confirmed course banner title, and made the enrollment action rectangular. Removed duplicate first-child instructions. Build succeeded; targeted lint completed with existing warnings and no errors. Visual review left to the user per their request.

- 2026-11-20 — Added family course suggestions to parent enrollment using other children’s active enrollments, deduplicated by course and excluding the selected swimmer’s active/pending enrollments. Each suggestion names the enrolled children and shows instructor/schedule context. Selecting a suggestion reads its invite code through the existing parent API and opens normal course review before confirmation; code entry remains available. Build succeeded; targeted lint completed with existing warnings and no errors. Visual review left to the user as requested.

- 2026-11-20 — Moved Parent Today’s Add child (+) action outside the swimmer filter scroller so it stays visible on mobile; swimmer names scroll in the remaining width. Increased its touch target to 40px and added a visible keyboard focus outline. Production build succeeded; visual review left to the user as requested.

- 2026-11-20 — Aligned instructor agenda session cards with parent CourseOverviewCard styling: stable course-accent wave header and compact timing badge, inset session/pool details with secondary duration, Swimmers/count section with avatar/name rows and explicit medical/form notes, and retained the quiet forms/Open deck footer. Evening and other shift banners unchanged per user request. Production build succeeded; targeted lint reported no warnings or errors. Visual review left to the user as requested.

- 2026-11-20 — Refined instructor session cards toward the parent course reference with more breathing room above schedule/pool details, season dates when available, and a simple enrolled count. Swimmers now appear as wrapping compact badges with 32px initials avatars and optional session times; removed visible Medical note text while retaining the medical icon/tooltip, and kept form alerts visible. Evening banner unchanged. Production build and targeted lint succeeded. Visual review left to the user as requested.

- 2026-11-20 — Refined shared parent/instructor page navigation: compact single-row back/title hierarchy, 44px circular chevron back control with keyboard focus treatment, 20/24px wrapping titles, and content-aligned heading widths including wide instructor screens. Removed the decorative gradient stripe and separate back row. Updated the design guide’s stale PageTopBar pattern. Production build and targeted lint succeeded. Visual review left to the user as requested.

- 2026-11-20 — Clarified instructor agenda cards as session previews and gateways to roster work: Current/Next session context, more prominent session time, and a full-width Open session roster footer explaining “Mark attendance and review BUDS check-ins.” Kept the whole card clickable, moved forms status into the secondary summary, and removed course season dates to focus on the selected session. Shift banners unchanged. Production build and targeted lint succeeded. Visual review left to the user as requested.

- 2026-11-20 — Condensed instructor agenda session cards into quick roster entry points: retained course-color/status header, made time prominent with plain pool metadata, removed redundant session labels/inset panels/duration and large footer treatment, combined swimmer/form counts, and limited swimmer previews to two compact avatar badges plus a remaining count. Kept the whole card clickable with Open roster and Attendance · BUDS review in a small footer. Shift banners unchanged. Production build and targeted lint succeeded; visual review left to the user as requested.

- 2026-11-20 — Removed the instructor agenda session card’s hover translation so it stays stationary while retaining hover color/shadow feedback. Visual review left to the user as requested.

- 2026-11-20 — Improved session roster swimmer cards: existing health notes now remain visible in a labelled amber block instead of a collapsible toggle; Log progress is the first, filled teal action with a 44px target and full width on mobile. Signed form and Call parent remain secondary with 44px targets; attendance controls retain their behavior. Updated the design guide to match. Production build and targeted lint succeeded; visual review left to the user as requested.

- 2026-11-20 — Made shared parent/instructor Activity & photos posts smaller: capped timeline width at 576px, reduced card padding and vertical gaps, shrank author icons/headings, capped single photos at 320px, and used compact two-column multi-photo galleries. All note text, photos and role-specific actions remain available. Updated the design guide. Production build and targeted lint succeeded; visual review left to the user as requested.

- 2026-11-20 — Audited parent/instructor route builders, guards, dispatch, public/auth links and back flows. Fixed trailing-slash normalization and invalid time-slot guards; moved legacy course slots/share/manage redirects out of render and preserved query context. Back now uses tracked app history depth, role/invite corrections replace entries, and enrollment query cleanup preserves history state. Course submissions return to Forms; form cancel/save returns to its source; created swimmer profiles replace the completed creation form. Parent profile tabs preserve their return origin without stacking tab history. Corrected shell titles for deck/progress/student tabs/add-swimmer/BUDS, matched submission navigation tabs to their origin, and renamed enrollment completion action to Done. Verified 81 temporary navigation assertions across 41 private route examples, public/password paths, legacy/back links, role correction and mocked browser history. Production build succeeded; lint completed with existing warnings and no errors. No live authenticated/data-access walkthrough performed; manual UI review remains with the user.

- 2026-11-20: Added shared liquid-glass navigation/title bars to parent and instructor shells, including mobile navigation, reflective back/selected-tab controls, and reduced-transparency/unsupported-browser fallbacks. Verified the live parent Student details screen in Chrome; build and lint succeeded.

- 2026-11-20: Refined glass styling using the supplied button markup as inspiration: rounded title capsule, inset 44px back control, circular reflected highlights and stronger beveled edges. Visually verified the live Account screen; build and lint completed (existing lint warnings remain).

- 2026-11-20: Restored the original plain 32px back button at user request; retained the glass title container. Supersedes the inset 44px glass back-button treatment above. Verified live Courses screen; build blocked by unrelated unused declarations in ProgressTimeline.tsx.

- 2026-11-20: Separated the original back-arrow button from the glass title capsule at user request. Verified live Swimmers screen; npm run build succeeded.

- 2026-11-20: Limited liquid glass to the full-width sticky title/back header per user clarification, superseding the capsule/control treatments above. Restored original title, back-button spacing, desktop navigation, selected tabs and mobile navigation; removed unused glass control styles. Verified live Today screen; build succeeded.

- 2026-11-20: Removed shadows from desktop/mobile navigation bars and the glass title header for a less intrusive appearance. Verified live Today screen; build succeeded.

- 2026-11-21: Audited parent signup/enrollment, instructor course creation and daily BUDS. Preserved password spaces through signup, sign-in and password changes; rejected blank signup names; preserved invite links on transient lookup failures, gated enrollment on swimmer loading, and added a forms handoff. Course creation now validates timezone and prevents duplicate submission. BUDS uses the scheduled session time, supports same-day updates with a fresh signature after answer edits, validates answers consistently, and preserves review navigation. Isolated browser fixtures and targeted logic checks were previously used; build succeeds. Real browser checks remain for the user.
- 2026-11-21: Restored the existing project log after detecting it had been replaced with a duplicate of the agent guide in the working tree. Kept the original history and appended the current flow audit entry.

- 2026-11-23: Created `output/pdf/splashpass-overview.pdf` and editable HTML with a broader lesson-based program description and five objectives, including planned white labeling. Applied app CSS colors, typography and rounded cards; verified the rendered one-page PDF.

- 2026-11-23: Revised the overview PDF and HTML objectives around customer benefits, replacing internal expansion goals with easier participation and visible progress. Regenerated and visually reviewed the one-page PDF.

- 2026-11-24: Began `Ticket drafts.md` with two white-labeling requirements dictated by the user: configurable business identity/colors/student terminology and branded downloadable PDFs. Trello card creation is deferred until the list is agreed. All 45 open cards on Swim App – Wavefront were archived at the user's request; the board was verified empty.
- 2026-11-24: Added “Mejorar lectura de los cursos” as a separate second ticket in `Ticket drafts.md`; its two requirements await clarification.
- 2026-11-24: Drafted the course-editing ticket requirements in Spanish: accessible editing, days first, schedule/capacity validation, and session durations from 5 to 60 minutes in five-minute increments. Simultaneous-student capacity calculation remains to clarify.
- 2026-11-24: User corrected the course-editing ticket language to English and clarified sessions are usually one-on-one. Updated the draft to validate capacity against one-on-one session slots; this supersedes the Spanish wording and pending simultaneous-capacity question above.
- 2026-11-24: Added a third ticket for parent slot previews before course enrollment, with a suggested slot-details requirement and the user's requested third point to explore a calendar view.
- 2026-11-24: Added “Improve / validate the notification system” as the fourth draft ticket, covering notification logs and distinct teacher/parent notifications; detailed requirements remain open.
- 2026-11-24: Added a fifth draft ticket to make existing PDF download actions easier to find for parents and teachers.
- 2026-11-24: Added a sixth draft ticket for a payment/finance feature informed by other platforms and PayPal/Square integration research. Integration implementation is not decided; the existing external-payment/manual-tracking direction remains unchanged.
- 2026-11-24: Added a seventh draft ticket for a teacher calendar overview and session roster access, separate from parent availability previews. Meaning of “seasons” remains to clarify.
- 2026-11-24: Added an eighth draft ticket for Android/iOS verification of notifications, camera/picture-taking, external payment links, signing, signed PDFs and PDF downloads. This records planned checks, not verification results.
- 2026-11-24: Added a ninth draft ticket for defining a marketing plan and aligning available client content, responsibilities and scope, using concise client-facing wording.
- 2026-11-24: Added a tenth draft ticket for an application maintenance plan covering ongoing needs, client expectations, support availability, scope and pricing.
- 2026-11-24: Added an eleventh draft ticket for creating a user manual; its description explicitly records that scope and requirements must be discussed with Cynthia.
- 2026-11-24: Added the twelfth and final dictated ticket for competitor feature/advantage research and assessment of potential SplashPass adaptations. Draft collection is complete; Trello creation has not yet occurred.
- 2026-11-24: Converted draft requirements to Markdown checkboxes and uploaded all twelve cards to Swim App – Wavefront's To-do list with native Requirements checklists where requirements are defined. The user-manual card retains its Cynthia-discussion description. Renamed workflow columns to Work in progress and Cynthia review, retained To-do and Done, and archived empty Import links/To Present lists.
- 2026-11-24: Created `Three phase plan through January 1.md` for user review, grouping the twelve ticket topics into Nov 24–Dec 6, Dec 7–20 and Dec 21–Jan 1 phases. Payment implementation remains conditional on research/scope; Jan 1 is a review checkpoint, not a launch commitment. PDF conversion waits for user review. Restored Documents and Import links columns at the user's request; Import links shows four restored reference cards.

- 2026-11-24: Simplified the three-phase plan to dated ticket lists and one payment-scope note at the user’s request. Retained all twelve ticket topics; PDF conversion remains pending review.

- 2026-11-24: Generated `output/pdf/splashpass-three-phase-plan.pdf` and editable HTML from the approved simplified plan, using Plus Jakarta Sans and app teal/surface tokens. Rendered and visually verified the one-page A4 PDF.

- 2026-11-24: Added a matching payment-schedule page to the plan PDF/HTML and Markdown: $1,800 total, $750 received, $1,050 remaining split $375/$375/$300 across phases. Payment timing remains to confirm. Verified two-page output and visually reviewed the payment page.
- 2026-11-30: Implemented per-instructor white labeling behind `docs/sql/23-instructor-branding.sql`: business name, private logo upload, singular/plural student terminology, authenticated shell and post-login splash branding, parent-linked instructor branding, and business identity/logo/terminology in BUDS and signed-form PDFs. Colors remain deferred. `npm run build` and `npm run lint` completed; browser verification was intentionally left to the user.
- 2026-11-30: Added a White-labeling link to instructor Settings → General and routed newly created instructors to the branding page after signup or their first confirmed sign-in. `npm run build` completed; browser verification remains for the user.
- 2026-11-30: Promoted Edit course into a visible action on instructor course cards and the Course details header, using the existing canonical edit route. `npm run build` completed; browser verification remains for the user.
- 2026-11-30: Reordered the shared course form into Course details, Schedule, Location, Enrollment and Payment sections; schedule fields now read name, days, times, session length and season dates before the supporting settings. Renamed the edit screen and save action for clarity. `npm run build` and `npm run lint` completed; browser verification remains for the user.
- 2026-11-30: Added shared course schedule validation for positive whole-number capacity and one-on-one slot limits. Create and edit now reject capacity above the generated slot count, while the form displays the available count and clearer slot-preview wording. `npm run build` and `npm run lint` completed with existing warnings; browser verification remains for the user.
- 2026-12-03: Added demo-only payment-center UI for instructor and parent flows with fixture data: Stripe Connect, PayPal and Square connection cards, course payment plans, balances, reminders, receipts, reports, provider selection and demo checkout feedback. Added role-protected `/instructor/payments` and `/payments` routes plus a development-only `/demo/payments/parent` walkthrough route. `npm run build` passed; `npm run lint` exited 0 with existing React/compiler warnings. Browser-verified both payment centers at mobile width; real provider authorization, capture and webhooks remain unimplemented.
- 2026-12-03: Added the instructor payment reports workspace at `/instructor/payments/reports`, modeled on the reference report: date/provider/course/type/status filters, structured family/swimmer rows, provider transaction IDs, status badges, gross/fee/refund/net summaries, inline transaction details, separate fee and refund sections, and demo print/CSV actions. `npm run build` passed; `npm run lint` exited 0 with existing React/compiler warnings. Live provider synchronization remains unimplemented.
- 2026-12-03: Added the instructor `/instructor/payments/settings` demo workspace based on the second reference: per-session lesson fee rules, course deposits, weekly fee accrual day, upcoming charge preview, sibling discounts, customer payment methods, prepaid packages, and gift certificates. Added a Billing settings entry point from Payment center; all controls remain demo state until payment persistence is implemented.
- 2026-12-03: Implemented adaptive role navigation: Payments is a first-class fifth destination on mobile for instructors and parents, payment sub-pages retain the active Payments state, large screens use a persistent sidebar, medium screens retain the compact top navigation, and shell spacing accounts for the safe-area inset. Back/profile controls now meet 44px touch sizing, and duplicate provider-link access was consolidated under Billing settings.
- 2026-12-03: Tightened the payment model around Courses: the existing Course create/edit Payment section owns the per-session price and family-facing payment notes, while Payment Center now presents course-linked pricing and balances rather than creating standalone plans. Provider toggles and account-wide billing settings remain local demo state behind a provider-neutral store for future Stripe, PayPal, Square, or Supabase adapters.
- 2026-12-03: Reframed the payment UI around the approved provider-integration direction. Added instructor provider setup and hosted-checkout lifecycle previews, parent provider handoff and waiting-for-confirmation states, and provider-oriented report/status language for PayPal and Square. Removed fake editable billing rules from settings and kept Course pricing/payment notes on Course edit. This is UI-only: no OAuth, hosted checkout, capture, webhook, reconciliation, receipt storage, or provider verification is connected.
- 2026-12-03: Recorded the user's payment-scope reversal in `docs/DECISIONS.md`, `TODO.md`, `docs/SPLASHPASS_MODULE_TODOS.md`, and `docs/SPLASHPASS_GAP_ANALYSIS.md`: UI first, then hosted PayPal/Square checkout with provider authorization and signed webhooks; direct card handling, provider passwords, autopay, and broader reconciliation remain excluded or separately gated.
- 2026-12-03: Added instructor student-focused payment reports. Payment Center now loads linked students from the instructor roster and opens a real URL-scoped report with student, Course, provider event, fee, refund, and empty-state context. Browser verification covered a student with no events and a fixture student with a confirmed PayPal event; `npm run build`, `npm run lint`, and `git diff --check` completed.
- 2026-12-03: Audited the focused student payment report against the Apple design skill and local screen principles. Reworked the hierarchy so the selected student/course context leads, provider-status meaning is explicit, at-a-glance totals precede refinements, and empty states offer a clear return path. Preserved the all-students report mode and ensured URL-provided course names remain available in the course filter.
- 2026-12-03: Replaced the loose Payment Center course summary with an active-courses workspace backed by the instructor’s real course and swimmer data. Desktop shows a responsive table; mobile shows stacked course cards with price per session, enrollment, season, payment setup status, and direct Edit pricing actions that return to Payment Center.
- 2026-12-03: Fixed Course edit payment hydration so saved numeric prices returned as numbers or numeric strings are displayed, including zero values. Added a clear Saved course price / Not set yet hint; browser verification showed a saved course displaying `750` in the field.
- 2026-12-03: Redesigned the shared Course create/edit form using the Apple design skill: grouped inputs into distinct Course details, Schedule, Location, Enrollment and Course payment cards; added consistent touch sizing, contextual guidance, dynamic capacity feedback, currency-aware price presentation, and an inline family-facing payment summary. Browser-verified the mobile edit flow with a saved `$750` course price.
- 2026-12-03: Completed a white-label terminology and visual audit across authenticated, public, enrollment, health-check, notification, PDF, payment-demo and launch surfaces. Replaced visible swim-specific icons, wave decorations, swimmer/coach/pool/deck/lesson wording and swim-themed demo fixtures with neutral business, student, instructor, location, session and activity language. Kept legacy database fields and compatibility routes unchanged, verified `npm run build` and `npm run lint` (existing warnings only), and visually checked the local login screen with the neutral building icon.
- 2026-12-03: Removed the instructor Payment center hero-level `Manage course pricing` button because it was too narrow for the page context. Pricing remains available from each active course row; reports and Billing settings remain in the lower review section. `npm run build` and `npm run lint` completed, and the rendered payment page was browser-verified without the hero action.
- 2026-12-03: Started the prototype-app reference map from the supplied home-screen screenshot. Preserved the original image at `docs/reference/prototype-app/home-screen.png` and documented the observed Daily Details navigation, schedule, student, payment and communication features in `docs/reference/prototype-app-map.md`; further behavior remains to verify from additional screenshots.
- 2026-12-03: Expanded the prototype-app map with a feature-capture standard covering navigation, actions, data, permissions, states, communications, payments, scheduling, reporting, printing, responsive behavior, terminology and open questions for each future reference screen.
- 2026-12-03: Preserved a second supplied prototype screenshot at `docs/reference/prototype-app/home-screen-communication-actions.png` and expanded the map to document the Daily Details home-screen communication actions (`Send Email`, `Send Invoice`, `Send Text Message`) while leaving recipient and send-flow behavior explicitly unconfirmed.
- 2026-12-03: Preserved the supplied calendar screenshot at `docs/reference/prototype-app/calendar-date-switcher.png` and documented the scrollable month grids and clickable date links used to switch the Daily Details day, with transition behavior and date-availability rules still to verify.
- 2026-12-03: Preserved `Printable - Week of Feb 02, 2026.pdf` as `docs/reference/prototype-app/printable-week-of-feb-02-2026.pdf`, visually reviewed both pages, and documented the Printable workflow. The map records user-confirmed weekly/monthly/other report scopes while using the PDF as direct evidence for the two-page weekly schedule, student/contact, balance and availability format.
- 2026-12-03: Preserved the supplied Schedule Viewer menu at `docs/reference/prototype-app/schedule-viewer-menu.png` and added its seven visible destinations to the prototype navigation map: Weekly Details, Daily Details, At-A-Glance, Entire Schedule, Permissions, Diagnose Issues and Session Start Dates.
- 2026-12-03: Preserved the supplied Weekly Details screenshot at `docs/reference/prototype-app/weekly-details-view.png` and documented its week-level schedule matrix, ten-minute availability rows, per-day condition checks, student assignment, bulk communications, and Expand Lessons / Contract Lessons operations; exact mutation scope remains to verify.
- 2026-12-03: Preserved the Weekly Details action-bar close-up at `docs/reference/prototype-app/weekly-details-actions.png` and confirmed the visual grouping of three communication actions above the two week-wide lesson-timing actions.
- 2026-12-03: Added a durable structured evidence index and record format to `docs/reference/prototype-app-map.md`, assigning stable IDs to all seven current prototype references and defining the fields future screenshots, PDFs and demonstrated flows must capture.
- 2026-12-03: Preserved the Students view at `docs/reference/prototype-app/students-view.png`, added stable ID `STUDENTS-01`, and documented student/account records, contact and notification data, sibling and archive actions, bulk communication/payment/account operations, mailing labels, and unformatted data export. Row colors and abbreviated notification states remain unconfirmed.
- 2026-12-03: Preserved the Account Details view at `docs/reference/prototype-app/account-details-view.png`, added stable ID `ACCOUNT-DETAILS-01`, and documented account summaries, linked students, per-student lesson fees, automatic invoicing, payments/credits/charges, schedules, forms, portal access, and prior-year summaries.
- 2026-12-03: Preserved a clearer student-context capture of the same Account Details screen at `docs/reference/prototype-app/account-details-student-context.png`, added stable ID `ACCOUNT-DETAILS-02`, and linked it to the existing account-level record. The separate Student Info profile remains unobserved.
- 2026-12-03: Recorded an emerging product-orientation insight in `docs/reference/prototype-app-map.md`: the supplied prototype appears management/administration-centered, with strong account, payment, scheduling, contact, reporting and bulk-operation workflows; teaching/progress capabilities have not yet appeared prominently in the captured evidence and remain an investigation area.
- 2026-12-03: Refined the prototype scope interpretation with the user's assessment: the reviewed app is likely focused on money, scheduling, location, accounts, forms, communications, and operational reporting, with student evaluation and instructional progress tracking outside its apparent scope.
- 2026-12-03: Added a `Reference baseline for future TODOs` to `docs/reference/prototype-app-map.md`, organizing the prototype's management capabilities, likely out-of-scope teaching features, and a rule for converting observations into deliberate TODO categories.
- 2026-12-03: Preserved the Settings menu at `docs/reference/prototype-app/settings-menu.png`, added stable ID `SETTINGS-MENU-01`, and documented its nine administrative destinations: Locations, Lesson Types, Fees/Payments, Customer Pages, Emails/Invoices, Text Messages, Forms, Clean Up & Reset, and Your Account.
- 2026-12-03: Preserved the detailed Fees/Payments settings page at `docs/reference/prototype-app/fees-payments-settings.png`, added stable ID `SETTINGS-FEES-01`, and documented lesson pricing, deposits, weekly accrual, upcoming fees, sibling registration/discounts, payment providers and methods, autopay, handling fees, signup payments, packages, and gift certificates.
- 2026-12-03: Preserved the Emails/Invoices settings page at `docs/reference/prototype-app/emails-invoices-settings.png`, added stable ID `SETTINGS-EMAILS-01`, and documented sender identity, administrator notification triggers, email branding, timing/time zones, automatic/manual invoice and form messages, signup/reminder workflows, canned emails, and attachments. Text Messages settings remain to capture.
- 2026-12-03: Preserved the Your Account settings page at `docs/reference/prototype-app/your-account-settings.png`, added stable ID `SETTINGS-ACCOUNT-01`, and documented password reset, account balance/payment access, future-payment authorization, and staff-form records. The screenshot does not show profile-image configuration.
- 2026-12-03: Preserved the Reports and Support menus at `docs/reference/prototype-app/reports-menu.png` and `docs/reference/prototype-app/support-menu.png`, added stable IDs `REPORTS-MENU-01` and `SUPPORT-MENU-01`, and documented their nine reporting/operations destinations and seven help/feedback destinations, including the shared Diagnose Issues entry.
- 2026-12-03: Preserved the Lesson/Student Reports dashboard at `docs/reference/prototype-app/lesson-student-reports.png`, added stable ID `LESSON-STUDENT-REPORTS-01`, and documented its date-ranged summary cards, print/export/annual-comparison controls, full report variants, attendance breakdown options, financial summaries, and lesson utilization charts.
- 2026-12-03: Preserved the Forms report at `docs/reference/prototype-app/forms-report.png`, added stable ID `FORMS-REPORT-01`, and documented year/review filters, sorting, review status, PDF/history actions, range selection, individual/ZIP downloads, analyzed summaries, and browser PDF export guidance.
- 2026-12-03: Preserved the individual form review screen at `docs/reference/prototype-app/form-review-view.png`, added stable ID `FORM-REVIEW-01`, and documented the submitted legal document, participant/guardian fields, e-signature/date fields, Submit action, and separate Reviewed checkbox.
- 2026-12-03: Preserved the Activity Log at `docs/reference/prototype-app/activity-log.png`, added stable ID `ACTIVITY-LOG-01`, and documented its chronological audit entries for fee/status changes, added/deleted lesson blocks, student removals, schedule context, and student-impact statements.
- 2026-12-03: Preserved the Text Report screenshot at `docs/reference/prototype-app/text-report-conversation-view.png`, added stable ID `TEXT-REPORT-01`, and documented chronological versus conversation-oriented text history, search, Submit behavior, and the account-level empty state. Live composing/reply behavior remains unconfirmed.
- 2026-12-03: Preserved the Change Schedule Add Lessons wizard at `docs/reference/prototype-app/add-lessons-schedule-wizard.png`, added stable ID `SCHEDULE-ADD-01`, and documented its seven-step recurring schedule creation flow: date/time block, weekdays, interval, lesson permissions, location, session boundary, and Submit.
- 2026-12-03: Added a “Reference app implementation candidates” section to `Ticket drafts.md` from the feature comparison. It records desired public marketing/enrollment, parent portal, payment, scheduling, school operations, communication, and instructor mobile workflow capabilities. Added pointers in `TODO.md` and the project card; no release commitment or payment-scope reversal was made.
- 2026-12-03: Added a clearly labeled reference-app comparison findings subsection to `Ticket drafts.md` for the requested authentication, branding, enrollment, scheduling, payment, communication, location and family-record gaps. These notes are context for prioritization and are not standalone TODO items.
- 2026-12-03: Created `docs/SPLASHPASS_GAP_ANALYSIS.md` and `docs/SPLASHPASS_MODULE_TODOS.md` after auditing the current working tree, code, migrations, backlog, project log, prototype map, and ticket drafts. The analysis separates implemented, partial, relevant, unnecessary, intentional, decision-dependent, and verification-only differences; records per-module plans and a phased roadmap; and updates `TODO.md` and the project status to point to the new planning source.

## 2026-12-07 — Student billing, payment documents and group Sessions

Implemented nullable student/Course pricing overrides, explicit per-Session percentage/fixed payment stages and timezone-aware due dates, immutable invoice revisions/manual records with separate trusted provider-event status, structured invoice/receipt/PDF settings, private receipt storage metadata and role-scoped URL screens. Migrations 24/25 add rule-owned group capacity, 5–60 minute full Sessions, aggregate parent/public remaining places and shared atomic capacity/conflict checks; Course removal now retires enrollment atomically to retain billing history. Course base pricing and signed-form/BUDS snapshots are preserved. See `docs/BILLING_AND_GROUP_SESSIONS.md` for assumptions, route/file inventory, verification evidence and deployment/native/provider limits. No live migration or provider integration was performed.

Verification for the 2026-12-07 four-ticket implementation: build succeeded; oxlint exited 0 with 57 warnings; diff whitespace check was clean. PGlite checked fresh/replayed/populated 24/25 migrations, group final-place rollback, weekly/dated conflicts, fixed/50-50 plans, future repricing, immutable invoice amounts, private receipts, provider-write denial and cross-account isolation. The complete isolated browser runner succeeded at 390px/1440px with no page errors, covering direct URLs/back, instructor/parent payment views, settings, Course create/edit/schedule/Session capacity, enrollment availability and PDF downloads. Both generated fixture PDFs were rendered and visually inspected. Live Supabase/provider/email/device checks remain open.

## 2026-12-07 — Live billing rollout and requested security checks

Inspected the connected swim form app Supabase project and prerequisites, then applied migration 24 (`20261208020241`) and 25 (`20261208020439`). Hardened internal trigger execution grants and added FK/occupancy indexes before application. Existing Course-price, assignment and saved-form fingerprints matched across rollout. Six disposable Auth accounts exercised real sign-in, billing ownership, 80-vs-100 student/Course pricing, 40/40 stages seven days before a selected Session, invoice immutability after an override change, parent/provider-event forgery denial, private receipt upload/signed download and shared-logo access. Real parent HTTP connections raced for the last group place with exactly one winner.

The requested 14-item security assessment found privileged Supabase secret/service-role credentials in deployed JavaScript and raw Storage accepting non-image bytes with an allowed MIME type. Corrected browser environment exposure locally with named public settings, static env access, build-time privileged-public-key rejection and expanded dotenv ignore rules. The meaningful canary verification runs npm run build, checks 91 built files and rejects secret/service-role public-key configurations; it completed successfully. Fixed-build login and real stored XSS/admin-path probes were loaded in browsers. Git-history pattern scanning and live parameter/ownership tampering probes are documented with their limits in `docs/SECURITY_CHECKLIST_2026-12-07.md`. Vercel deployment and API key retirement were not performed; provider/OTP/email/native boundaries remain explicitly open.

Live cleanup exposed a receipt policy issue: DELETE requires SELECT on unattached owner uploads. Added rerunnable migration 26 and owner/parent/other-instructor PGlite checks. Automatic approval review initially rejected the owner visibility expansion; after the user explicitly approved its target/scope, migration 26 (`20261208051151`) applied and real Storage requests confirmed owner access/deletion with parent/other-instructor denial. All six accounts, three students, the Course/public page, billing rows and five files were removed; temporary credentials deleted, preview server stopped, original 13 Courses/13 profiles/11 students/16 assignments/14 enrollments restored. No customer payment or provider event was created.

Build succeeded; lint exited 0 with 57 warnings; fresh/populated/replayed PGlite verification including orphan cleanup completed. The repository has no test suite. Canonical implementation, release/backlog/module/agent status and security/feature checklists were updated.

## 2026-12-09 — Add Caleb's December 8 meeting checklist

At the user's explicit request, added seven open checklist entries to `TODO.md`: the 50/50 enrollment/before-start payment example, customizable plans, invoice format/logo customization, ChatGPT connection, calendar, waitlist and booking. The module register owns the detailed follow-ups, exact December 8 chat excerpts and unresolved scope; calendar extends SCH-01 and waitlist is separated from FAM-02. Existing local payment stages/document settings remain partial coverage rather than evidence that these full requests are complete. Updated the project card's status/open tasks without changing project rules or binding decisions; the earlier transcript-derived proposal remains pending approval. No application code, migrations, external tickets or integrations were changed. Documentation links, checklist coverage and whitespace were checked; no application build was needed for this documentation-only update.

- 2026-12-09 — Implemented the approved instructor calendar in the actual app: URL-backed Day/Week/Month, Course/location/availability filters, individual capacity-aware Sessions, BUDS/mandatory-form readiness first, direct flagged-submission review and owner-scoped recorded reminder outcomes. Available times derive from saved recurring rules and explicitly change a weekly placement; shifted dates retain the base assignment time and open the correct effective-time roster. Roster attendance totals now count only the displayed students. No one-off booking, parent make-up flow, drag rescheduling or location-capacity model was introduced. Scope/why recorded in DECISIONS and SCH-01; broader checklist work stays separate.
- 2026-12-09 — Added rerunnable local migration 27 for aggregate instructor-owned reminder outcomes without recipient/provider IDs or raw errors; parent raw-log RLS remains unchanged. Updated reminder source for a two-hour pre-Session window, full/shifted assigned times, unassigned-student suppression, explicit Session-date submissions, registered-device retries and checked log writes. Migration 27 is not live and the client/Edge Function have not been deployed. Provider acceptance is labelled separately from actual delivery.
- 2026-12-09 — Verification: `npm run build` succeeded; `npm run lint` completed with warnings and no errors; `git diff --check` clean. `scripts/verification/calendar.mjs` exercised date/leap/DST boundaries, 5–60 minute slots, buffers, capacity, shifted/short/cancelled rules and actual reminder planning/dispatch code using isolated responses. PGlite fresh/populated replay verified migration 27 ownership, parent/anonymous denial and unchanged parent raw-log access. Actual app browser pass with the loopback-only `calendar-fixture.mjs` verified Day/Week/Month, date/filter/back/refresh context, BUDS review, shifted roster, successful recurring assignment/capacity refresh, failures/retry/stale-date handling, cancellation exclusion and available-only filtering at desktop and narrow phone sizes (291/354 CSS px, no horizontal overflow). Preview uses synthetic data; actual cron/provider/device delivery and migration/client/function rollout remain open.

- 2026-12-09 — Refined the implemented calendar at Caleb’s request to retain the existing greeting, visible banner waves and morning/afternoon/evening brackets. Replaced detached readiness, reminder and availability sections with one calendar workspace: open totals live on day pills, and actual chronological Session rows/cells contain names/avatars, BUDS/form indicators, recorded push outcomes and recurring assignment actions. Weekly empty and partial Session cells expose assignment directly; Month and mobile Week use the same grouped schedule. Kept URL/back context and existing capacity/assignment semantics. Extended the isolated browser fixture with an evening Course. Browser verified assignment from daily/weekly cells, day-pill capacity updates, shifted-date display, BUDS review and return, inline unknown/error behavior and phone/desktop layouts; corrected a JSX typo caught during the last phone-label pass, then repeated build and browser verification. `npm run build` succeeds; lint completes with warnings and no errors; isolated calendar/reminder checks and `git diff --check` succeed. No new migration or live deployment in this refinement.

- 2026-12-10 — Completed the requested source-wide UX/action audit and targeted local implementation, documented in `docs/UX_AUDIT_2026-12-09.md`: roles, top tasks, source-derived tap/view counts, per-screen P/S/T inventory, Current/Proposed/Reason table and unchanged decisions. Applied the user-linked Apple Design skill's hierarchy/accessibility guidance within the existing React/Tailwind/Material language. Added native inline More/Disclosure primitives; promoted calendar BUDS review in the toolbar; disclosed filters, roster Add student and slot QR sharing; moved Course/profile edits and payment maintenance into More; confirmed recurring removal in place; removed duplicate empty-state creation controls; added student/Course retry states and a malformed-billing guard. Shared buttons/summaries now have a 44px floor and focus treatment, and the signer caption uses existing teal-800 (computed 7.58:1 on white versus 1.86:1 before). Required attendance, safety review, signing semantics, routes, permission/data contracts and all features remain available. Updated design guidance and the project card without applying a migration or deploying.
- 2026-12-10 — Verification: final `npm run build` succeeded (944ms Vite bundle); `npm run lint` completed with warnings and no errors; existing isolated calendar/reminder checks completed; whitespace check clean. Synthetic browser coverage includes calendar BUDS/filter return, Course card/detail edits, roster disclosure and canceled removal, recurring assign/cancel/confirmed removal, payment tools/student pricing/malformed-response recovery, parent/student errors and one-action empty states, profile editing, enrollment confirmation and secondary enrollment reset. Inspected More Escape/focus return, representative 44px targets, actual signer caption color and parent narrow layouts (smallest measured parent viewport 436 CSS px, no horizontal overflow). No live account, enrollment, legal signature, payment or notification was created. After inactivity the final browser reconnect timed out; the requested temporary viewport reset could not be confirmed. Keyboard-only signing, full screen-reader/native/smallest-phone verification, progress auto-advance policy and the populated form-builder pass remain open.

- 2026-12-10 — Restored the instructor calendar greeting banner’s original three rotating aqua wave layers from the earlier implementation, replacing the stretched static SVG curves. Kept the original 72/54/96-second timing, fills and opacity, scoped the CSS to the agenda banner, and disabled animation for reduced-motion preferences. Existing Course accents and calendar behavior remain unchanged. `npm run build` succeeded, lint completed with warnings and no errors, and the actual browser banner was visually inspected with all three animation layers confirmed. No deployment.

- 2026-12-10 — Removed the duplicate upper date/day controls from the instructor Day view at Caleb’s request, retaining the large teal day pills and open-place counts. Integrated previous/next week and Today into that same strip with month/year context; Week and Month retain their existing range navigation. Date/view/filter URLs and callbacks remain unchanged. Production build succeeded; lint completed with warnings and no errors. Browser verified week paging both directions, direct day selection, Today, Week/Month controls and return to Day with one date-selector navigation; visually inspected the teal strip. No deployment.

- 2026-12-10 — Investigated Cynthia data appearing after another login. Confirmed the review app on 4176 was connected to the loopback fixture API on 54329; its mock Auth returned the same synthetic instructor for non-parent logins, so this was not evidence of real cross-account database access. Cynthia branding, three Courses and six students were in-memory fixtures, not seeded Supabase rows. Stopped both fixture preview processes (discarding the fixture request log), restarted 4176 with the existing normal public Supabase configuration, confirmed the served backend URL and publishable key type without printing keys, and visually verified the real sign-in screen. No database rows, schema or migrations were changed. Restricted future fixture token logins to calendar@fixture.test and parent@fixture.test and redacted all auth request bodies; loopback-only checks confirmed rejection of other emails, accepted fixture login and log redaction. The fixture is stopped after verification.


- 2026-12-10 — Audited and tightened instructor Day, Week and Month at Caleb’s request; the detailed findings live in `docs/UX_AUDIT_2026-12-09.md`. Replaced one full Week grid per Course time zone with a single chronological seven-column agenda and removed blank-hour space/internal vertical scrolling. Kept Course-local dates/times with date-specific zone labels for mixed-location schedules. Compacted greeting/totals, shared Session rows, shift headings, day selectors, Month cells and exception badges; Filters now uses an accessible 44px icon disclosure. Grouped consecutive unassigned times into inline choosers retaining original Session objects, and collapsed repeated cancelled-slot notices into one window. Flagged BUDS details remain expanded, medical-note indicators remain visible, and exact roster/recurring-assignment actions remain available. Updated the project card and canonical audit without changing backend contracts or applying a migration.
- 2026-12-10 — Calendar density verification: production build succeeded; lint completed with 57 warnings and no errors; isolated calendar/reminder checks cover zone/DST labels, grouped-slot boundaries/source identity and cancellation consolidation. Browser inspected all three desktop layouts and narrow phone layouts, including actual 320px Day/Month targets (44.31px minimum width), no text/document overflow and no nested vertical scrollers. Synthetic flows verified BUDS review/return, original shifted Session roster time, original recurring assignment time/date and an individual time selected from a grouped chooser. Simulated check-in/reminder failures retained unknown state and Retry, and recovery restored status. Shortened the Week range label after the 320px check caught Today wrapping onto another row. Verification used a separate synthetic preview on 4177/API 54330; the normal preview’s backend configuration on 4176 was left unchanged. The separate preview/API were stopped and the temporary browser viewport reset after verification. No real account data, attendance, enrollment, legal signature, payment or notification was changed; native/device checks and deployment remain pending.


- 2026-12-10 — Added a visible instructor Payment center shortcut to invoice/receipt design settings and two synthetic payment examples (recorded and awaiting provider) that generate or print payment-record PDFs from the current, possibly unsaved document settings. Sample records use an explicit Demo student and sample labels, are local constants, never enter Supabase, do not represent provider-confirmed payment, and do not advance receipt numbering. Loaded the settings URL in the local app; the app correctly required instructor sign-in, so authenticated content could not be viewed without account credentials. `npm run build` remains blocked by existing unrelated `icon` props passed to `EmptyState` in CourseWaitlistPage, ParentBookingsPage and ParentWaitlistsPage.

- 2026-12-10 — Adapted the Stitch Course Schedule mockup into reusable `CourseWeeklySchedule`: responsive weekly timetable and stacked list, filters for all/open/assigned slots, and weekday/time cell navigation into the existing recurring assignment screen. Kept capacity data, the unassigned-student section and date-change controls connected. `npm run build` succeeded; visual browser review remains for Caleb.
- 2026-12-10 — Made the shared sticky page title bar more compact on desktop by reducing vertical padding and aligning its title to the right edge of the content column. Preserved the 44px back target and existing mobile alignment.
- 2026-12-10 — Corrected the title-bar alignment after clarification: keep both the back control and title at the far left of the instructor content area, and remove the centered max-width wrapper that had inset them on wide desktops. Preserved compact desktop padding and the 44px back target.
- 2026-12-10 — Compacted the instructor Course details header: reduced overview spacing and fact icon/row sizing, displayed payment notes as one teal-accented inline row, and applied a restrained teal surface to the facts strip and section tabs. Kept Attendance, Edit course, Waitlist, join code, term state, summary facts and payment content intact.
- 2026-12-10 — Reworked the Course details overview to match the supplied reference: status/date/join code and existing actions sit above the course title, followed by a divider and three concise facts. Added the existing stable course-accent waves behind the content, and included payment terms with price while retaining installment schedule details. Production build succeeded; visual review remains for Caleb.
- 2026-12-10 — Capped the Course Schedule timetable height with an internal responsive scroll area, leaving the Session times heading and filters visible. Changed available slots from amber to dashed teal and added explicit Assign/Add affordances without changing their navigation handlers. Replaced the secondary unassigned-student card with a collapsed disclosure below the timetable. Production build and `git diff --check` succeeded; viewport/browser review remains for Caleb.
- 2026-12-10 — Removed the no-unassigned-students summary row from Course Schedule. The unassigned-student disclosure now appears only when there are students to show. Production build succeeded.
- 2026-12-10 — Updated weekly slot cells so open availability is neutral gray and assigned students are green. Added reusable photo-ready URL support to `ProfileAvatar` (with initials fallback), an optional avatar URL field for future slot data, and shared `formatFirstNameLastInitial` formatting used by timetable cells. Build and whitespace checks succeeded; visual review remains for Caleb.
- 2026-12-10 — Compacted the Course Share panel for desktop with a smaller QR code beside the join code and invite-link actions in a centered max-width card. Removed the duplicate join-code control from the main Course header; code copying remains available in Share. Production build and whitespace check succeeded; desktop/mobile visual review remains for Caleb.
- 2026-12-10 — Tightened spacing on the instructor Edit course form and corrected enrollment capacity validation to compare the student limit with the total student time slots across selected weekdays (weekday slot count × that day's Session capacity). Updated the field hint and guidance to use the same total; New course retains its existing spacing.
- 2026-12-10 — Removed the currency selector and Room or area field from the shared Course create/edit form. Course prices, installment values and payment estimates now show USD, and both create and edit save USD. Existing room/area schedule values remain preserved when editing a Course.

## 2026-12-10 — Preserve walkthrough transcripts as reference context

- Preserved the user-supplied 09:31 and 09:50 walkthrough transcripts verbatim under `docs/reference/prototype-app/` and added stable evidence IDs plus a timestamped, task-by-task index to `docs/reference/prototype-app-map.md`.
- Marked automatic-transcription uncertainty, separated requests from implementation commitments, linked overlapping billing/forms work to canonical docs, and retained the instruction to scope one task at a time.

## 2026-12-10 — Add Course payment installment guidance

- Added a Course-level payment schedule with percentage or fixed splits, 1–6 stages, due-now or first-Course-day timing, cent rounding, and estimated amount previews based on the per-Session price and scheduled teaching-day count. Kept existing payment notes and per-Session price entry intact; price entry now preserves decimal typing and Enter no longer submits the form.
- Saved the guidance through owner-checked create/edit RPCs and exposed it to instructors and parents through Course detail and course-code enrollment. Clarified that totals are estimates and payment remains manual; no invoices, card data, charges, or provider events are created.
- Added migration 32, applied it to the connected Supabase project (`20261210210744`), and verified the column plus anonymous/authenticated RPC permissions. `npm run build` and `npm run lint` completed; lint has existing warnings. The isolated preview reached sign-in, so no authenticated account data was inspected; browser visual verification and client release remain open.

## 2026-12-10 — Refine Course payment schedule presentation

- Applied the Apple Design Skill's layout, accessibility, data-entry, and writing review to the existing web form. Grouped payment count and split controls, made the total estimate a compact summary row, and aligned each installment amount above its share and due fields. Replaced the one-line notes field with a short optional text area and removed the misleading 50% example.
- Reworked instructor and family summaries to show estimated Course total, due-now and later amounts, and concise installment rows with timing. A standalone legacy `50%` note is treated as the old preset on reads and clears when an edited Course is saved; other custom notes remain unchanged.
- `npm run build` succeeded and `npm run lint` completed with existing warnings and no errors. The isolated local page loaded but redirected to sign-in, so authenticated course form and family summary visuals remain unverified; no account data was accessed.

## 2026-12-10 — Widen the desktop Course editor

- Expanded Edit course from the default flow width to the shared wide form width and gave its instructor shell the wide content column. The wider 4xl form now fits within the 6xl desktop shell; phone layout stays single-column.
- `npm run build` succeeded; `npm run lint` completed with existing warnings and no errors. Opened the linked local edit route and visually confirmed the wider desktop form. No Course fields were edited or saved.

## 2026-12-10 — Add local design system color reference

- Copied the supplied design system specification to `docs/design_system.md` and added an `AGENTS.md` UI rule requiring agents to consult its color roles and palette before every UI edit, prefer semantic tokens, and avoid ad-hoc hex values when a token exists.

## 2026-12-10 — Add slow aqua waves to Course overview

- Added three slow-drifting aqua layers to the instructor Course overview, matching the existing greeting-banner motion. Removed the previous blurred accent layer from this overview. The animation is scoped to Course overview and stops under reduced-motion preferences.
- Production build and browser visual verification completed; no course data or routes changed.

## 2026-12-10 — Space roster count and search

- Added an 8px desktop-only left margin to the enrolled-count toolbar search field, increasing separation from the pill while preserving the compact mobile stack and search-to-Add spacing.
- `npm run build` and browser visual verification completed.
- 2026-12-10 — Removed the Waitlist action from the Course details banner as requested; Attendance and Edit course remain visible. No route or waitlist behavior changed.
- 2026-12-10 — Changed weekly timetable cell counts from remaining/total to used/total capacity (e.g. an empty one-place slot shows `0/1`). Accessible labels still announce both assigned and remaining places. Build verification follows.

## 2026-12-15 — Client meeting context

- Added [timestamped client context](../TODO.md#client-meeting-context--december-15-recording) for recurring enrollment, Parent Today, discovery, waitlist matching, mobile checkout and instructor workflows. Existing task scope and status were preserved.
- Filed four [client follow-ups](../TODO.md#december-15-client-follow-ups) under existing module IDs for recurring enrollment, Parent Today and discovery, waitlist matching, and mobile checkout.

- Consolidated active work into five milestones in [TODO.md](../TODO.md). Archived the [previous checklist](reference/previous-backlog.md) and designated the module register as reference. Preserved the client meeting notes in place.

## 2026-12-15 — Normalize solid action contrast

- Audited `src/` for blue, navy and cerulean action surfaces. Mapped Cladd primary fills to SplashPass `#0B2545` with `#FFFFFF` on-primary ink, enforced white text and disabled opacity on shared primary actions, and kept the existing white on-primary/on-secondary design tokens aligned.
- Updated primary badge ink, the parent enrollment confirmation action, the instructor Course type solid-fill action, and the legacy auth submit fallback. Existing light-tint/outlined secondary controls retain dark text because their backgrounds are not solid blue.
- No build, lint, test, or dev-server verification was run per the requested quota.

- 2026-12-16 — Added migration 41, published course discovery, automatic or reviewed recurring bookings, role notifications and PayPal order/capture, webhook reconciliation, printable receipts and instructor ledger. Code only. No migration, deployment or runtime checks performed.

- 2026-12-16 — Reused the registered paypal-sandbox-webhook endpoint for reconciliation, with sandbox-only credentials preferred and declined captures handled alongside denials. Local code only.

- 2026-12-16 — Step 1 only. Updated pending migration 41 for availability, booking approval and uniqueness, receipt and payer fields, and notification references. No automated checks or hosted changes. Awaiting manual confirmation.

- 2026-12-16 — Applied migration 42 and deployed sandbox PayPal checkout functions and listener. Removed SMS opt-in and deferred booking emails and notification center. Auth emails unchanged. Manual demo checks pending.

- 2026-12-16 — Updated discovery map, profiles and day-grouped slots. Added /bookings/review, authenticated booking requests, Calendar decisions, realtime booking updates and focused PayPal sandbox checkout and receipts. Applied migrations 43–44 including the refund recipient correction. Published a single $25 demo course with a fictional venue. Browser and PayPal buyer/webhook verification pending.

- 2026-12-16 — Applied migration 45 and deployed sandbox Platform seller onboarding, payee-bound checkout and separate Platform webhook. Instructor Payments opens PayPal sign-in. Platform app settings, seller login, buyer checkout and webhook confirmation need manual verification.

- 2026-12-16 — Added a searchable PayPal connection row in instructor Settings linking directly to sandbox seller setup. Browser review pending.

- 2026-12-16 — Updated instructor Payment center from the supplied reference. PayPal connection state, net and gross totals, Session plan balances, responsive transaction ledger, course pricing and student actions use existing data. Manual browser review pending.

## 2026-12-16 — Refine instructor booking and receipt views

- Restyled incoming booking requests as highlighted student cards with parent contact details, clear Accept/Decline actions, and a collapsed reviewed-bookings section. The pending count and refresh action now sit beside the instructor greeting.
- Reworked receipt settings into URL-backed Identity, Business, Branding and Visible Fields tabs with a wide live invoice/receipt preview and sample PDF actions. Added a clear instructor-logo upload/preview and retained a separate receipt-logo override and signature controls.
- Added PNG signature-image upload alongside drawn signatures. The file uses the existing private receipt asset bucket and its path is saved with receipt settings; the uploaded image is reused in the preview and generated PDFs. The UI is present; upload/save persistence was not exercised.
- Opened the instructor Calendar and receipt editor in the local browser. The receipt editor and logo controls rendered; no logo was uploaded or settings saved. `npm run build` succeeded. Vite reported existing CSS `@import` ordering warnings.

- 2026-12-16 — Mapped notification producers and added local migration 47, shared routes and event registry, trusted dispatcher, device RPCs and notification-worker adapters. See [Notifications](NOTIFICATIONS.md). No automated checks, server runs or deployment.
- 2026-12-16 — Added the shared unread bell, URL-filtered notification center, read controls, settings and migration 49 for in-app sources. Email/SMS testing deferred. Manual review pending. No checks, servers or deployment.

## 2026-12-16 — Reshape Course editing workspace

- Split the shared Course form into optional sections so Edit Course can show URL-backed Details & Location, Schedule & Capacity, Enrollment, and Payment tabs while Create Course retains its full form.
- Replaced the narrow edit form with a two-column workspace, live summary derived from current values, persistent Save action, and Sessions shortcut. Build succeeds; visual browser review was left for the user at their request.

## 2026-12-16 — Refresh the loading screen

- Replaced the full-screen web loading placeholder with the supplied centered brand splash: active instructor identity, soft animated blue/amber/teal ambient blobs, floating logo tile, rotating status copy, indeterminate progress and workspace/course/payment steps.
- Added reduced-motion handling and updated the static first-paint placeholder in `index.html` to match the React loading state. Inline route loading remains compact.
- `npm run build` succeeds. Browser review was skipped at the user's request.
- 2026-12-16 — Applied Supabase migrations 47 (20261216224654) and 49 (20261216224714) and confirmed both in remote history. No worker or client deployment. Manual review pending.
- 2026-12-16 — Refined the local parent and instructor bell dropdown with Cladd Surface, Chip and Button controls, shorter timestamps and a scrollable list. Visual review pending.

- 2026-12-16 — Simplified instructor Account, separated photo errors and restored saved phone on Cancel.
- 2026-12-16 — Adapted the supplied notification dropdown design with a frosted white background, no border, category icons and three filters. Moved pending count and refresh into the instructor bell. Calendar retains booking decisions and reviewed history. Manual visual review pending.
- 2026-12-16 — Shared the Cladd notification panel across the bell and full parent and instructor inboxes. Added Action needed to full history while retaining URL filters, settings and pagination. Manual UI review pending.
- 2026-12-16 — Matched notification settings to the shared inbox design for both roles. Kept the existing preference API and moved Save below all controls. Manual review pending.
- 2026-12-16 — Applied Instructor Calendar styling and mobile layout improvements to shared UI and role screens. Added loading placeholders and empty-state actions. See docs/UI_REVIEW_2026-12-16.md. Static review only.

## 2026-12-16 — Parent and instructor layout alignment

Shared Account details and Today backdrop. Aligned family student search, cards, course actions, forms, payment spacing and settings gutters. Parent navigation and family workflows remain role-specific. Static edits only at user request.

- 2026-12-17 — Recorded [security review](SECURITY_CHECKLIST_2026-12-17.md) with local build, Git and simulated PayPal evidence.

- 2026-12-17 — [Cost, legal and UI audit](AUDIT_2026-12-17.md). Added local discovery throttling, policy and permission controls, keyboard signing and disclosure/save feedback. Build and Android sync completed.

- 2026-12-17 — Deployed the upload validator and PayPal request guards, applied 51–53, and recorded [verification and remaining release blockers](SECURITY_CHECKLIST_2026-12-17.md). Storage cutover 54 remains staged.

- 2026-12-17 — Applied migration 50 for private progress photos. Verified live bucket flag, rollback-only role checks on synthetic metadata and browser fixture for legacy and multi-photo preview. Build, lint and Android sync completed. Client release pending.

- 2026-12-17 — Added mandatory production asset scan, same-origin frame protection, safe OAuth error text and scoped attendance fallback. Verified canaries, storage isolation and synthetic roster feedback. No deployment or credential rotation.

- 2026-12-17 — Updated parent course invite handling and weekly enrollment previews. Offline invite checks, production build and 125-file credential scan completed. Lint finished with warnings. Phone and real email confirmation checks remain open.

- 2026-12-17 — Applied only migration 55 for season previews and verified function grants. Added both parent review paths, confirmed 24-session and exception cases with synthetic data and rendered markup, and completed build, 126-file scan and lint. Web deployment and signed-in phone review pending.

- 2026-12-17 — Verified [seven two-family booking races](BOOKING_RACE_2026-12-17.md) in disposable PostgreSQL with 12 observed lock waits. Recorded stale instructor approval error in TODO.md. No hosted changes.

- 2026-12-17 — Applied migration 56, verified deployed source and permissions, and reran all seven [booking races](BOOKING_RACE_2026-12-17.md). Added local instructor feedback for status responses. Build and lint completed. Two-screen signed-in review remains open.

- 2026-12-17 — Applied migration 57 for [instructor waitlists](INSTRUCTOR_WAITLIST.md). Verified grants, disposable PostgreSQL races, synthetic mobile and desktop flows, production build, 129-file scan and lint with warnings. Client release and real sign-in review pending.

- 2026-12-17 — Applied migration 58 and verified permissions. Parent Today now retains multiple enrolled sessions and places matching unread openings last. PostgreSQL and synthetic Chrome checks, build and 129-file scan completed. Lint finished with warnings. [Details](INSTRUCTOR_WAITLIST.md#parent-today).

- 2026-12-17 — Instructor calendar and roster. Fixed full-date schedule editing and cancellation restoration, connected weekly assignment to dated rosters, filtered attendance by calendar membership and added clear attendance. Weekly membership is recalculated for earlier dates too. Saved marks remain keyed by course, student and date. Corrected build errors in the schedule import, unused parent bindings and billing state initialization. Production build, lint with warnings, calendar.mjs and isolated roster-browser.mjs completed. Synthetic phone and desktop Chrome checks covered a saved date shift across reload, new weekly assignment, present/absent/clear, shifted group membership and cancelled access. No live writes or deployment.

- 2026-12-17 — Cleared Oxlint warnings across React loading, form state, exports, dates and utility code. Verified strict lint, build, Android sync, isolated invite, calendar, enrollment season and checkout checks, plus synthetic browser draft and account switching. Existing Vite CSS import warnings remain separate.

- 2026-12-28 — Added shared test-payment notices, relabelled booking payments and receipts, hid instructor payment links from families and removed the Square mock-up from demo navigation. Build and lint completed. Payment screens checked in a browser with synthetic data. No deployment or sandbox transaction.

- 2026-12-28 — Kept signup open at the user’s request, added a demo notice to it and hid Google and Facebook sign-in, which are off in Supabase Auth. Checked in a browser. No deployment.

- 2026-12-28 — Scanned 127 live browser files with no privileged credentials found. Recorded the user’s report that leaked keys were replaced. Disabled status and Edge Function behavior not yet confirmed.

- 2026-12-29 — Replaced bordered and nested cards across parent, instructor, payment and public screens with flat sections and divided rows, and cut repeated helper text. Build and lint completed. 77 routes checked in a browser at 390px and 1280px with synthetic data. No commit or deployment.
