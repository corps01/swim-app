# Manual Feature Checklist

Use this as a route-based local verification pass. Apply the migrations and configuration listed in `docs/sql/README.md` first. A local pass does not establish production migration, provider payment, push delivery, or native-device behavior.

## Before you start

- [ ] Apply the upgrade sequence in `docs/sql/README.md`, including migration 22 and payment-method migration 13b.
- [ ] Have **two real accounts**: one parent, one instructor.
- [ ] Test on web (`npm run dev`) and, for notifications, on the Android app.
- [ ] Useful fixtures: one course with a slot length (e.g. 10 min) and one without; a parent with two swimmers; one course whose pool time zone differs from your device's.

---

## 1. Sign-in, sign-up, and routing

- [ ] Sign up as a **parent** and as an **instructor** (role tabs on the form). Name, email, password; email spaces are stripped.
- [ ] If email confirmation is on: sign-up switches to sign-in with a "check your email" notice.
- [ ] Sign in → parent lands on `/` (Today), instructor on `/instructor` (Today agenda).
- [ ] Instructor opening any parent URL is redirected into `/instructor`; parent opening `/instructor/...` is sent to `/`.
- [ ] Unknown URLs redirect to the role's home. Legacy URLs redirect: `/instructor/roster` → swimmers, `/instructor/courses/:id/slots` → course detail’s Schedule tab, `/swimmers/:id/activity` → swimmer page.
- [ ] Browser back/forward works across screens; back buttons return to where you came from.
- [ ] Sign out from Account.
- [ ] Password recovery: request a link, follow it, save a new password, and sign in with it. Confirm the configured Supabase redirect uses `/account/password`; `/recover-password` requests the email.
- [ ] ⚠ Selecting a role tab only matters for sign-up; sign-in always uses the profile's saved role.

---

## 2. Instructor

### Today (agenda) — `/instructor`

- [ ] Greeting card: "Good morning/afternoon/evening, Coach …", facility label, counts of sessions, swimmers, and alerts for the day.
- [ ] 7-day date strip starting today; tapping a day updates the URL `?date=` and reloads.
- [ ] Sessions grouped by Morning / Afternoon (after 12:00) / Evening (after 17:00), then by pool.
- [ ] "Next up" / "In session" badges on the right card (based on each pool's time zone).
- [ ] Session card: time, location, enrolled count, swimmer chips (red for medical note or pending form, with slot time), "forms signed" progress bar.
- [ ] Tap the card → deck. **Course details** → course page. **Schedule · N open** (slot courses only) → edit page.
- [ ] Daily prompt banner ("After your last session, capture a photo") → Log progress; dismiss hides it for that day (resets in a new tab).
- [ ] Empty day shows links to all courses and **Create course**.
- [ ] ⚠ "Today" on the strip uses the device's date; the deck and course pages default to the pool's date. Check near midnight with a pool in another time zone.

### Courses — `/instructor/courses`

- [ ] Each course card: name, Active badge, coach, schedule, pool, season, swimmer count, stable accent color.
- [ ] Courses without weekly times show "Not on Today until weekly times are added".
- [ ] **Create course** button.
- [ ] Tapping a course card opens **Manage course**.

### Roster — course detail’s Roster tab

The legacy `/instructor/courses/:id/manage` route redirects here.

- [ ] Tapping a course card on **Courses** opens this page; **← Back to Courses** returns; **Course details** opens the course page.
- [ ] Colorful course banner with schedule, pool, coach, and **Enrolled X / max** (or just X when no capacity is set).
- [ ] **Enrolled swimmers**: rows with age, slot, parent; **Pending** badge; tap → swimmer; **Remove** → **Keep / Remove** inline; removing also clears their session slots in this course.
- [ ] **Add a swimmer**: search by swimmer or parent, pick one (highlighted), **Assign child** → roster updates and a toast confirms. Only swimmers already in your other courses are listed.
- [ ] **Invite parents**: QR code, join code with **Copy code**, invite link with **Copy link**; each copy shows a toast.
- [ ] Before `docs/sql/15` is run, **Assign child** shows a message pointing to the script.

### Create course — `/instructor/courses/new`

- [ ] Fields: course name, pool, lane, IANA pool timezone, capacity, weekday toggles, start/end time, slot length (none, 5/10/15/20/30), price/currency/payment terms, season start/end.
- [ ] Live slot preview; warns when the block doesn't divide evenly into slots.
- [ ] Submit disabled until at least one weekday and times are set; end must be after start.
- [ ] Save creates schedule and pricing in one RPC; force a server error and confirm the form reports it rather than showing success.
- [ ] After creating, the course Share tab opens; its Back action skips the create form.
- [ ] Create/edit while the device is in another timezone and confirm the chosen pool IANA timezone remains unchanged.

### Share tab — course detail

The old standalone component was removed. The legacy URL redirects to this course detail tab.

- [ ] Shows the course join code, invite link, **Copy link**, **Copy code**, and QR code.
- [ ] "Recent swimmer joins" list links to each swimmer.
- [ ] Set a real `PUBLIC_APP_URL` before publishing; local builds may use localhost fallback.
- [ ] Parents open an instructor-provided external checkout link from course details. SplashPass does not verify payment ownership or completion.

### Course detail — `/instructor/courses/:id`

- [ ] Top bar: **← Courses / Swimmers / Today** (based on where you came from) and **Open deck**.
- [ ] Colorful course banner: name, schedule, course code badge, pool, coach.
- [ ] Tools row: **Sessions** (highlighted), **Roster & invite**, **Schedule**, **Forms**, **Copy code** (toast), **Share**.
- [ ] **Enrolled swimmers** card: count, rows with age · slot, **Pending** badge, amber health-notes icon; tap → swimmer. Empty state offers **Share invite**.
- [ ] **Daily BUDS** card: date picker in the header (updates `?date=`), "X of Y submitted" with progress bar, one row per swimmer with **Submitted** / **Missing**; **Show responses** expands answers inline with **Open signed form**.
- [ ] No daily BUDS form assigned → empty state with **Open Questionnaires**.
- [ ] Two cards side by side on wide screens, stacked on phones.

### Edit course — `/instructor/courses/:id/edit`

- [ ] Same fields as create, prefilled; **Save schedule** shows "Schedule and pricing saved." and stays on the page.
- [ ] **Sessions** card opens the session times list.
- [ ] Changing the schedule clears slots that no longer fit.
- [ ] Capacity cannot be lowered below active/pending enrollment count.
- [ ] Schedule tab supports one-date cancellation and start/end time overrides; confirm date-change persistence and removal.

### Schedule — course detail’s Schedule tab

The legacy `/instructor/courses/:id/slots` route redirects here.

- [ ] Reached from the **Sessions** button on course details, the deck, Manage course, the edit page, and the agenda card ("Schedule · N open").
- [ ] Course banner with "Filled X / Y" (day cells).
- [ ] One row per session time with a chip per weekday (swimmer's first name, or dashed amber **Open**) and **Full** / **N open**; tap → that session time.
- [ ] **Not in a session time** lists enrolled swimmers without any session time.
- [ ] No session length or weekdays set → empty state with **Open schedule**.

### Session time — `/instructor/courses/:id/slots/1600`

- [ ] Banner: time range, course · weekdays, "Days filled X / Y"; **Earlier / Later** arrows move between slots.
- [ ] **Swimmers by day**: each weekday shows its swimmer (tap → swimmer, **Change**, **Remove**) or **Open** + **Assign**.
- [ ] Assign picker (inline): search; each swimmer shows "Free on Mon" or "Now at 4:20 PM on Mon — moves here"; **Place on Mon** or **Place on all open days (N)**.
- [ ] Placing a swimmer moves them from any other time that day; the list and chips update.
- [ ] **Invite for this session time**: open days summary (or "Every day is filled" note), QR code, **Copy link**, course join code with **Copy code** and a note that the code alone doesn't reserve the time.
- [ ] Mobile: everything fits one column.

### Deck (live session) — `/instructor/deck/:courseId`

- [ ] Opens for `?date=` or today in the pool's time zone.
- [ ] **Sessions** button in the top row.
- [ ] Summary card: course name, date, time, pool, "X of Y present · Z absent" with progress bar.
- [ ] Filter control: All, Cleared, Alerts, Missing forms, with counts.
- [ ] Swimmer card: colored left edge + status badge (green Cleared, red Stay home, amber Form pending / Meal hold / Low sleep) and a one-line reason; slot time and parent in the meta line ("No phone on file" when missing).
- [ ] **Health notes** (amber, expands inline), **Log progress**, **Call parent** (only when a phone exists).
- [ ] Attendance: big solid green **Present** and red **Absent** buttons, readable in sunlight; the chosen one shows a check, outline, and "Marked present/absent" while the other fades; marks survive a reload.
- [ ] A swimmer without the selected session date’s check-in or another required signature stays **Form pending**. A failed status load shows **Check unavailable** with a retry. With no assigned daily check-in, the badge reads **No check-in due**.
- [ ] Empty roster offers **Share invite**; a filter with no matches offers **Show everyone**.
- [ ] Footer says attendance is saved (or warns it's only on this device).
- [ ] ⚠ Swimmers with slots on other weekdays are hidden on this date — expected, but confirm it doesn't hide someone by mistake.

### Log progress — `/instructor/progress/log`

- [ ] Choose swimmer (switching resets the form), attach up to five photos (previews), write a note (500 characters), quick tags append to the note without duplicates.
- [ ] Submit needs a note or a photo; success toast, then returns to where you came from.
- [ ] All photos appear in the parent's activity feed; legacy single-photo logs still render; large photos are shrunk to 1080 px.
- [ ] If saving fails after photo upload, cleanup removes the orphan when Storage is reachable; inspect the error when cleanup also fails.
- [ ] After posting from a course deck, the next swimmer in roster order is selected; the final swimmer returns to the deck.

### Swimmers — `/instructor/swimmers`

- [ ] Search by name; filter All / Missing / Issues / Completed with counts; `?courseId=` filters by course (unknown course shows a notice).
- [ ] Card: forms status, parent, course link, **Log progress**, **BUDS history**, view signed submission.
- [ ] Missing-form rows link to the assigned form status; no unsupported manual reminder action is shown.
- [ ] ⚠ A swimmer in two of your courses shows only one course here.

### Swimmer detail — `/instructor/swimmers/:childId/(activity|buds|waivers)`

- [ ] Top bar: **← Swimmers** (returns to where you came from) and **+ Log progress**.
- [ ] Hero card: initials avatar, name, age and date of birth, parent contact with **Call** / **Text**, or "No phone on file".
- [ ] Two cards side by side on wide screens (stacked on phones): **Active courses** (tap a row → course) and **Health notes** (amber accent when notes exist).
- [ ] Segmented tabs **Activity / BUDS & Health / Waivers**; each has its own URL, the header stays put, and switching doesn't reload data.
- [ ] Old links (`/instructor/swimmers/:childId`, `?tab=health`, `?tab=waivers`) redirect to the matching tab.
- [ ] **Activity**: timeline grouped by day (Today / Yesterday / date), each card with coach, time, note, photo, cheers; All / Photos / Notes filter; remove your own log with **Keep / Remove log** confirm.
- [ ] **BUDS & Health**: today's banner (green Cleared, red Stay home, amber Form pending / Meal hold / Low sleep, grey "No check-in due" when there's no session with a daily form).
- [ ] **Export BUDS report**: Day / Week / Month, date, **Download PDF**, "Covers" line. Check the three layouts against `docs/examples/buds-reports/`.
- [ ] **Recent intake logs**: one row per day with date and signed time, sleep, last meal, **Cleared** / **Flagged** (illness or under 6 hours sleep); tap a row → signed check-in.
- [ ] **Waivers**: "X of Y signed" with progress bar; pending first; **View signed form** opens the signed form page.
- [ ] ⚠ **Log progress** at the top always uses the swimmer's first course.
- [ ] ⚠ PDF download inside the Android app likely doesn't save a file (works on web).

### Questionnaires — `/instructor/forms`

- [ ] List of templates with active flag, question count, course count; **New**.
- [ ] Builder: title, description, active toggle.
- [ ] Question bank with category chips and **Add all**; reorder up/down; required toggle per question.
- [ ] Create a custom question (text, long text, yes/no, dropdown with options).
- [ ] Link courses; mark **Must be signed** per course (it does not block enrollment).
- [ ] A form containing ISR Daily BUDS questions becomes the daily check-in for its courses.
- [ ] ⚠ Custom questions are saved to the bank immediately, even if you leave without saving the template.
- [ ] ⚠ A template can't be deleted once signed — only deactivated.

### Signed submission — `/instructor/forms/submissions/:id`

- [ ] Shows swimmer, parent, course, every answer, the legal text at signing, and the signature image.
- [ ] Force a load failure, then retry. Verify a second instructor cannot read the record and that a parent cannot sign for an unenrolled sibling.
- [ ] **Download PDF** in the top bar remains reachable with Coach navigation visible on phones and desktops.
- [ ] **Download PDF** exports only this submission:
  - [ ] Daily BUDS check-in → `BUDS_Daily_[Child]_[Date].pdf` (daily layout + agreement + signature).
  - [ ] Seasonal waiver / questionnaire → `Form_[Title]_[Child]_[SignedDate].pdf` (details, every answer, agreement, signature).
  - [ ] Custom (non-BUDS) questions on a daily check-in template appear under **Other questions**, numbered after question 18.

### Account — `/instructor/account`

- [ ] Phone editor (opens automatically when no phone, or with `?edit=phone`); save updates it.
- [ ] Links: Questionnaires, Settings, Sign out.

---

## 3. Parent

### Joining with an invite link

- [ ] Signed out, open `/enroll?invite=CODE` → sign-in screen → after sign-in or sign-up, lands on enrollment with the code filled in.
- [ ] An invalid or old code shows a hint and clears itself (no redirect loop).
- [ ] Enter a code by hand on **Courses** ("Have a course code?") or on the enrollment page; lookup happens once 6 characters are entered.

### Joining with a session time link — `/enroll?invite=CODE&slot=1600`

- [ ] Signed out → sign in / sign up → lands on enrollment with the code **and** the slot kept.
- [ ] Teal note: "Session time: 4:00 PM on Mon & Wed" (the open days).
- [ ] After enrolling, success shows **Session time** with the days taken; the instructor's session time page shows the swimmer.
- [ ] Slot already full → amber note, enroll button disabled, **Join without a session time** continues as a course-only invite.
- [ ] Before `docs/sql/16` is run, slot links act like plain course invites.

### Enroll — `/enroll`

- [ ] Course banner shows the course name, coach, schedule, pool.
- [ ] First swimmer: name, date of birth, notes. Returning parent: pick an existing swimmer or add a new one (`?childId=` preselects).
- [ ] Success screen; **Back to home** returns to where you started.
- [ ] Enrolling the same swimmer twice in the same course shows "already enrolled".
- [ ] Enrolling a swimmer in a **second course with the same instructor** succeeds (fixed by `13` on 2026-11-01).
- [ ] Enrollment success offers **Review forms & waivers** for the enrolled swimmer and explains that daily BUDS appears on Today on session days.

### Today — `/`

- [ ] Today's sessions per swimmer, with swimmers missing the daily check-in first.
- [ ] Missing check-in: amber **Action required — Tap to sign today's form** card → daily BUDS.
- [ ] After a check-in: status capsule (Cleared / Meal hold with countdown / Caution / Stay home), course time.
- [ ] "Upcoming & other children" section; swimmer filter chips; **+** to enroll.
- [ ] Metrics: Courses, Swimmers, Forms (missing check-ins today).
- [ ] Toast "Daily check-in saved." after signing.
- [ ] A "stay home" response is visible to the instructor on the deck. No separate chat notification or makeup request is sent.

### Swimmers — `/swimmers`

- [ ] Full swimmer card opens that swimmer’s details; show age, date of birth and Enrolled / Pending / Not enrolled badge without course previews.
- [ ] **Enroll child** / **Join a course** remains available from the page-level action.

### Swimmer detail — `/swimmers/:childId`

- [ ] Health notes is part of the main swimmer profile card, with an amber block when notes exist. Editing is available through Edit profile; there is no separate Health notes Edit action.
- [ ] **Activity & photos**: same timeline as the instructor view (day groups, wavy photo frame, course name in the header); all updates shown without an activity filter; **Cheer** toggles to **Cheered** (tap again to undo).
- [ ] **Courses & schedule**: enrolled-course cards show coach, labeled Session time/Pool, season and View course; no forms or daily check-ins in these cards. **Add another course** and **Join course** remain available.
- [ ] **Forms & waivers** (`?tab=waivers`): pending non-daily course forms grouped by course with Sign actions; a Document history link opens the standalone `/swimmers/:childId/documents` screen, with month-grouped signed forms and daily BUDS, dates, per-record PDF downloads and Load older records. Daily BUDS signing directs to Today.
- [ ] **Edit profile** → edit swimmer.
- [ ] Activity/courses/waivers use `?tab=`; direct load, reload, and browser back/forward preserve the selected tab.

### Edit swimmer — `/swimmers/:childId/edit`

- [ ] First/last name, date of birth, notes (300 characters); read-only enrollment summary.
- [ ] Leaving with unsaved changes asks "Discard unsaved changes?".
- [ ] Profile edit uses the swimmer's initials avatar until photo upload is implemented; the UI does not advertise a nonfunctional photo control.
- [ ] ⚠ The "Profile saved." toast is never visible because the page closes immediately.

### Courses — `/courses`

- [ ] One card per course with your swimmers and their slot times; **Open course**.
- [ ] "Have a course code?" banner → enrollment.
- [ ] ⚠ **Open course** uses the first swimmer when you have several in that course.

### Course detail (parent) — `/swimmers/:childId/courses/:courseId`

- [ ] Course info, season progress bar, **Copy code**.
- [ ] Forms combined across your swimmers; **Sign required** opens the form for the first swimmer who hasn't signed.
- [ ] Parents have no Leave course action or spot-forfeiture warning in course details or the swimmer’s Courses & schedule tab.
- [ ] Instructor contact and transfer aren't available here; no button should imply a request was sent.

### Waivers and questionnaires — `/swimmers/:id/questionnaire` or `/waiver/:templateId`

- [ ] Each question type: short text, long text, yes/no, dropdown; required fields show errors.
- [ ] Signature pad (finger or mouse, **Clear**); signing is required.
- [ ] After signing, returns to the swimmer or course page; the form shows as signed.
- [ ] Opening an already-signed waiver shows a message instead of the form.
- [ ] A link missing the course or form shows "link is incomplete".

### Daily BUDS check-in — `/swimmers/:id/buds`

- [ ] Step 1: questions (bowel & urine, diet, sleep, activity, illness, notes, plus fever / vomiting / diarrhea, last meal time, hours of sleep).
- [ ] **Copy previous check-in** copies the last available check-in (not necessarily yesterday), except last meal time; review each answer.
- [ ] Validation: meal time format, sleep 0–24 hours.
- [ ] Step 2 result, then acknowledge pool rules, sign, **Send check-in to coach**:
  - [ ] Fever, vomiting, or diarrhea → stay home ("Confirm and send to coach").
  - [ ] Last meal less than 2 hours before the assigned session start → meal hold with the time they're cleared.
  - [ ] Under 6 hours of sleep → caution.
  - [ ] Otherwise → cleared.
- [ ] The coach sees the result on the deck and agenda right away.
- [ ] **Update today’s check-in** reopens a signed daily form and replaces that day’s check-in after a fresh acknowledgment and signature.
- [ ] No inert coach-message or Pool desk buttons appear on the questionnaire.
- [ ] ⚠ "Today" for the check-in is the pool's date — check with a pool in another time zone.

### Account — `/account`

- [ ] Profile card, Settings, Sign out.
- [ ] Parent Account contact information lets parents save their phone number for instructors.

---

## 4. Settings (both roles) — `/settings`

- [ ] Notifications tab: reminder frequency and push reminders; daily digest and daily agenda summary controls are unavailable.
- [ ] Settings persist after reload.
- [ ] Save an instructor checkout link and toggle **Show to parents** with the keyboard. Reload and verify the thumb and stored state. From an enrolled parent account, verify the link appears only when enabled and opens the controlled external destination.
- [ ] Push reminders cover BUDS forms; local device alarms cover course reminders. Verify each on an Android device.

---

## 5. Notifications (Android app)

- [ ] First launch asks for notification permission.
- [ ] Phone alarms: a reminder before each of your swimmers' sessions for the next 14 days (up to 60), using the "remind me" setting; title "Swim Session Today — [swimmer]".
- [ ] Alarms update when you reopen the app, change settings, or sign out (all cleared).
- [ ] A reminder arriving while the app is open shows an in-app banner for 8 seconds.
- [ ] Server push (OneSignal): assigned active students with a missing daily check-in become eligible for a parent push two hours before their effective Session start (local source); Needs the `send-form-reminders` function deployed and scheduled every 15 minutes.
- [ ] ⚠ Server push always uses a 60-minute window and ignores the "remind me" setting.
- [ ] ⚠ The function config requires a signed token, so a cron job using only the cron secret may be rejected.
- [ ] ⚠ Android 14+ blocks exact alarms by default; check reminders fire on time.

---

## 6. Things that cut across screens

- [ ] **Slots everywhere:** after assigning slots, check the agenda, deck, course roster, parent Swimmers, parent Courses, parent Today, phone alarms, and server push all show the slot time and the right weekdays.
- [ ] **Time zones:** with a course in another time zone, check Today on both sides, the deck date, the check-in date, meal-hold timing, and alarm times.
- [ ] **Two swimmers, one parent:** enroll both in the same course and in different courses; check Today, Courses, course detail form signing, and leaving one course.
- [ ] **Season dates:** a course whose season has ended or not started shouldn't appear on Today or the agenda.
- [ ] **Removed access:** after a parent leaves a course, the instructor can still read that swimmer's old logs (by design today) — decide if that's wanted.
- [ ] **Photos are public URLs:** anyone with a photo link can open it.

## Known gaps summary

| Area | Gap |
| --- | --- |
| Production / device verification | Target migrations and RLS, Supabase redirect configuration, provider checkout destinations, push delivery, local alarms, PDF save/share and camera permissions |
| Remaining product work | Durable offline upload queue; multi-photo progress logs are implemented locally and need target-device/storage verification |
| Release state | Android app unpublished. Keep “Mobile app coming soon” until a real store URL is configured. |

### Course rename compatibility

- [ ] Saved `/classes`, `/instructor/classes/...`, and `/swimmers/:childId/classes/:classId` links redirect to course routes. Legacy `classId`, `from=class|classes`, and `tab=classes` query parameters are normalized, including nested Back links.
- [ ] Course creation/editing, enrollment, forms, public listings, PDFs and reminders use course terminology; existing database rows and codes remain usable.

### Course/session terminology

- [ ] Course-level navigation, enrollment and invite codes say Course/Courses; individual meetings, scheduling, reminders, attendance and exports say Session/Sessions.
- [ ] Old BUDS questions mentioning lessons display as sessions and still produce the same health status, report grouping and fitness-question deduplication.

- [ ] Parent document history downloads the selected saved form/BUDS record with its answers, agreement and recorded signature; loading/errors permit retry. History fetches beyond the default database response limit and keeps existing access policies.

### Flow audit — 2026-11-21

Verified locally with isolated browser fixtures (no real accounts, enrollments or signatures created): parent signup whitespace-name rejection and email-confirmation handoff; course timezone validation, save error and successful retry; enrollment lookup errors retain invites, failed swimmer loading blocks enrollment without a false new-swimmer state, and success links to the correct swimmer’s forms; BUDS required answers, scheduled-session result, same-day update entry, signature requirement and reset after editing, fixture submission, no-session blocking, and direct-review URL recovery. Targeted executable checks covered schedule bounds, optional-answer validation and all four BUDS fitness outcomes. Build succeeds; lint completes with warnings. These checks do not verify live Supabase writes, email delivery, access isolation, concurrent enrollment or Android behavior.

- [ ] Real email confirmation returns invited parents to the course and slot, including confirmation in a different browser.
- [ ] With live migrations through 22, create a course and enroll/sign using separate instructor and parent accounts; verify unauthorized users cannot read or write those records.
- [ ] Exercise concurrent enrollment, duplicate signing and interrupted-network retries against the target database.
- [ ] Verify touch signatures, keyboard/date/time inputs, back navigation and completion on Android.

### Targeted live billing/group/security pass — 2026-12-07

This section records only the checks actually exercised in the connected project; earlier unchecked forms/email/native items remain open. Full evidence, limitations and the 14 requested security results are in [SECURITY_CHECKLIST_2026-12-07.md](SECURITY_CHECKLIST_2026-12-07.md).

- [x] Inspect prerequisites through 23; apply 24/25 and explicitly approved receipt-cleanup migration 26.
- [x] Real password Auth sign-in for six isolated verification accounts; instructor/parent/outsider billing permissions and separate provider confirmation.
- [x] Two parent HTTP requests for the final group place: one success, one full rejection, zero remaining.
- [x] Live weekly capacity differences/full 45-minute Sessions; student override flowing to a 50/50 plan with a seven-day offset; recorded invoice preserved after price change.
- [x] Actual private receipt upload, attached parent signed download, outsider/public denial and linked-parent/outsider logo checks.
- [x] Owner-only unattached-receipt selection/deletion after migration 26; linked parent and another instructor denied.
- [x] Browser admin-path fallbacks and literal rendering of database-stored XSS markers on current/deployed public views; clean-build login loaded.
- [x] Remove six synthetic Auth accounts, three students, one Course/public page, billing rows, five files and temporary credentials; original record counts restored.
- [ ] Deploy browser-env exposure fix and retire the privileged credentials found in deployed JS; verify old credentials no longer work.
- [ ] Add trusted upload-content validation; raw API disguised-image probes currently succeed.
- [ ] Verify real Auth OTP expiry/cooldown and public signup/email confirmation. Course-code lookup is distinct and showed no cooldown in a bounded probe.
- [ ] Complete provider webhook verification, PDF logo rendering, signed-URL expiration and Android/iOS device checks.


## Instructor calendar — December 9 local implementation

- [x] Day/Week/Month use date/view/Course/location query state; date selection, browser back and refresh return work.
- [x] Day prioritizes missing/flagged BUDS and mandatory forms, links to the signed record/Session roster, and distinguishes provider-accepted from delivered notifications.
- [x] Saved recurring slots respect rule capacity, full 5–60 minute Sessions, inactive enrollments, shortened/shifted/cancelled dates and timezone/DST boundaries (isolated verification).
- [x] Recurring assignment opens the selected weekday/base time, saves through the existing RPC and refreshes remaining places; shifted dates open the correct effective-time roster.
- [x] Migration 27 replays with populated data; owner reads only aggregate outcomes, unrelated instructor sees none, parent/anonymous RPC access is denied and parent raw-log access is unchanged (PGlite).
- [x] Actual Edge planning code verified with synthetic responses: two-hour boundary, shifted/short/cancelled Sessions, assigned targeting, signed-check suppression, registered-device retry and prior accepted-attempt suppression.
- [x] Calendar fetch failure/retry and available-only filtering match between desktop grid and phone list.
- [x] Narrow phone layout keeps all summary values visible; readiness/reminder failures show unknown values, retry recovers and date changes do not reuse stale readiness.
- [ ] Apply migration 27, release client/function, verify real cron/OneSignal outcomes and actual parent-device delivery. Local fixtures do not establish these.

- [x] December 9 calendar refinement: restored greeting/wave banner and morning/afternoon/evening brackets. Day pills show open-place totals; actual Session rows/cells combine names, BUDS/form status, recorded reminder outcomes and assignment. Detached readiness/reminder/availability sections removed. Browser checked daily and weekly cell assignment, count refresh, BUDS review return, month/date/filter context and inline unknown/error states at desktop and narrow phone width.

## UX hierarchy pass — December 9–10 local verification

The role/task inventory, action ranking and per-screen changes live in [UX_AUDIT_2026-12-09.md](UX_AUDIT_2026-12-09.md). Checks below use synthetic loopback fixtures, not live accounts.

- [x] Calendar toolbar BUDS review opens the flagged submission and returns; filters disclose inline and active URL filters remain visible after refresh.
- [x] Course card and detail More → Edit reach the existing edit URL; roster Add a student tools expand, and Keep cancels removal without a write.
- [x] Recurring assignment saves through the existing callback; More → Remove assignment explains the weekly effect, Keep cancels, and confirmed removal updates the synthetic assignment. QR sharing expands inline.
- [x] Payment tools and student pricing remain reachable; malformed billing data produces an error with Retry rather than a crash.
- [x] Course/student failures do not show false empty onboarding; genuine empty lists have one Create/Add entry.
- [x] Parent profile More → Edit, enrollment confirmation → Review forms, and More → Enroll another child remain reachable. Waiver Clear is 44px and signer caption uses teal-800; no waiver was signed.
- [x] More supports Escape and focus return; representative button/summary targets meet the 44px floor. Parent Today and profile layouts were inspected at narrow widths without horizontal overflow.
- [ ] Approve and implement a keyboard-accessible signing alternative; drawing remains required today.
- [ ] Decide whether progress posting should retain automatic next-student navigation; review the populated form-builder workflow before hiding its custom-question controls.
- [ ] Complete screen-reader, smallest-phone and native device checks. A final browser reconnect after inactivity timed out, so temporary viewport reset could not be confirmed; prior successful browser evidence remains recorded in the audit.
