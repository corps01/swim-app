# Client meeting notes — November 10, 2026

**Status:** Archived planning draft, updated with follow-up clarifications from the user. Recommendations are proposals for discussion, not approved requirements, estimates, or committed tasks.

**Meeting:** November 10, 2026  
**Planning context:** The current target is a January 1, 2027 launch. The original timeline was understood to cover waivers and forms. The items below were raised as additional scope, so the timeline, price, and launch scope need to be revisited together.

**Follow-up clarifications:** The user will provide the original timeline so the revised plan can be built from it. White-labeling and multilingual support also need to be considered. Payment providers would remain separate transaction platforms; SplashPass may track payment status and receipts manually.

## Why this draft exists

Capture Cynthia's requests in one place so we can decide what belongs in the January launch, what needs a separate phase, and what changes to scope, cost, or schedule. No dates or delivery promises are assigned here.

## Ideas from the meeting

### 1. Use courses, lesson types, and recurring class slots

**User's working model:** What has been called a class may be clearer as a **course** (the offering a parent enrolls in), with recurring **class slots** for the scheduled days and times. A course, lesson, or session can have a **lesson type**. The terms still need a simple product glossary so parents and instructors use them consistently.

Cynthia described up to five lesson types, for example:

- Full ISR session, for example six weeks.
- Refresher session, for example two to four weeks.
- Maintenance lessons, for example one or two times per week.

Each lesson type may need its own price, duration/date range, minimum number of weeks, weekly frequency, and enrollment rules. Frequency may be a selected day or one or more days per week. Cynthia said instructors should be able to configure their own rules; her examples included a two-week minimum for refreshers and a six-week ISR course. Pricing might vary by lesson type and possibly by location.

**Recommendation:** Model the course as the enrollment and pricing offer, lesson type as its category/rules, and each recurring class slot as a day/time/capacity choice within the course. Use “lesson” for an individual scheduled occurrence if the UI needs that concept. Confirm the vocabulary with Cynthia before changing screens or data models.

**Questions to resolve:** Are the five types a hard limit or just an example? Which settings are required per type, and can they vary by instructor and location? How do cancellations, missed lessons, and start dates affect the course?

### 2. Keep a swimmer in the same weekly time slot

When a parent enrolls a swimmer in a slot such as 4:00–4:10 p.m., the swimmer should remain assigned to that slot throughout the selected course. Instructors should be able to add or move a swimmer manually when they arrange a change directly with a parent.

**Current overlap:** SplashPass already has recurring weekly slots and enrollment that claims selected weekday slots. Confirm whether this request is fully covered for a multiweek course, or whether session-level enrollment, roster editing, or reassignment history is missing.

The instructor also described manually adding a swimmer to a specific slot after a parent contacts her directly, then notifying the family. The session roster should show how many swimmers are enrolled against capacity. Parents should see how many spaces remain (the example was “5 slots left”). An instructor alert when a session is near its end or has only about a week remaining may help avoid late assignments.

**Questions to resolve:** Can instructors add a swimmer who has not completed app signup, or does the parent still need an account? Who can move a swimmer, and should parents see the change? Should the system retain the original slot and record who changed it? What happens if the destination slot is full? Should remaining capacity be public before enrollment?

**Recommendation for signup:** Let an instructor place a swimmer into a slot only when linked to an existing parent account or a pending parent invitation. Keep the enrollment pending until the guardian claims the account and completes required forms. This supports offline/direct arrangements while keeping guardian access and required paperwork clear. Confirm the minimum information instructors need to enter before implementing this flow.

### 3. Add pool facility addresses and a map link

Add the pool or facility address to class details. Give parents an **Open in Google Maps** action that opens directions for that location.

**Questions to resolve:** Is the address attached to a class, an instructor's reusable facility, or both? Should instructors enter a full address or select a map location? What should happen when the Maps app is unavailable?

### 4. Send in-app notices to parents

Let instructors send important class notices, such as weather cancellations, pool maintenance, health/safety incidents, or a reminder to bring required equipment. Parents should receive an in-app notice and an alert so they know what changed or what to bring. The conversation also raised parent-to-instructor messages, for example telling a teacher that a child will miss a particular day, without leaving the app. A messaging area might connect with the parent’s “Today” view and existing form reminders.

**Questions to resolve:** Which enrolled parents receive a notice? Do notices need read/delivery status, an archive, or replies? Should a notice also trigger push or email? (The meeting explicitly preferred in-app communication over text messages.) Is this one-to-one messaging, class-wide announcements, or both? How does a notice relate to an existing schedule cancellation or a parent's one-day absence? Cynthia indicated parents should contact the instructor to leave a session rather than unilaterally cancel enrollment; confirm the cancellation policy separately from absence reporting.

**Recommendation:** Build a simple **Messages** area with two familiar flows: course announcements from instructors and a private parent-to-instructor conversation. Tie each conversation to a swimmer/course, show unread indicators, and offer quick actions for “report an absence” and “request a schedule change.” Avoid a public/social feed; keep class-wide cancellation notices distinct and easy to find. Start with in-app history plus push alerts, then decide whether email is needed for missed alerts.

### 5. Explore payment schedules, history, receipts, and reports

Cynthia described configurable payment terms, including a deposit percentage due at signup (her example was 50%), when the next payment is due, and when to notify the parent about that payment. She also raised optional registration fees, sibling registration, payment history for instructors and parents, parent-downloadable and printable/customized receipts, late-payment notices, and discounts. In one possible flow, the instructor sees a PayPal payment and then sends the receipt through SplashPass. She asked for reports similar to a product she demonstrated.

Square, PayPal, and Venmo came up in discussion. **User's clarification:** transactions happen in those separate platforms; the connection to SplashPass is manual, roughly a payment checklist. SplashPass could track dues, payment status, and reminders, while allowing an instructor to attach a receipt generated by the provider.

**Current overlap and scope decision:** SplashPass currently supports instructor-provided external checkout links. The November 5 decision ruled out provider connections and transaction tracking. The user's November 10 clarification partially supersedes that: manual dues/status tracking, payment reminders, and provider-generated receipt attachments are now the preferred product direction. Automated provider connections, transaction verification, and reconciliation remain out of scope. Whether the manual workflow fits the January launch still depends on the revised timeline.

**Questions to resolve:** What statuses are needed (due, paid, overdue, waived/refunded)? Who records a payment and when? Can instructors attach PDF or image receipts? Should SplashPass generate its own receipt/confirmation as well? What reports, discounts, late notices, registration fees, and sibling rules are needed?

**Demo issue to verify:** Cynthia reported that entering a decimal point in a price appeared not to work. Treat this as a possible defect in the existing price input and verify it separately from the proposed payment features.

### 6. Keep private instructor notes separate from parent progress logs

**User clarification:** These notes are for the instructor. Keep internal swimmer notes separate from parent-visible progress logs, and make the visibility clear in the interface and access rules.

### 7. Support parent absence/contact requests

Parents may need to tell the instructor that their child will miss a particular day or ask about moving to another available session. This overlaps with messaging, but the desired result may be an absence notice or a change request rather than general chat. The instructor should retain control over removing a swimmer from an enrollment.

**Questions to resolve:** Is a one-day absence different from canceling the full enrollment? Can a parent request a different slot or session? Does the instructor approve changes, and how are capacity and payment effects handled?

**Recommendation:** Treat parent absence reporting as an agenda action, not cancellation of enrollment. Let parents view their course schedule and the teacher's current available slots, report an absence, or request a move. Give instructors a more dynamic weekly agenda for managing availability and approving changes; keep slot capacity and course rules authoritative. This would replace the current static-feeling time-slot experience with a shared view of availability.

### 8. Review class navigation and reports

Cynthia suggested adding areas for lesson types, pricing, and locations around the class/swimmer views. She liked the current swimmer area, but one view felt crowded and could be more visual. She also asked for reports similar to a competitor's reporting area.

**Questions to resolve:** Which information belongs in reusable instructor settings versus a specific class? What report questions should the product answer (enrollment/capacity, attendance, progress, payments, or something else)? Treat the visual feedback as design input, not a committed redesign request.

**User direction:** The UI will likely need a broader rethink. First decide the product structure and priority flows, then redesign around the agreed course, schedule, messages, and payment concepts rather than adding isolated tabs by assumption.

### 9. Plan for white-labeling and multiple languages

The user added white-labeling and multilingual support as cross-cutting considerations.

**Recommendation:** Define white-labeling in tiers. A first tier could allow instructor/business name, logo, and selected brand colors within the shared SplashPass app. Separate branded apps, domains, or fully customized flows would be a larger product and release commitment. For language support, identify launch languages (likely English and Spanish), translate all parent/instructor UI and system messages, and format dates, times, and currency by locale. Keep instructor-authored messages and form content separate from fixed app translations.

**Questions to resolve:** Is white-labeling needed for the January launch or a later phase? Does it mean per-instructor branding inside the shared app, or separate branded deployments? Which languages are required at launch, and who supplies/reviews translations?

## Timeline and scope discussion

The January 1, 2027 target is about seven and a half weeks after the meeting. The requests above have not been estimated or checked against the remaining launch work. The original timeline is still needed; the user will provide it so the revised plan can be built from the actual baseline. Revisit the timeline with Cynthia before treating any of these as part of the January release.

The meeting also included a request to exercise the app with many swimmers, multiple classes and schedules, and on Android and iPhone. This is launch verification input; decide what devices, scenarios, and owners are needed when the revised plan is made.

For each idea, the planning discussion should record:

- Whether it is required for launch, desirable for launch, or a later phase.
- The smallest useful version and what is explicitly out of scope.
- Dependencies, operational questions, and who will make decisions.
- An estimate and its effect on the launch date, cost, or original agreement.

## First planning pass

1. Confirm the January 1 target and the scope of the original waivers/forms timeline.
2. Use the course / lesson type / class slot model as a starting point, confirm the language, then compare the schedule and capacity ideas with the existing behavior.
3. Build the revised timeline from the original plan when the user shares it. Decide which new items fit Jan 1 and which move to later phases.
4. Adopt suggested defaults for unclear product questions, review them with Cynthia, and adjust where her workflow requires it.
5. Treat provider payments as external/manual: define the payment status, reminder, and receipt-attachment workflow. Decide whether it fits the January launch when comparing against the original timeline; automated provider connections remain out of scope.
6. Prioritize messaging, agenda improvements, private instructor notes, UI rethink, white-labeling, multilingual support, and device verification against launch needs and available time.
7. Convert only agreed, sufficiently defined items into the backlog and revised timeline.

**Proposed follow-up:** Offer Thursday, November 12, 2026 at 10:00 a.m. Mexico City / 11:00 a.m. Eastern to review the original timeline and scope. This is only a suggested time; confirm availability and time zone with Cynthia.

## Meeting excerpts

The notes supplied for this draft included these short excerpts (the transcript is auto-transcribed and may contain recognition errors):

- Class types and pricing: “refreshers … por dos semanas, la full sesión … seis semanas y luego el maintenance”
- Stable time slot: “este niño va a aparecer en esta sesión las seis semanas o las dos semanas”
- Facility directions: “open en Google Maps”
- Parent notices: “la clase se cancela … la aplicación les debe de llevar una notificación”
- Deposits and receipts: “cuando se inscriben siempre yo pido que me paguen el 50%” and parents should be able to download receipts.
- Lesson types and settings: “que puedas poner hasta 5 tipos de natación” and lesson type rules can vary by instructor.
- Parent contact: a parent should be able to message the teacher about missing a day; parents should contact the instructor to leave a full session.
- Testing: “Tener muchos niños, muchas clases, diferentes horarios, probar desde el Android, desde iPhone”.
- Timeline and scope: “hay que replantearnos el timeline otra vez” because the original one covered waivers and forms.

