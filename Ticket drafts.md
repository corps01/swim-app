# SplashPass ticket drafts

Uploaded to the Swim App – Wavefront Trello board on 2026-11-24. Requirements use native Trello checklists; user-manual requirements await discussion with Cynthia.

Board columns: To-do → Work in progress → Cynthia review → Done.

## Four related backlog tickets — implementation status (2026-12-07)

Implemented locally: student/Course price overrides; structured invoice/receipt/PDF settings and downloads; student-specific Session payment stages; weekly-rule group capacity with atomic claims and parent availability. See [implementation assumptions, routes and verification](docs/BILLING_AND_GROUP_SESSIONS.md). The Course base price and historical payment records remain intact. Migrations 24/25/26 and targeted live Supabase billing/Storage/concurrency checks are complete with synthetic data removed. Web deployment, leaked-key retirement, upload-content validation, provider integration, branded PDF rendering and native-platform verification remain release work; see the [security assessment](docs/SECURITY_CHECKLIST_2026-12-07.md). This status does not mark unrelated calendar, credit, marketing or notification candidates complete.

## Reference app implementation candidates

Added 2026-12-03 from the reference-app feature comparison. These are desired implementation candidates, not yet a release commitment. Reference lesson wording is recorded as SplashPass Session terminology where applicable. Automatic payment settlement remains subject to the existing external-payment/manual-tracking decision.

### 1. Public marketing and enrollment

- [ ] Branded landing page.
- [ ] Custom colors, logo, business name and public URL.
- [ ] Gallery/lightbox.
- [ ] Preview and publish workflow.
- [ ] Course discovery and open-session browsing.

### 2. Parent portal

- [ ] Per-student registration.
- [ ] Enrollment policies and disclosures.
- [ ] Parent self-scheduling.
- [ ] Mobile-first family portal.

### 3. Payments

- [ ] Payment links.
- [ ] Family or per-student credits.
- [ ] Refunds and a payment dashboard.
- [ ] Receipts and revenue reporting.

### 4. Scheduling

- [ ] Weekly recurring availability.
- [ ] Multi-location support.
- [ ] Parent self-booking.
- [ ] Standing Session blocks.
- [ ] Ongoing weekly Session series.
- [ ] Sibling back-to-back scheduling.
- [ ] No double-booking.
- [ ] Automatic credit/payment settlement, subject to the payment-scope decision.

### 5. School operations

- [ ] Daily command center.
- [ ] Full Session calendar.
- [ ] Drag-to-reschedule.
- [ ] Cancellation and no-show policies.
- [ ] Book on behalf of families.
- [ ] Sell packages from a family profile.
- [ ] Parent-view impersonation.
- [ ] Unified family record.

### 6. Communication

- [ ] Purchase confirmation SMS.
- [ ] Email/SMS T-7 and T-24 reminders.
- [ ] Location, parking and “what to bring” details.
- [ ] Gate-code release 24 hours before a Session.
- [ ] Shareable Session pages.
- [ ] Preferred-time alerts.
- [ ] Test-before-sending message blasts.

### 7. Instructor mobile workflow

- [ ] Today/this-week bookings.
- [ ] Student context and notes.
- [ ] Instructor-specific roster.
- [ ] One-tap Session completion.
- [ ] Owner KPIs in the mobile app.

### Reference-app comparison findings — not direct TODO items

The following notes are findings from comparing SplashPass with the reference app. They are recorded for context and prioritization, not added as standalone TODO items:

- The reference app supports passwordless SMS or 4-digit phone login; SplashPass does not.
- The reference app includes colors, a custom slug, gallery, lightbox, testimonials, FAQs and preview mode; SplashPass is missing these pieces.
- SplashPass has more enrollment friction than the reference flow and does not yet have a true phone-first enrollment funnel.
- SplashPass does not yet provide general parent self-scheduling, recurring block booking, rescheduling or sibling sequencing.
- SplashPass does not yet provide a full calendar, drag-and-drop rescheduling or a school-wide schedule view.
- SplashPass does not yet have persistent payment records, provider authorization, real checkout, capture, refunds or webhooks.
- SplashPass does not yet have production SMS/email T-7/T-24 messaging, gate-code timing, message templates or notification history.
- SplashPass does not yet have a multi-location model, parking details, maps, access instructions or timed gate-code release.
- SplashPass does not yet have a unified family page combining contact, Sessions, balances, payments, notes and communication.

## White labeling

- [ ] Instructors can customize their business name, logo, app colors, and the term used for students (for example, swimmers, students, members, Little League members, or soccer players). Their parent and instructor views use these settings consistently.
- [ ] PDFs downloaded by parents and instructors display the instructor's business name and logo and use the configured student terminology.

## Improve course readability and editing

Requested by Cynthia.

- [ ] Make Edit course easier for instructors to find and access, and show the days first in the editing form.
- [ ] Validate student capacity against the available one-on-one session slots in the course schedule. Allow session durations from 5 to 60 minutes in five-minute increments.

## Preview available time slots before course enrollment

- [ ] Let parents preview a course's available time slots before enrolling in the course.
- [ ] Show the day, start time, and duration of each available slot so parents can decide whether the schedule works for them. (Suggested requirement.)
- [ ] Explore adding a calendar view for browsing available time slots.

## Improve / validate the notification system

- [ ] Add or validate notification logs to help investigate notification issues. Exact logging details remain to be defined.
- [ ] Define and validate separate notifications for teachers and parents. Notification events, content, channels, and timing remain to be agreed.

## Improve access to PDF downloads

- [ ] Make available PDFs easy for parents to find, with clearly labeled download actions in the relevant document views.
- [ ] Make available PDFs easy for teachers to find, with clearly labeled download actions in the relevant document and report views.

## Create a payment and finance feature

- [ ] Review finance features in other platforms as references and use them to define the app's payment and finance workflow. Detailed feature requirements remain to be agreed.
- [ ] Research PayPal and Square integration options and summarize feasibility, costs, and requirements before deciding whether to implement integrations.

Planning note: this ticket authorizes integration research. The existing external-payment/manual-tracking decision remains in place until explicitly revised.

## Add a teacher calendar overview

- [ ] Provide a calendar view, using other platforms as references, so teachers can see their schedule across seasons and days.
- [ ] Let teachers open a scheduled session from the calendar to see its course, time, and enrolled students.

To clarify: whether “seasons” means program seasons/date ranges or was intended to mean sessions.

## Test Android and iOS functionality

- [ ] On Android and iOS, verify notifications, camera access and picture-taking, and external payment links. Confirm payment links open the intended external destination; payments are not processed by the app.
- [ ] On Android and iOS, verify document signing, generated signed PDFs, and PDF downloads.

## Define the marketing plan

- [ ] Agree on a simple marketing plan, including priorities, channels, and a proposed content schedule.
- [ ] Review the videos and other content Cynthia can provide, and align on content preparation, responsibilities, and scope.

## Agree on an application maintenance plan

- [ ] Identify the areas of the application that need ongoing maintenance and align the plan with Cynthia's support expectations.
- [ ] Agree on maintenance scope, support availability, and pricing.

## Create a user manual

Description: Discuss the user manual with Cynthia to agree on its scope and requirements.

Requirements: To be defined after that discussion.

## Review competing applications

- [ ] Review other applications to identify their features and competitive advantages compared with SplashPass.
- [ ] Assess which ideas would benefit SplashPass and propose our own versions for possible implementation.
