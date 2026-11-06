# Manual Feature Checklist

Use this as a route-based local verification pass. Apply the migrations and configuration listed in `docs/sql/README.md` first. A local pass does not establish production migration, provider payment, push delivery, or native-device behavior.

## Before you start

- [ ] Apply the upgrade sequence in `docs/sql/README.md`, including migration 22 and payment-method migration 13b.
- [ ] Have **two real accounts**: one parent, one instructor.
- [ ] Test on web (`npm run dev`) and, for notifications, on the Android app.
- [ ] Useful fixtures: one class with a slot length (e.g. 10 min) and one without; a parent with two swimmers; one class whose pool time zone differs from your device's.

---

## 1. Sign-in, sign-up, and routing

- [ ] Sign up as a **parent** and as an **instructor** (role tabs on the form). Name, email, password; email spaces are stripped.
- [ ] If email confirmation is on: sign-up switches to sign-in with a "check your email" notice.
- [ ] Sign in → parent lands on `/` (Today), instructor on `/instructor` (Today agenda).
- [ ] Instructor opening any parent URL is redirected into `/instructor`; parent opening `/instructor/...` is sent to `/`.
- [ ] Unknown URLs redirect to the role's home. Legacy URLs redirect: `/instructor/roster` → swimmers, `/instructor/classes/:id/slots` → class detail’s Schedule tab, `/swimmers/:id/activity` → swimmer page.
- [ ] Browser back/forward works across screens; back buttons return to where you came from.
- [ ] Sign out from Account.
- [ ] Password recovery: request a link, follow it, save a new password, and sign in with it. Confirm the configured Supabase redirect uses `/account/password`; `/recover-password` requests the email.
- [ ] ⚠ Selecting a role tab only matters for sign-up; sign-in always uses the profile's saved role.

---

## 2. Instructor

### Today (agenda) — `/instructor`

- [ ] Greeting card: "Good morning/afternoon/evening, Coach …", facility label, counts of classes, swimmers, and alerts for the day.
- [ ] 7-day date strip starting today; tapping a day updates the URL `?date=` and reloads.
- [ ] Sessions grouped by Morning / Afternoon (after 12:00) / Evening (after 17:00), then by pool.
- [ ] "Next up" / "In session" badges on the right card (based on each pool's time zone).
- [ ] Session card: time, location, enrolled count, swimmer chips (red for medical note or pending form, with slot time), "forms signed" progress bar.
- [ ] Tap the card → deck. **Class details** → class page. **Schedule · N open** (slot classes only) → edit page.
- [ ] Daily prompt banner ("After your last class, capture a photo") → Log progress; dismiss hides it for that day (resets in a new tab).
- [ ] Empty day shows links to all classes and **Create class**.
- [ ] ⚠ "Today" on the strip uses the device's date; the deck and class pages default to the pool's date. Check near midnight with a pool in another time zone.

### Classes — `/instructor/classes`

- [ ] Each class card: name, Active badge, coach, schedule, pool, season, swimmer count, stable accent color.
- [ ] Classes without weekly times show "Not on Today until weekly times are added".
- [ ] **Create class** button.
- [ ] Tapping a class card opens **Manage class**.

### Roster — class detail’s Roster tab

The legacy `/instructor/classes/:id/manage` route redirects here.

- [ ] Tapping a class card on **Classes** opens this page; **← Back to Classes** returns; **Class details** opens the class page.
- [ ] Colorful class banner with schedule, pool, coach, and **Enrolled X / max** (or just X when no capacity is set).
- [ ] **Enrolled swimmers**: rows with age, slot, parent; **Pending** badge; tap → swimmer; **Remove** → **Keep / Remove** inline; removing also clears their lesson slots in this class.
- [ ] **Add a swimmer**: search by swimmer or parent, pick one (highlighted), **Assign child** → roster updates and a toast confirms. Only swimmers already in your other classes are listed.
- [ ] **Invite parents**: QR code, join code with **Copy code**, invite link with **Copy link**; each copy shows a toast.
- [ ] Before `docs/sql/15` is run, **Assign child** shows a message pointing to the script.

### Create class — `/instructor/classes/new`

- [ ] Fields: class name, pool, lane, IANA pool timezone, capacity, weekday toggles, start/end time, slot length (none, 5/10/15/20/30), price/currency/payment terms, season start/end.
- [ ] Live slot preview; warns when the block doesn't divide evenly into slots.
- [ ] Submit disabled until at least one weekday and times are set; end must be after start.
- [ ] Save creates schedule and pricing in one RPC; force a server error and confirm the form reports it rather than showing success.
- [ ] After creating, the class Share tab opens; its Back action skips the create form.
- [ ] Create/edit while the device is in another timezone and confirm the chosen pool IANA timezone remains unchanged.

### Share tab — class detail

The old standalone component was removed. The legacy URL redirects to this class detail tab.

- [ ] Shows the class join code, invite link, **Copy link**, **Copy code**, and QR code.
- [ ] "Recent swimmer joins" list links to each swimmer.
- [ ] Set a real `PUBLIC_APP_URL` before publishing; local builds may use localhost fallback.
- [ ] Parents open an instructor-provided external checkout link from class details. SplashPass does not verify payment ownership or completion.

### Class detail — `/instructor/classes/:id`

- [ ] Top bar: **← Classes / Swimmers / Today** (based on where you came from) and **Open deck**.
- [ ] Colorful class banner: name, schedule, class code badge, pool, coach.
- [ ] Tools row: **Time slots** (highlighted), **Roster & invite**, **Schedule**, **Forms**, **Copy code** (toast), **Share**.
- [ ] **Enrolled swimmers** card: count, rows with age · slot, **Pending** badge, amber health-notes icon; tap → swimmer. Empty state offers **Share invite**.
- [ ] **Daily BUDS** card: date picker in the header (updates `?date=`), "X of Y submitted" with progress bar, one row per swimmer with **Submitted** / **Missing**; **Show responses** expands answers inline with **Open signed form**.
- [ ] No daily BUDS form assigned → empty state with **Open Questionnaires**.
- [ ] Two cards side by side on wide screens, stacked on phones.

### Edit class — `/instructor/classes/:id/edit`

- [ ] Same fields as create, prefilled; **Save schedule** shows "Schedule and pricing saved." and stays on the page.
- [ ] **Time slots** card opens the time slots list.
- [ ] Changing the schedule clears slots that no longer fit.
- [ ] Capacity cannot be lowered below active/pending enrollment count.
- [ ] Schedule tab supports one-date cancellation and start/end time overrides; confirm date-change persistence and removal.

### Schedule — class detail’s Schedule tab

The legacy `/instructor/classes/:id/slots` route redirects here.

- [ ] Reached from the **Time slots** button on class details, the deck, Manage class, the edit page, and the agenda card ("Schedule · N open").
- [ ] Class banner with "Filled X / Y" (day cells).
- [ ] One row per lesson time with a chip per weekday (swimmer's first name, or dashed amber **Open**) and **Full** / **N open**; tap → that time slot.
- [ ] **Not in a time slot** lists enrolled swimmers without any lesson time.
- [ ] No lesson length or weekdays set → empty state with **Open schedule**.

### Time slot — `/instructor/classes/:id/slots/1600`

- [ ] Banner: time range, class · weekdays, "Days filled X / Y"; **Earlier / Later** arrows move between slots.
- [ ] **Swimmers by day**: each weekday shows its swimmer (tap → swimmer, **Change**, **Remove**) or **Open** + **Assign**.
- [ ] Assign picker (inline): search; each swimmer shows "Free on Mon" or "Now at 4:20 PM on Mon — moves here"; **Place on Mon** or **Place on all open days (N)**.
- [ ] Placing a swimmer moves them from any other time that day; the list and chips update.
- [ ] **Invite for this time slot**: open days summary (or "Every day is filled" note), QR code, **Copy link**, class join code with **Copy code** and a note that the code alone doesn't reserve the time.
- [ ] Mobile: everything fits one column.

### Deck (live session) — `/instructor/deck/:classId`

- [ ] Opens for `?date=` or today in the pool's time zone.
- [ ] **Time slots** button in the top row.
- [ ] Summary card: class name, date, time, pool, "X of Y present · Z absent" with progress bar.
- [ ] Filter control: All, Cleared, Alerts, Missing forms, with counts.
- [ ] Swimmer card: colored left edge + status badge (green Cleared, red Stay home, amber Form pending / Meal hold / Low sleep) and a one-line reason; slot time and parent in the meta line ("No phone on file" when missing).
- [ ] **Health notes** (amber, expands inline), **Log progress**, **Call parent** (only when a phone exists).
- [ ] Attendance: big solid green **Present** and red **Absent** buttons, readable in sunlight; the chosen one shows a check, outline, and "Marked present/absent" while the other fades; marks survive a reload.
- [ ] A swimmer without the selected lesson date’s check-in or another required signature stays **Form pending**. A failed status load shows **Check unavailable** with a retry. With no assigned daily check-in, the badge reads **No check-in due**.
- [ ] Empty roster offers **Share invite**; a filter with no matches offers **Show everyone**.
- [ ] Footer says attendance is saved (or warns it's only on this device).
- [ ] ⚠ Swimmers with slots on other weekdays are hidden on this date — expected, but confirm it doesn't hide someone by mistake.

### Log progress — `/instructor/progress/log`

- [ ] Choose swimmer (switching resets the form), attach up to five photos (previews), write a note (500 characters), quick tags append to the note without duplicates.
- [ ] Submit needs a note or a photo; success toast, then returns to where you came from.
- [ ] All photos appear in the parent's activity feed; legacy single-photo logs still render; large photos are shrunk to 1080 px.
- [ ] If saving fails after photo upload, cleanup removes the orphan when Storage is reachable; inspect the error when cleanup also fails.
- [ ] After posting from a class deck, the next swimmer in roster order is selected; the final swimmer returns to the deck.

### Swimmers — `/instructor/swimmers`

- [ ] Search by name; filter All / Missing / Issues / Completed with counts; `?classId=` filters by class (unknown class shows a notice).
- [ ] Card: forms status, parent, class link, **Log progress**, **BUDS history**, view signed submission.
- [ ] Missing-form rows link to the assigned form status; no unsupported manual reminder action is shown.
- [ ] ⚠ A swimmer in two of your classes shows only one class here.

### Swimmer detail — `/instructor/swimmers/:childId/(activity|buds|waivers)`

- [ ] Top bar: **← Swimmers** (returns to where you came from) and **+ Log progress**.
- [ ] Hero card: initials avatar, name, age and date of birth, parent contact with **Call** / **Text**, or "No phone on file".
- [ ] Two cards side by side on wide screens (stacked on phones): **Active classes** (tap a row → class) and **Health notes** (amber accent when notes exist).
- [ ] Segmented tabs **Activity / BUDS & Health / Waivers**; each has its own URL, the header stays put, and switching doesn't reload data.
- [ ] Old links (`/instructor/swimmers/:childId`, `?tab=health`, `?tab=waivers`) redirect to the matching tab.
- [ ] **Activity**: timeline grouped by day (Today / Yesterday / date), each card with coach, time, note, photo, cheers; All / Photos / Notes filter; remove your own log with **Keep / Remove log** confirm.
- [ ] **BUDS & Health**: today's banner (green Cleared, red Stay home, amber Form pending / Meal hold / Low sleep, grey "No check-in due" when there's no lesson with a daily form).
- [ ] **Export BUDS report**: Day / Week / Month, date, **Download PDF**, "Covers" line. Check the three layouts against `docs/examples/buds-reports/`.
- [ ] **Recent intake logs**: one row per day with date and signed time, sleep, last meal, **Cleared** / **Flagged** (illness or under 6 hours sleep); tap a row → signed check-in.
- [ ] **Waivers**: "X of Y signed" with progress bar; pending first; **View signed form** opens the signed form page.
- [ ] ⚠ **Log progress** at the top always uses the swimmer's first class.
- [ ] ⚠ PDF download inside the Android app likely doesn't save a file (works on web).

### Questionnaires — `/instructor/forms`

- [ ] List of templates with active flag, question count, class count; **New**.
- [ ] Builder: title, description, active toggle.
- [ ] Question bank with category chips and **Add all**; reorder up/down; required toggle per question.
- [ ] Create a custom question (text, long text, yes/no, dropdown with options).
- [ ] Link classes; mark **Required to enroll** per class.
- [ ] A form containing ISR Daily BUDS questions becomes the daily check-in for its classes.
- [ ] ⚠ Custom questions are saved to the bank immediately, even if you leave without saving the template.
- [ ] ⚠ A template can't be deleted once signed — only deactivated.

### Signed submission — `/instructor/forms/submissions/:id`

- [ ] Shows swimmer, parent, class, every answer, the legal text at signing, and the signature image.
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
- [ ] Enter a code by hand on **Classes** ("Have a class code?") or on the enrollment page; lookup happens once 6 characters are entered.

### Joining with a time slot link — `/enroll?invite=CODE&slot=1600`

- [ ] Signed out → sign in / sign up → lands on enrollment with the code **and** the slot kept.
- [ ] Teal note: "Lesson time: 4:00 PM on Mon & Wed" (the open days).
- [ ] After enrolling, success shows **Lesson time** with the days taken; the instructor's time slot page shows the swimmer.
- [ ] Slot already full → amber note, enroll button disabled, **Join without a lesson time** continues as a class-only invite.
- [ ] Before `docs/sql/16` is run, slot links act like plain class invites.

### Enroll — `/enroll`

- [ ] Class banner shows the class name, coach, schedule, pool.
- [ ] First swimmer: name, date of birth, notes. Returning parent: pick an existing swimmer or add a new one (`?childId=` preselects).
- [ ] Success screen; **Back to home** returns to where you started.
- [ ] Enrolling the same swimmer twice in the same class shows "already enrolled".
- [ ] Enrolling a swimmer in a **second class with the same instructor** succeeds (fixed by `13` on 2026-11-01).
- [ ] ⚠ Success doesn't send you to the class's required waivers; they appear later as **Required** badges.

### Today — `/`

- [ ] Today's lessons per swimmer, with swimmers missing the daily check-in first.
- [ ] Missing check-in: amber **Action required — Tap to sign today's form** card → daily BUDS.
- [ ] After a check-in: status capsule (Cleared / Meal hold with countdown / Caution / Stay home), class time.
- [ ] "Upcoming & other children" section; swimmer filter chips; **+** to enroll.
- [ ] Metrics: Classes, Swimmers, Forms (missing check-ins today).
- [ ] Toast "Daily check-in saved." after signing.
- [ ] A "stay home" response is visible to the instructor on the deck. No separate chat notification or makeup request is sent.

### Swimmers — `/swimmers`

- [ ] Card per swimmer: age, date of birth, Enrolled / Pending / Not enrolled badge, classes with slot times.
- [ ] **Join a class**, **View swimmer details**, **Enroll child**.

### Swimmer detail — `/swimmers/:childId`

- [ ] **Health notes** card below the profile: shows the notes or a prompt to add some; **Edit** opens the edit page, and saved changes show here and on the instructor's swimmer page.
- [ ] **Activity & photos**: same timeline as the instructor view (day groups, wavy photo frame, class name in the header); All / Photos / Notes filter; **Cheer** toggles to **Cheered** (tap again to undo).
- [ ] **Classes & schedule**: each class with its forms; unsigned forms open the questionnaire; **Required** badges; **Leave class** with confirm; **Add another class**; **Join class** when not enrolled anywhere.
- [ ] **Waivers**: signed seasonal forms plus a collapsible daily BUDS log.
- [ ] **Edit profile** → edit swimmer.
- [ ] Activity/classes/waivers use `?tab=`; direct load, reload, and browser back/forward preserve the selected tab.

### Edit swimmer — `/swimmers/:childId/edit`

- [ ] First/last name, date of birth, notes (300 characters); read-only enrollment summary.
- [ ] Leaving with unsaved changes asks "Discard unsaved changes?".
- [ ] Profile edit uses the swimmer's initials avatar until photo upload is implemented; the UI does not advertise a nonfunctional photo control.
- [ ] ⚠ The "Profile saved." toast is never visible because the page closes immediately.

### Classes — `/classes`

- [ ] One card per class with your swimmers and their slot times; **Open class**.
- [ ] "Have a class code?" banner → enrollment.
- [ ] ⚠ **Open class** uses the first swimmer when you have several in that class.

### Class detail (parent) — `/swimmers/:childId/classes/:classId`

- [ ] Class info, season progress bar, **Copy code**.
- [ ] Forms combined across your swimmers; **Sign required** opens the form for the first swimmer who hasn't signed.
- [ ] **Leave class** per swimmer.
- [ ] Instructor contact and transfer aren't available here; no button should imply a request was sent.

### Waivers and questionnaires — `/swimmers/:id/questionnaire` or `/waiver/:templateId`

- [ ] Each question type: short text, long text, yes/no, dropdown; required fields show errors.
- [ ] Signature pad (finger or mouse, **Clear**); signing is required.
- [ ] After signing, returns to the swimmer or class page; the form shows as signed.
- [ ] Opening an already-signed waiver shows a message instead of the form.
- [ ] A link missing the class or form shows "link is incomplete".

### Daily BUDS check-in — `/swimmers/:id/buds`

- [ ] Step 1: questions (bowel & urine, diet, sleep, activity, illness, notes, plus fever / vomiting / diarrhea, last meal time, hours of sleep).
- [ ] **Clone yesterday** copies the previous answers except last meal time.
- [ ] Validation: meal time format, sleep 0–24 hours.
- [ ] Step 2 result, then acknowledge pool rules, sign, **Send check-in to coach**:
  - [ ] Fever, vomiting, or diarrhea → stay home ("Confirm and send to coach").
  - [ ] Last meal less than 2 hours before class start → meal hold with the time they're cleared.
  - [ ] Under 6 hours of sleep → caution.
  - [ ] Otherwise → cleared.
- [ ] The coach sees the result on the deck and agenda right away.
- [ ] Signing again the same day replaces that day's check-in.
- [ ] No inert coach-message or Pool desk buttons appear on the questionnaire.
- [ ] ⚠ "Today" for the check-in is the pool's date — check with a pool in another time zone.

### Account — `/account`

- [ ] Profile card, Settings, Sign out.
- [ ] ⚠ Parents can't add or edit their phone number anywhere, so instructors may never see one.

---

## 4. Settings (both roles) — `/settings`

- [ ] Notifications tab: reminder frequency and push reminders; daily digest and daily agenda summary controls are unavailable.
- [ ] Settings persist after reload.
- [ ] Save an instructor checkout link and toggle **Show to parents** with the keyboard. Reload and verify the thumb and stored state. From an enrolled parent account, verify the link appears only when enabled and opens the controlled external destination.
- [ ] Push reminders cover BUDS forms; local device alarms cover class reminders. Verify each on an Android device.

---

## 5. Notifications (Android app)

- [ ] First launch asks for notification permission.
- [ ] Phone alarms: a reminder before each of your swimmers' lessons for the next 14 days (up to 60), using the "remind me" setting; title "Swim Class Today — [swimmer]".
- [ ] Alarms update when you reopen the app, change settings, or sign out (all cleared).
- [ ] A reminder arriving while the app is open shows an in-app banner for 8 seconds.
- [ ] Server push (OneSignal): parents with a missing daily check-in get a push in the hour before class. Needs the `send-form-reminders` function deployed and scheduled every 15 minutes.
- [ ] ⚠ Server push always uses a 60-minute window and ignores the "remind me" setting.
- [ ] ⚠ The function config requires a signed token, so a cron job using only the cron secret may be rejected.
- [ ] ⚠ Android 14+ blocks exact alarms by default; check reminders fire on time.

---

## 6. Things that cut across screens

- [ ] **Slots everywhere:** after assigning slots, check the agenda, deck, class roster, parent Swimmers, parent Classes, parent Today, phone alarms, and server push all show the slot time and the right weekdays.
- [ ] **Time zones:** with a class in another time zone, check Today on both sides, the deck date, the check-in date, meal-hold timing, and alarm times.
- [ ] **Two swimmers, one parent:** enroll both in the same class and in different classes; check Today, Classes, class detail form signing, and leaving one class.
- [ ] **Season dates:** a class whose season has ended or not started shouldn't appear on Today or the agenda.
- [ ] **Removed access:** after a parent leaves a class, the instructor can still read that swimmer's old logs (by design today) — decide if that's wanted.
- [ ] **Photos are public URLs:** anyone with a photo link can open it.

## Known gaps summary

| Area | Gap |
| --- | --- |
| Production / device verification | Target migrations and RLS, Supabase redirect configuration, provider checkout destinations, push delivery, local alarms, PDF save/share and camera permissions |
| Remaining product work | Durable offline upload queue; multi-photo progress logs are implemented locally and need target-device/storage verification |
| Release state | Android app unpublished. Keep “Mobile app coming soon” until a real store URL is configured. |
