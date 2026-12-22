# Instructor waitlist · December 17, 2026

## Family flow

An instructor with a published public page can copy a link from Courses → Instructor waitlist. The link uses `/waitlists?instructor=<uuid>` and contains no family data. The same screen opens from a public instructor profile or a discovery profile. Sign-in and account creation return to the preference form. Supabase Auth must allow the return URL for email and social redirects.

A parent can save one set of preferences per instructor. Pick any location or multiple published locations, weekdays, and one to seven same-day windows. Each window applies to all selected days in the course’s local time. Under My waitlists → Instructor opening alerts, families can edit, copy the link or leave. Unpublishing the instructor page pauses matching and signups. Existing subscribers can still leave.

## Instructor approval

Open Courses → Instructor waitlist and refresh matches. The workspace shows parent names and preferences. Review a time, then choose **Approve and send** for that family. A time qualifies only if the entire recurring session fits an allowed window on a selected weekday and the location matches. Discovery supplies published, currently bookable openings with remaining capacity. The instructor review matches family preferences. Parent Today additionally checks individual students.

The approval transaction locks the course, rule and preference, then rechecks the match and reviewed opening details. A unique record limits each subscription to one alert per rule, season start and time. A family that leaves and rejoins creates a new subscription. A family with disabled in-app notifications is excluded. The inbox action opens the existing booking review for the specific course, rule and time. Availability can change. No enrollment, charge, seat hold or course queue promotion occurs.

## Parent Today

[Migration 58](../supabase/migrations/20261218000200_58_family_today_openings.sql) limits Today to unread, instructor-approved inbox alerts. Current discovery must still show a place for the same season, rule and time. The subscription, inbox setting, day, location and full time window must still match. A linked student must meet age limits, have no conflicting assignment and have no active or pending enrollment, outstanding booking or queue position for that course.

Each enrolled course meeting today has its own card, with missing forms prioritized. Upcoming student summaries follow. The optional openings section comes last and respects the student filter. Review opens the matching booking with that student selected and marks the alert read. The notification remains in inbox history. Booking still checks availability. The section refreshes on focus, inbox updates and once a minute while visible. Failed lookups hide openings without blocking the schedule.

The disposable database checks include a sibling with a schedule conflict and a sibling who qualifies. Synthetic Chrome checks cover two sessions for one student, an upcoming session for another, student filtering, booking navigation and opening lookup failure and recovery at phone width.

## Release and verification

[Migration 57](../supabase/migrations/20261218000100_57_instructor_opening_alerts.sql) is live. The web client is local. External delivery, actual email or social sign-in redirects and a hosted two-account walkthrough are unverified. The alert uses the in-app inbox only.

- [Database checks](../scripts/verification/opening-alerts.mjs) run inside [the disposable PostgreSQL check](../scripts/verification/booking-race.mjs). They cover visibility, role boundaries, multiple locations and windows, invalid input, changed days, full or cancelled courses, unpublished profiles, disabled inbox, concurrent approval, delivery logs, remaining capacity and leaving.
- [Browser checks](../scripts/verification/opening-browser.mjs) use synthetic responses and intercept all browser requests. They cover signed-out context, joining, editing, mobile width, link generation, review, cancellation, approval, opening the exact booking from the inbox and leaving. With playwright-core available to Node and Chrome installed, run from the repository root.

```sh
export WAITLIST_FIXTURE_DIST="$(mktemp -d)"
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=sb_publishable_fixture ONESIGNAL_APP_ID= PUBLIC_APP_URL=https://fixture.invalid node_modules/.bin/vite build --outDir "$WAITLIST_FIXTURE_DIST"
SPLASHPASS_BROWSER_EXECUTABLE="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/verification/opening-browser.mjs
```
