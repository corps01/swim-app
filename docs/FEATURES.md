# Features and status

Audited December 28, 2026 against the code and the client requests from November 10 and December 15.
"Checked" means used on screen at phone width against a local copy of the database with made-up data. It does not mean checked on the live site or on a real phone.

## Families

| Feature | Status | Notes |
| --- | --- | --- |
| Sign up, sign in, stay signed in | Checked | Confirmation and reset emails not tested live. A dropped connection no longer signs people out. |
| Shared instructor link | Fixed, checked | Visitors who were not signed in got an error. Needs migration 59. |
| Find a course by search, list or map | Checked | Map uses saved coordinates only. |
| Join by course code or invite link | Checked | Joins immediately, without instructor approval. |
| Request a weekly time | Checked | Add a student, family member or yourself on the same screen. |
| See request status | Checked | On Today, Students, Courses and My bookings. |
| Course waitlist | Checked | New students can join directly from a full course. |
| Instructor waitlist and opening alerts | Built | Places and time windows. Live alert not tested. |
| Today | Checked | Enrolled Sessions first, then openings. |
| Daily check-in and update | Checked | Instructors choose the form's name. |
| Course forms and signing | Screen checked | Document history and PDFs available. |
| Progress photos, notes and cheers | Built | Private to the family and instructor. |
| Payments, plans and receipts | Test mode | PayPal checkout itself not tested. |
| Notifications inbox | Checked | Email, text and push not connected. |

## Instructors

| Feature | Status | Notes |
| --- | --- | --- |
| Day, week and month calendar | Day and week checked | Full times are marked. |
| Accept or decline requests | Accept checked | Capacity enforced by the database. |
| Create and edit courses | Create checked | Season, days, times, group size, price, installments. |
| Weekly time assignment | Checked | Open another time from a full one. |
| Attendance and roster | Screen checked | Days without a Session lead to the next one. |
| Students | Checked | One card per student across courses. |
| Private notes | Checked | Only the author can read them. Needs migration 59. |
| Forms and daily check | Checked | One tap adds the daily check. |
| Progress logs | Built | Unsent text is protected. |
| Booking rules, waitlist, cancel, reopen | Rules checked | Times no longer shift when saved. |
| Course types, locations, public page, branding | Course types and public page checked | |
| Reports and invoice design | Built | |
| PayPal connection | Test mode | |

## Requested but not built

- Parents reporting an absence ahead of time.
- Messages between families and instructors, and announcements.
- Adding a student whose family has no account.
- One report covering several chosen students over chosen dates.
- Spanish.
- Season-ending alerts.
- Assistant accounts and white-label pricing tiers.
- Text, email and push notifications.
- App Store and Google Play releases.
