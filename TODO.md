# Deep Goal to-dos

This is the canonical backlog. Track active work here.

## 1. Get the app ready to launch

- [x] Apply [migration 59](supabase/migrations/20261228000100_59_public_page_and_private_notes.sql). Checked live as a signed-out visitor on December 28.
- [ ] Repeat the main journeys on the live site, signed in. The December 28 [completion pass](docs/FEATURES.md) is released.
- [ ] Decide which [requested but unbuilt features](docs/FEATURES.md#requested-but-not-built) come next.
- [x] Ship the client security fix. [Live files scanned December 28](docs/SECURITY_CHECKLIST_2026-12-17.md).
- [ ] Confirm the old keys show as disabled in Supabase (user reports they were replaced) and that server functions still work.
- [ ] Validate uploaded files on the server.
- [ ] Confirm the production setup and ship the updated reminder function.
- [ ] Verify sign-up, account recovery, and access for each role in production.

- [ ] Review the local [December 30 work](docs/FEATURES.md#added-december-30-2026-local-not-released), then release [migrations 62–70](docs/sql/README.md#dated-sessions-locations-and-cancellations--december-30), the functions and the client together.
- [ ] Set up test accounts for email, text and push, then check one delivery on each. [Setup](docs/NOTIFICATIONS.md#setup).
- [ ] On an Android phone, check reminders, offline progress notes with photos, the share sheet and Back.

## 2. Make it easy for families to sign up

- [ ] Make instructor links and Course codes easy for new families to use. Local code and link parsing, sign-in context and suggested times are covered by [offline checks](scripts/verification/course-invites.mjs). Verify the email return and public instructor links on a phone.
- [x] Show the full recurring schedule before a family commits. Course-code enrollment and public booking review include season dates, total and remaining sessions, cancellations and changed times. [Synthetic schedule and rendering checks](scripts/verification/enrollment-season.mjs) completed.
- [ ] Verify the released schedule preview on a signed-in parent phone for both booking paths.
- [x] Verify booking rules and capacity when families compete for the last place. [Seven local concurrency scenarios](docs/BOOKING_RACE_2026-12-17.md) confirmed no double-booking.
- [x] Replace the stale approval error with specific waitlisted or closed messages. [Migration 56 and rerun](docs/BOOKING_RACE_2026-12-17.md#approval-feedback-after-migration-56).
- [ ] Verify the instructor message and queue refresh on two signed-in screens.
- [x] Let families share and join [instructor waitlists](docs/INSTRUCTOR_WAITLIST.md), choose locations and time windows, and receive instructor-approved in-app opening alerts.
- [ ] After web deployment, check the shared link through email confirmation and a real instructor-to-parent inbox alert.
- [x] Keep enrolled Sessions first on Parent Today. [Show only unread, approved openings that still fit a linked student](docs/INSTRUCTOR_WAITLIST.md#parent-today). Synthetic mobile and desktop checks completed.

## 3. Make it easy for instructors to run Sessions

- [x] Finish the calendar and roster flow for scheduling, assignment, and attendance. Verified locally with [synthetic browser checks](scripts/verification/roster-browser.mjs).
- [ ] After deployment, verify instructor schedule changes, weekly assignment and attendance persistence with a signed-in account.
- [ ] Verify Form Builder saves, parent signing, daily BUDS, and PDF downloads.
- [ ] Confirm reminders reach parents and instructors can see delivery outcomes.
- [ ] Check critical workflows on phones, including signing, accessibility, camera, and downloads.

## 4. Finish payments

- [ ] Make Course pricing, installments, and due dates clear to families.
- [ ] Make the hosted payment link easy to find during enrollment and verify it on phones.
- [ ] Release Stripe and Square test checkout, then verify a real sandbox payment and refund with each provider.
- [ ] Finish invoice and receipt customization, downloads, and payment history.

## 5. Decide what ships first

- [x] Launch first as a free web demo with open signup and [test payments only](docs/DECISIONS.md).
- [ ] Agree on the beta, public launch, and mobile platform scope.
- [ ] Finalize branding and the onboarding and marketing plan.
- [ ] Agree on the user manual and ongoing support.
- [ ] Decide which ideas belong in a later release, including Explorer, ChatGPT, offline uploads, and expanded reporting.

## References

- [Previous backlog](docs/reference/previous-backlog.md) retains the older checklist and its history.
- [Module reference](docs/SPLASHPASS_MODULE_TODOS.md) retains detailed requirements and stable task IDs.
- [Ticket drafts](Ticket%20drafts.md), [three-phase plan](Three%20phase%20plan%20through%20January%201.md), and [feature checklist](docs/FEATURE_CHECKLIST.md) provide planning and verification detail.
- [November 10 client meeting notes](Client%20meeting%20notes%20-%202026-11-10.md) and the December 15 context below preserve client input.

## Client meeting context — December 15 recording

Use these examples when weighing the scope of the existing backlog. The date comes from the recording filename. Quotes retain the transcript’s part-local speaker labels. [Full transcript](</Users/caleb/Movies/2026-12-15 10-27-51/2026-12-15 10-27-51-transcript.txt>)

- **Recurring enrollment.** The ISR example is a reserved weekly pattern for the full season: the same 10-minute time Monday–Thursday for six weeks (24 Sessions). The client wanted families to see the date range, weekdays and time as one readable commitment. This clarifies one enrollment model while the broader booking scope remains open. “si agarras 4 días, tienes que agarrar 4 días por las 6 semanas” (00:19:58, P01/SPK_2). [Slot preview and enrollment](docs/SPLASHPASS_MODULE_TODOS.md#sch-02--refine-parent-slot-preview-and-enrollment-explanation) · [Booking](docs/SPLASHPASS_MODULE_TODOS.md#sch-06--define-and-complete-the-booking-workflow)
- **Parent Today and discovery.** Both speakers agreed that enrolled students’ Sessions should appear first on Today. New openings were discussed as secondary content. For families without an existing instructor relationship, the discussion raised three entry points: instructor links, Course codes and a proposed location-based Explorer. The client also described enrolling herself alongside family members as a real adult-learning use case. “lo primero que tiene que salir es eso” (00:37:55.011, P02/SPK_1). [Public discovery and enrollment](docs/SPLASHPASS_MODULE_TODOS.md#portal-01--finish-public-discovery-and-enrollment-handoff)
- **Waitlist matching.** The client described a shareable instructor waitlist for future seasons where families can express interest in more than one location and a time window. A matching opening could prompt the instructor to send an email and an in-app alert. The later prompt example suggests instructor control; ordering, automatic notification and promotion remain open. “¿Quieres mandarle esta notificación, sí o no?” (00:27:54.011, P02/SPK_1). [Waitlist](docs/SPLASHPASS_MODULE_TODOS.md#fam-03--add-a-waitlist)
- **Mobile and checkout.** The client wanted the parent flow to be especially simple on phones, planned iPhone/iPad review and asked where to go to pay during enrollment. PayPal, Stripe and Square came up in demo testing; the existing hosted PayPal/Square direction still governs provider scope. A clipped desktop view was attributed to browser zoom during the call. “¿A dónde me voy a pagar?” (00:18:05, P01/SPK_2). [Hosted checkout](docs/SPLASHPASS_MODULE_TODOS.md#pay-03--connect-hosted-paypalsquare-checkout-and-signed-provider-events)
- **Instructor workflow and brand.** A visible full-state cue was proposed so instructors can tell when to open another time. The discussion also favored a logo that could fit businesses beyond swimming, with color and typography still receiving designer feedback. “cómo vamos a hacer que les cambie el color ya cuando esté full?” (00:06:43, P01/SPK_2).
- **Other scope signals.** Custom reporting across selected students and dates was raised as a question. The client also raised staying signed in through app updates; Google, Facebook and Apple sign-in came up as ideas. These exchanges left the report scope and authentication approach open (00:00:00 and 00:29:02.011–00:30:18.011).
