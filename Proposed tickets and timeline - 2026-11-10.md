# Proposed tickets and timeline — November 10, 2026

**Status:** Draft for review. These are proposed tickets and estimates, not approved scope or committed backlog items.

**Original target:** January 1, 2027  
**Recommended release path:** Teacher demo December 11, 2026 → closed teacher beta January 11, 2027 → broader web launch February 1, 2027.  
**Baseline:** Original timeline not yet provided. Reconcile this proposal against that plan before agreeing to scope, price, or dates.  
**Source:** [Client meeting notes - 2026-11-10.md](Client%20meeting%20notes%20-%202026-11-10.md), [Feature audit - 2026-11-10.md](Feature%20audit%20-%202026-11-10.md), current [TODO.md](TODO.md), and the user's follow-up clarifications.

## Planning assumptions

- About seven weeks remain until the original Jan 1 target and about twelve weeks until the proposed Feb 1 broader launch; holidays and client review reduce usable time.
- Estimates are rough engineering days for one developer, not calendar promises. They exclude waiting for access, content, client decisions, app-store review, and unplanned production issues.
- Cynthia must receive working preview releases throughout development and reserve time to test them. Without her timely consolidated feedback, the feature details and schedule cannot stay predictable.
- Existing recurring slots, enrollment capacity checks, external checkout links, schedule exceptions, forms, and notifications should be audited and reused where they fit; do not rebuild them without a gap.
- Actual money movement remains in external payment platforms. SplashPass may manually track dues/status, send reminders, and store instructor-attached receipts. No provider connection, automatic charge, verification, or reconciliation is planned.
- The Jan 1 date is the current target, not a verified commitment. Android remains unpublished. This proposal recommends a web teacher demo first, a closed beta after the holiday, and a broader web launch on Feb 1. Confirm the intended launch channel by Nov 13.
- Lock the beta and launch scope by Nov 13. New requirements after that date become change requests and are added only with matching schedule/cost capacity; otherwise they move to a later phase.
- The full feature list is too large for a safe one-developer Jan 1 release. To protect the public date, launch a narrowed set first; full two-way messaging, broad reporting, separate white-label deployments, and deep payment automation can move later.

## Cynthia's review and feedback workflow

This is required project work, not optional polish. Because requirements are still evolving, every client-facing feature needs a testable preview and a bounded feedback window.

1. For each preview, provide Cynthia a short release note, preview URL, test accounts/data, and 3–8 concrete scenarios to try.
2. She tests the real parent/instructor flow and sends one consolidated response within **two business days**: **Pass**, **Bug** (steps, expected/actual, screenshot or recording), or **Change request** (what she wants changed and why).
3. Bugs against agreed acceptance criteria are fixed in the current scope. New behavior, extra options, or design changes are separately estimated and either trade against existing scope, move to post-launch, or change the launch date/cost.
4. After the feedback window, the ticket is accepted unless a release-blocking bug is reported. Confirm this working agreement with Cynthia in PLAN-01.
5. Allow one planned refinement pass per preview. Do not put unreviewed changes into the release candidate.

**Client testing is not replaced by local implementation checks.** For each feature, the developer still performs a manual smoke check and the required build/release checks; Cynthia verifies the workflow against her teaching/business needs in the preview environment.

## Proposed tickets

### Planning and product definition

#### PLAN-01 — Reconcile the original plan and lock the release scope

**Priority:** P0 · **Estimate:** 1–2 days · **Owner:** TBD

Compare this draft with the original timeline, clarify what was already promised for waivers/forms, and decide what belongs in the teacher demo, closed beta, broader web launch, or later phase. Record scope, exclusions, cost impact, decision owner, and release criteria.

**Acceptance criteria:**

- Original milestones and remaining work are mapped against this proposal.
- Each feature is marked demo, beta, public launch, later phase, or dropped.
- A revised effort/cost/date baseline and decision log are reviewed with Cynthia.
- Web vs. app-store scope, scope freeze, preview-feedback turnaround, and decision owner are confirmed.

#### UX-01 — Agree the course, lesson type, slot, and lesson vocabulary

**Priority:** P0 · **Estimate:** 2–3 days · **Depends on:** PLAN-01

Define the product model and sketch the instructor/parent flows before changing the UI or schema. Working proposal: a **course** is the enrollment offer; **lesson types** describe options such as full ISR, refresher, and maintenance; a **class slot** is a recurring day/time/capacity; a **lesson** is one scheduled occurrence.

**Acceptance criteria:**

- A one-page glossary and flow map are reviewed.
- It is clear how type, price, duration, frequency, location, and slots relate.
- Existing database fields and screens are mapped to the proposed terms.

#### UI-01 — Reshape the core navigation around the agreed workflows

**Priority:** P1 · **Estimate:** 3–5 days · **Depends on:** UX-01

Make a focused navigation/layout pass for the course, instructor agenda/roster, parent schedule, messages, and payment history. Keep role navigation visible and each view on a real URL. Avoid a broad visual rewrite until the core workflows are approved.

**Cynthia review:** Include the proposed navigation map in the Nov 20 preview; collect one consolidated hierarchy/layout pass by Nov 24.

**Acceptance criteria:**

- Parent and instructor can identify the main course/agenda actions without ambiguous “class” terminology.
- New views are reachable through the existing role shells and direct URLs.
- The design follows the existing app design principles and is checked at phone and desktop widths.

### Candidate beta and public-launch product work

#### COURSE-01 — Configure lesson types and course terms

**Priority:** P1 · **Estimate:** 5–8 days · **Depends on:** UX-01

**Cynthia review:** Test in Preview 1 by Dec 8: create a six-week full course, a two/four-week refresher, and a one/two-day-per-week maintenance offering. Confirm names, pricing, duration, and parent-facing explanation.

Allow an instructor to define the lesson types they offer and set applicable price, duration/minimum weeks, days per week, and enrollment rules. Decide whether the transcript's “up to five” is an actual limit. Reuse existing class pricing/schedule behavior where possible.

**Acceptance criteria:**

- Instructor can configure and edit a lesson type and its terms.
- Parent sees the selected type, price, course duration, and recurring schedule before enrollment.
- A swimmer remains assigned to the selected slot for the course duration.
- Invalid or conflicting options produce a clear explanation.

#### SCHED-01 — Close the parent availability and roster-management gaps

**Priority:** P1 · **Estimate:** 4–7 days · **Depends on:** UX-01

**Cynthia review:** Test in Preview 1 by Dec 8 with an already-enrolled swimmer, a manual slot change, a full slot, and a parent checking remaining availability. Report any teacher workflow or parent wording changes together.

The local app already enforces capacity, offers recurring slot selection, and lets instructors place an already-enrolled swimmer into a slot. First verify the missing parent-facing capacity/availability behavior. Then fill only the gaps: clear course-wide slot continuity, parent visibility when an instructor changes a slot, and a safe pending-guardian invite flow if manual placement of a new swimmer is required.

**Acceptance criteria:**

- Capacity cannot be exceeded, including instructor changes and concurrent enrollment.
- Parent and instructor see consistent availability.
- Instructor changes show the affected course/slot and notify the parent if this behavior is selected.
- Pending guardian enrollment cannot bypass required account/waiver steps.

#### FAC-01 — Save pool facilities and show directions

**Priority:** P1 · **Estimate:** 2–4 days

**Cynthia review:** Test in Preview 1 by Dec 8: reuse an address, add a new facility, verify the course address, and open the map route on a phone.

Let instructors choose a saved address or add a new one, then associate a facility with a course. Show the address and an Open in Google Maps action to parents.

**Acceptance criteria:**

- Instructor can reuse or add a facility address.
- Course details persist the selected facility and display the address to enrolled parents.
- The map action opens directions using the address; it remains understandable if Maps is unavailable.

#### PAY-01 — Track payment dues and attach provider receipts

**Priority:** P1 · **Estimate:** 5–8 days · **Depends on:** PLAN-01 and UX-01

**Cynthia review:** If PAY-01 is selected for the beta/public launch, test it in Preview 2 by Dec 22: set a deposit/due date, mark a payment paid, attach a provider receipt, and verify the parent can see/download it. Confirm the reminder text and timing before enabling reminders.

No manual payment ledger was found in the local-source audit. Provide a manual payment record for each parent/course. A minimal version may track amount, due date, deposit/next installment, status, and a receipt file attached by the instructor. Payments themselves happen in PayPal, Square, Venmo, or another provider.

**Acceptance criteria:**

- Instructor can set a deposit/amount due and due date, then mark a payment due/paid/overdue.
- Instructor can attach a provider-generated PDF or image receipt.
- Parent can view payment status and download the attached receipt.
- Reminder behavior is explicit and consented; no payment is represented as verified by the provider.
- Access is limited to the parent and instructor for that course.

**Possible cut:** Defer recurring installment rules, late notices, discounts, registration fees, sibling billing, custom receipt generation, and payment reports if they exceed the agreed Jan 1 scope.

#### MSG-01 — Add a simple course messages area

**Priority:** P1 · **Estimate:** 6–10 days · **Depends on:** UX-01

**Cynthia review:** If MSG-01 is selected for the beta/public launch, test it in Preview 2 by Dec 22: send a weather cancellation announcement, send a required-equipment reminder, and submit a parent absence/change request. Confirm the messages are easy to find and distinguish from general app reminders.

Start with instructor announcements and parent absence/change requests associated with a swimmer and course. Use familiar inbox/thread patterns, unread state, and push alerts. Keep enrollment cancellation under instructor control. This is a bounded alternative to a full social feed or unrestricted chat.

**Acceptance criteria:**

- Instructor can send a course announcement to affected parents.
- Parent can report an absence or request a schedule change in the same area.
- Messages have an in-app history and a clear unread state.
- Cancellation notices are distinct from general conversation and link to the affected course/date.
- Push delivery failure does not erase the in-app message.

**Possible cut:** Defer free-form ongoing chat, attachments, read receipts, email/SMS delivery, group replies, and message templates.

#### NOTE-01 — Add private instructor swimmer notes

**Priority:** P2 · **Estimate:** 2–3 days · **Depends on:** access model review

**Cynthia review:** If included in a release, test private-note creation and confirm it never appears in the parent account.

Add instructor-only notes separate from parent-visible progress logs.

**Acceptance criteria:**

- Instructors can create and view internal notes for a swimmer.
- Parents cannot read them through UI or direct data access.
- Internal notes are visibly distinguished from shareable progress updates.

#### I18N-01 — Define launch language support

**Priority:** P1 discovery / P2 implementation · **Estimate:** 1–2 days discovery; 5–8 days for an English/Spanish UI pass

**Cynthia review:** Review the language inventory and sample parent messages by Nov 20. Confirm launch languages and who approves the Spanish wording before translation is treated as final.

Decide launch languages, translation ownership, and locale handling. Include interface text, system notices, date/time/currency formatting, and app-store/public copy in the inventory. Instructor-authored messages and forms need a separate policy.

**Acceptance criteria:**

- Launch languages and translation reviewer are named.
- Missing translations are detectable rather than silently mixed.
- Date, time, and currency presentation follows the selected locale without changing pool-local session behavior.

#### BRAND-01 — Define shared-app white-labeling

**Priority:** P1 discovery / P2 implementation · **Estimate:** 1–2 days discovery; 4–7 days for a basic shared-app branding pass

**Cynthia review:** Review a one-page branding scope by Nov 20 and confirm whether shared-app identity is sufficient for launch.

Define whether white-labeling means instructor/business identity inside SplashPass or separate apps/domains. Proposed first tier: business name, logo, and limited brand colors within the shared app. Separate binaries/domains are a separate project.

**Acceptance criteria:**

- White-label scope and supported brand fields are agreed.
- Brand settings have safe defaults and do not reduce text contrast or accessibility.
- Separate app-store listings and domains are explicitly excluded unless separately planned.

#### REP-01 — Define and build the first report

**Priority:** P2 · **Estimate:** 1–2 days discovery; 3–6 days for one report

**Cynthia review:** Select the first report question by Nov 20. If a report is built, check sample totals and filters before it is accepted.

Choose the first question a report should answer (enrollment/capacity, attendance, progress, or payments) before building a generic reports module.

**Acceptance criteria:**

- Cynthia selects a first report and its audience/time range.
- Numbers reconcile with the underlying records.
- Export/download is included only if explicitly selected.

### Existing launch gates to retain

These are already in `TODO.md`; include them in the revised release plan rather than treating the new ideas as the only work remaining.

#### REL-01 — Complete production setup and rollout

**Priority:** P0 · **Estimate:** 3–6 engineering days plus external setup/wait time

**Target:** Preflight by Nov 20; migrations and production access/security verification by Dec 4.

Configure production URLs/Auth redirects, apply and verify migrations through 22, and confirm production RLS/access isolation, enrollment concurrency, email, and push delivery. See TODO R1/R4/R5/Q6.

#### REL-02 — Verify checkout setup and parent routing

**Priority:** P0 · **Estimate:** 1–2 days plus access to target accounts

**Target:** Dec 11, before the payment/messages preview cycle closes.

Complete TODO C8 against the target project with two instructor accounts and a controlled external checkout destination. Verify parent routing; do not claim payment completion is tracked.

#### REL-03 — Run phone and device release verification

**Priority:** P0 · **Estimate:** 3–5 days plus device availability

**Target:** First pass by Dec 18; repeat the critical smoke path on the release candidate by Dec 22.

Complete TODO C10/Q6 on Android and iPhone where supported: PDF save/share, checkout handoff, camera, reminders, enrollment, forms, and core routes at small screen sizes. Confirm build/assets match the release candidate; Android stays unpublished until the store decision and URL are real.

#### UAT-01 — Prepare Cynthia's preview tests and feedback cycles

**Priority:** P0 · **Estimate:** 2–4 engineering days across the project · **Owner:** Developer prepares; Cynthia tests/decides

For every preview release, prepare test accounts/data, a concise change list, and a guided scenario sheet. Record Cynthia's feedback by ticket as pass, bug, or change request; keep each change request visible for scope/cost/date decisions.

**Acceptance criteria:**

- Test accounts cover parent and instructor roles without relying on real family data.
- Each preview has dated instructions and a consolidated response deadline.
- Bugs are linked to acceptance criteria; new requests are estimated separately.
- Feedback and decisions are recorded before the next feature batch is frozen.

**Client review windows:** Dec 4–8 (Preview 1), Dec 11–15 (targeted fix confirmation), Dec 18–22 (Preview 2/beta acceptance), and Jan 11–22 (teacher beta feedback). Cynthia returns consolidated feedback within two business days of each preview; beta teachers use the agreed feedback form throughout the beta.

#### BETA-01 — Prepare and run a closed teacher beta

**Priority:** P0 · **Estimate:** 2–4 engineering/support days · **Target:** January 11–22, 2027 · **Depends on:** REL-01, REL-03, UAT-01

Invite a small teacher cohort to use the selected release scope after the holiday. Proposed cohort: 3–5 instructors with parent demo accounts and synthetic swimmer data. Use real family records only after production access, consent, and support procedures are approved.

**Acceptance criteria:**

- Beta cohort and feedback owner are identified before invitations go out.
- Teachers can complete the selected instructor workflows; paired parent accounts can complete the selected parent workflows.
- Feedback is gathered against defined scenarios and grouped into launch blockers, improvements, and later requests.
- No beta user's data is exposed to another instructor or family.
- Jan 22 beta feedback is triaged into the Feb 1 launch scope or a later phase.

#### REL-04 — Run client acceptance and launch go/no-go

**Priority:** P0 · **Estimate:** 1–2 engineering days · **Depends on:** UAT-01

Prepare the beta and public-launch acceptance checklists, gather Cynthia's pass/bug list, triage release-blocking defects, and make written go/no-go decisions. Only accepted scope is included.

**Acceptance criteria:**

- All P0 scenarios have an owner and pass result.
- No open launch-blocking data access, enrollment, payment display, form, or notification defect remains.
- Cynthia signs off on beta readiness by Dec 22 and beta results by Jan 22.
- Beta go/no-go is recorded by Dec 23; public-launch go/no-go is recorded by Jan 29, with rollback/contact plans.

#### REL-05 — Launch the broader web release

**Priority:** P0 · **Estimate:** 1–2 days · **Target:** February 1, 2027 · **Depends on:** REL-01 through REL-04, UAT-01, and BETA-01

Make the approved web release broadly available after the closed teacher beta. Deploy and smoke-check the production candidate before launch day; Feb 1 is not the first production deployment.

**Acceptance criteria:**

- Production URL, auth redirects, migrations, and release assets are verified before launch day.
- Production smoke checks cover signup/login, enrollment, forms, class schedule, and included new features.
- Launch communications and a named person for launch-day monitoring are ready by Jan 29.
- Rollback steps and support contact are documented.

## Proposed timeline

This is a sequencing proposal, not a commitment. It assumes scope decisions within a few days, one primary developer, and access to Android/iPhone test devices and the production Supabase project. Every feature preview below includes a Cynthia test/feedback window; developer work pauses for scope-changing requests until their schedule/cost effect is agreed.

| Window | Focus | Exit condition |
| --- | --- | --- |
| **Nov 10–13 · Scope baseline** | PLAN-01; Cynthia provides original timeline; confirm Jan 1 is not the broad launch, agree the web-demo/beta channel, scope/cost, feedback turnaround, production access, and scope freeze | Written baseline, release channel, access owner, and change-control agreement. If these are not agreed by Nov 13, reforecast. |
| **Nov 16–20 · Product definition and release preflight** | UX-01, UI-01; map existing flows; reproduce price-entry complaint; select first report question; review language/branding choices; start REL-01 Auth/URL preflight | Cynthia returns product-flow feedback by Nov 20; environment/device access is confirmed; unresolved data-model choices do not enter implementation. |
| **Nov 23–Dec 4 · Build core demo and release foundation** | Implement selected COURSE-01/SCHED-01/FAC-01 scope and price fix; prepare test data/scenarios; complete target migrations and access checks | Internal preview and production migration/access preflight are ready by Dec 4; trim or move any ticket that cannot meet this date. |
| **Dec 4 · Preview 1 release** | Release selected course/lesson-type, slot, and facility flows to Cynthia | Preview notes, test accounts, and scenarios delivered the same day. |
| **Dec 4–8 · Cynthia UAT 1** | Cynthia tests course setup, slot continuity/capacity, address, and Maps behavior | Consolidated feedback by Dec 8; agreed criteria frozen for this batch. |
| **Dec 9–11 · Fixes and teacher demo release** | Resolve agreed Preview 1 bugs; verify checkout routing; publish a shareable teacher demo using synthetic data and the selected current feature set | Demo link and guided teacher scenarios are ready by Dec 11. If a shareable staging backend is not ready, label the event a guided demo, not a public beta. |
| **Dec 11–15 · Cynthia UAT 1.1** | Cynthia confirms Preview 1 fixes and reviews the selected MSG-01 or PAY-01 wording/prototype | Consolidated fix confirmation and wording by Dec 15. |
| **Dec 7–18 · Selected feature build and device pass** | Complete **one** major MVP: MSG-01 or PAY-01 (not both unless capacity is added); complete first Android/iPhone (or mobile Safari) release checks | Selected feature and critical device checks are ready for Preview 2 by Dec 18. |
| **Dec 18 · Preview 2 / beta candidate / feature freeze** | Release the selected major feature and all accepted beta scope; no new feature work; run release, access, and device checks | Beta candidate and final checklist sent to Cynthia; only bugs or launch blockers accepted after Dec 18. |
| **Dec 18–22 · Cynthia UAT 2 / beta acceptance** | Cynthia completes end-to-end scenarios on the beta candidate; developer resolves launch-blocking defects | Written beta acceptance or exact blockers by Dec 22. No silent requirement additions. |
| **Dec 23 · Beta go/no-go** | REL-04 decision; confirm production readiness, cohort, and rollback/support plan | Go only if beta gates pass; otherwise cut scope or reforecast. |
| **Dec 24–Jan 10 · Holiday freeze and beta setup** | No feature changes except critical blockers; prepare accounts, cohort instructions, support and monitoring | Beta is ready to open after the holiday. Jan 1 is an internal checkpoint, not a first-time production deployment or monitored launch event. |
| **Jan 11–22 · Closed teacher beta** | BETA-01 with a small invited cohort; test real teacher workflows and collect grouped feedback | Beta feedback is triaged by Jan 22 into launch blockers, accepted Feb 1 scope, and later work. |
| **Jan 25–29 · Stabilize and public-launch go/no-go** | Fix launch blockers only; production deploy/smoke checks; REL-04 final decision | Public-launch go/no-go by Jan 29; rollback path and launch-day monitor ready. |
| **Feb 1, 2027 · Broader web launch** | Make the approved web release broadly available and monitor signup, enrollment, forms, and support channel | Launch checklist complete; first-response owner available. Android remains a separate release unless explicitly added to scope. |

## Capacity check and recommendation

The full proposal is approximately **53–92 engineering days**, before Cynthia's review/wait time, holidays, and production surprises. Even the low end would use nearly all one-developer capacity through Feb 1 and leave little room for beta feedback or defects. This estimate includes all new feature tickets and existing release gates, but excludes separate branded apps, unrestricted chat, and a broad generic reporting suite. The dated preview/review schedule also consumes calendar time even where Cynthia's testing does not consume developer days.

**Recommended rollout scope:** Demo the existing core plus selected, testable course/schedule/location improvements by Dec 11. For the Jan 11 beta and Feb 1 broader web launch, add the smallest accepted core scope and **at most one** major MVP (PAY-01 or MSG-01). Keep reports, full white-label deployment, comprehensive localization, unrestricted chat, private instructor notes, and advanced billing out of the Feb 1 critical path unless staffing or schedule changes.

**Confidence rule:** Feb 1 is a realistic working target only for a narrowed web release, after the original timeline, staffing/capacity, production access, and beta scope are confirmed. If scope is not locked by Nov 13, the demo slice is not ready by Dec 11, Cynthia's feedback misses the agreed windows, or beta/security gates are still open by Jan 8, make the agreed fallback decision immediately: cut scope or move the date. Do not carry unresolved feature work into the public launch window and call the date “sure.”

If every proposed feature is required before broad public release, the current 53–92 engineering-day range points to **March 2027 or later** for one primary developer. Re-estimate against the original timeline and actual capacity before announcing that date.

**Candidate for later phase:** broader reports, full white-label deployment, comprehensive localization/content translation, unrestricted chat, advanced billing (discounts, sibling billing, recurring installments), and any feature that needs automatic provider integration.

## Open planning inputs

- Original timeline, promised milestones, and remaining waivers/forms work.
- Available developer/design capacity and whether parallel work is possible.
- Confirmation that Jan 1 remains a desired milestone or is replaced by the proposed Feb 1 broader web launch; Android store release remains separate.
- Cynthia's agreement to test each preview and return consolidated feedback within two business days.
- Which new features are required for the teacher demo, beta, or Feb 1 public launch versus acceptable later.
- Cynthia's choice between prioritizing the manual payment workflow and the messages MVP if both do not fit.
- Required launch languages and exact white-label meaning.
- Device and production environment access dates.

