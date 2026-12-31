# DECISIONS — why it is like this

One entry per decision that someone will later ask "why on earth…" about. Not a changelog (that is [LOG.md](LOG.md)) and not a spec.

**Format:** date · the decision · the *why* · what it rules out.

**Rules for this file**
- A decision that gets reversed keeps its line. Add `**Superseded 2026-11-04 by:** …` underneath. The old question is never "what is the rule", it is "why did we stop doing X" — that needs the corpse.
- Status and open tasks do **not** live here; those are rewritten in place in `AGENTS.md`.
- Only `user decided` lines are binding. Anything marked `[inferred]` was reconstructed by an agent from code/docs and has not been confirmed — correct or delete it.

## 2026-12-31 — One place for each setting, one meaning for each answer

`[inferred]` Chosen while making screens agree. Except for the pricing decision at the end, none of these were put to the user one by one.

- The instructor's first tab is Calendar. Parents keep Today. *Why: it opens a day, week or month, not only today.*
- The cancellation deadline is set only in Cancellation policy, and a course's location only in Edit course. *Why: two screens could save different answers.*
- Booking opening and closing dates limit families, not the instructor. *Why: instructors add late students themselves.*
- A credit is recorded only when the course has a payment or billing plan. *Why: cash is not visible to the app, so it must not promise money.*
- Cancelling a course removes its weekly times and declines its waiting requests. Past Sessions stay, and reopening starts with no students.
- Notes the app writes when a booking closes are listed in `closedNotes` in `src/lib/billing.ts`. *Why: a new one left out of that list reads as the instructor's own words.*

**User decided:** an online booking charges its price once for the weekly time. Code enrollment, billing plans and single Sessions stay priced per Session, and the labels state the difference. *Why: this is how booking already works, and the user chose to keep it.* This rules out multiplying the online price by the Sessions left in the season.

## 2026-12-30 — Dated Sessions, family rescheduling and automated messages

**User decided:** families can book one date, a block or a weekly time, ask to reschedule, and cancel under a course policy. Instructors can move Sessions on the calendar, including by dragging, and send messages. This supersedes the 2026-12-09 rules against drag rescheduling, one-off bookings and parent make-ups, and the 2026-11-20 removal of parents leaving a course. External sending uses provider test accounts until approved.

**How:** one database resolver turns weekly times, changes and single bookings into dated Sessions. Every screen, reminder and report reads it. Requests keep the original place until the instructor approves.

**Why:** the calendar, booking screens and reminders had each worked out dates separately and could disagree.

`[inferred]` Chosen where the request left policy open:

- A single booking does not use a weekly course place, but that weekly time cannot be sold again until the date passes.
- Family reschedules stay in one course. Instructors can move a student to another course.
- Moving onto another group's time is refused. An overlap with the instructor's other courses is only a warning.
- Existing courses start with no fees, credits or refunds. Amounts are always entered, never worked out.
- A cancellation by the instructor never charges the family.
- Credits are recorded, and the instructor marks them used. They are not taken off a bill automatically.
- An instructor sends each Session refund. Only a payment that arrives after its booking closed is returned automatically.
- Taking a cancelled Session back removes its unsent refund, credit or unpaid fee. Money that already moved waits for the instructor.
- Email and texts start off and need recorded consent.

**Rules out:** automatic charges, live payment keys and rewriting past Sessions.

## 2026-12-29 — No demo wording in the app

`user decided` The client already knows this is a demo, so sign-up and payment screens no longer say so. Receipts keep the short title “Test receipt” so nobody mistakes one for proof of a real payment. Payments remain test only.

## 2026-12-29 — Add Stripe and Square test checkout

**User decided:** set up Stripe and Square. This supersedes the December 28 note that left Square out of the demo. Live money stays out of scope.

**How:** each instructor connects their own account. Families pay on the provider's page and Deep Goal reads the result from the provider before saving it. Only one unpaid checkout can be open for a booking. A payment that arrives after the booking closed is refunded in full.

**Why:** card details stay with the provider, and a family cannot pay twice by switching between providers.

**Rules out:** live keys, card fields inside the app and platform fees.

## 2026-12-28 — Pop-ups instead of expand/collapse sections

`user decided` Dropdown sections break the flow, so they become visible content, a pop-up or another screen. This replaces the earlier ban on modals. Tabs and full views still need their own URL.

## 2026-12-28 — Neutral check-in name and one product name

`[inferred]` The client wants to choose the name of the daily health check, so app screens say "check-in" and show the instructor's own form title. The standard ISR report PDF keeps its original title. Screens use "Deep Goal" from `src/lib/brand.ts` because the live app mixed it with SplashPass. Changing that one value renames most screens.

## 2026-12-28 — Launch as a free demo with test payments

The user chose a demo for testers, with no real families yet. Signup stays open, so anyone with the link can join. The signup form asks for made-up student details. This replaces the earlier plan to limit signup to invited testers. Bookings keep the PayPal sandbox and every payment screen says so. *(Wording superseded 2026-12-29: no demo notices.)* Square and live PayPal are out of scope for this release.

Instructors' own payment links move real money, so families cannot see them while `PAYMENTS_DEMO` in `src/lib/paymentMode.ts` is true. Saved links are kept. Switching the flag off does not enable live PayPal, which the server functions still refuse.

## 2026-12-17 — Private student progress photos

**User decided.** Public photo links are superseded by migration 50. Keep object keys in place and resolve old URL references through authenticated storage so only linked parents and the posting instructor can view photo posts.

## 2026-12-10 — Add manual Course installment guidance

**User decided:** instructors can set one or more percentage or fixed amount installments on a Course, due at enrollment or relative to the Course's first scheduled day. Families see the estimate and each installment before enrollment. The estimate uses the existing per-Session Course price multiplied by scheduled teaching days in the selected date range; if dates are not set, the form estimates one Session and labels that limitation.

**Why:** families need the upfront amount and later dates before joining, while each instructor retains control of manual payment arrangements.

**Rules out:** card collection, SplashPass-held funds, automatic charges, invoice creation, or treating the Course guide as a student/Session billing plan. Provider connection and payment verification remain separate.

---

## 2026-12-10 — Make Course detail actions visible

**User decided:** Course list cards only open details. On Course details, show Attendance as the primary action and make Edit course and Waitlist directly accessible. Name the live roster action Attendance.

**Why:** the card edit control and expanding menu looked awkward, while Edit course and Waitlist were too hard to find on the detail view.

**Rules out:** a card-level edit action and hiding those Course detail actions under More. The existing routes and daily attendance behavior remain.

---

## 2026-12-10 — Preserve features while tightening action hierarchy

**User decided:** audit parent and instructor workflows, then make targeted changes using the existing design language. Occasional edit, sharing, setup and destructive commands belong under More or inline progressive disclosure; features and existing behavior remain available. Controls need 44px targets, accessible contrast and keyboard support.

**Why:** daily BUDS, roster and enrollment work should be easy to find without competing with maintenance tools. The extra tap for editing is an intentional tradeoff.

**Rules out:** removing features, replacing the framework, adding overlay-based workspaces or silently changing consent/signature semantics. Required safety review and attendance remain directly accessible. Earlier visible Edit Course placement is superseded by More → Edit course; the edit route remains unchanged.

**Partially superseded 2026-12-10 by:** visible Course detail Edit course and Waitlist actions; Course list cards have no edit action. Other maintenance disclosures remain.

---

## 2026-12-09 — Calendar views and daily readiness

**User decided:** implement Day, Week and Month views within the instructor calendar. Day prioritizes BUDS and notifications; saved recurring Sessions expose remaining places and link to the existing checked assignment flow. Date and filters are carried in real URLs.

**Why:** instructors need to address readiness first and find usable scheduled places quickly. A blank calendar area does not establish instructor availability.

**User decided refinement (2026-12-09):** retain the greeting/wave banner and morning/afternoon/evening grouping. Put open counts on day pills and available places, BUDS and reminder indicators inside the actual Session rows/cells. Use one calendar workspace rather than detached readiness, reminder and availability sections. *Why: staff should scan and act within the schedule itself.*

**Superseded in part 2026-12-30 by:** Dated Sessions, family rescheduling and automated messages.

**Rules out:** drag rescheduling, new one-off bookings, parent make-ups and inferred lane/location capacity in this change. Assignment changes a recurring weekly placement and must say so. Reminder outcomes describe recorded attempts; provider acceptance does not establish device delivery. The approved two-hour BUDS window is best-effort on the existing cron cadence.

---

## 2026-12-03 — Build the provider-integrated payment flow after the UI pass

**User decided direction:** build the payment UI first, then integrate hosted PayPal/Square checkout with provider OAuth/authorization and signed webhooks. SplashPass should keep the course/family/student context, expected amount/currency, due date, provider reference/status, notes/reminders, and provider receipt history needed by the approved workflow.

**Why:** hosted checkout keeps card data and payment movement with the provider while giving families a clear handoff and giving instructors trustworthy provider-event context in SplashPass.

**Rules out:** collecting provider passwords, handling card data directly, claiming SplashPass processed or verified a payment before a valid provider event, and adding autopay or broader reconciliation without a separate decision.

---

## 2026-11-10 — Keep money movement external; track payment follow-up manually

**User decided direction:** payment apps handle the actual transactions. SplashPass may manually track payment dues/status, send payment notifications, and let instructors attach receipts generated by those payment platforms.

**Why:** the instructor can use her existing payment provider while parents can see payment follow-up and receipts in SplashPass, without connecting accounts or automating transfers.

**Rules out:** processing or verifying transactions inside SplashPass, provider account connections, and automatic payment reconciliation. This defines the product model; launch timing and exact workflow remain open for the revised plan.

**Superseded 2026-12-03 by:** the user approved a UI-first move toward hosted PayPal/Square checkout, provider authorization, and signed webhooks. Its rule that money movement and card handling stay with the external provider remains in force.

## 2026-11-05 — External checkout links are the payment scope

**User decided:** instructors provide external checkout links; provider account connections and transaction tracking are not launch requirements.

**Why:** the intended flow is for parents to open the instructor's checkout destination. Connecting payment accounts would add provider authorization, ownership validation and disconnect behavior. Tracking payment status would also require provider callbacks, transaction records, receipts, refunds and reconciliation.

**Rules out:** claiming that SplashPass verifies payment ownership or completion. Payment settings can store and validate links, and parent class details can open them.

**Superseded 2026-11-10 in part by:** the user wants payment transactions to remain in providers such as PayPal or Square, while SplashPass may keep a manual payment checklist/ledger for dues and status, send reminders, and store provider-generated receipt attachments. Provider account connections and automatic payment verification remain out of scope. Whether this manual workflow belongs in the January launch still depends on replanning the timeline.

## 2026-11-04 · `AGENTS.md` is canonical, `CLAUDE.md` is a pointer

**user decided.** One file carries rules + project card for every agent; `CLAUDE.md` is three lines telling Claude to read `AGENTS.md`.

**Why:** hooks and settings are tool-specific, but markdown survives an agent switch, and `.zcode/` already exists in this repo, so more than one tool reads these files. Duplicating rules into two files guarantees they drift and an agent silently follows the stale copy.

**Rules out:** maintaining rules in `CLAUDE.md`, `.cursorrules`, or any second copy.

**Superseded 2026-11-04 by:** `AGENTS.md` remains the sole canonical agent guide; `CLAUDE.md` and `.zcode/` are no longer used and have been removed.

## 2026-11-04 · `CLAUDE.md` removed

**user decided.** `AGENTS.md` is the sole agent guide; remove the unused Claude-specific pointer.

**Why:** the user works in Codex and wants one project guide to avoid stale or duplicate instructions.

**Rules out:** restoring `CLAUDE.md` unless the user chooses to use Claude Code again.

## 2026-11-04 · `.zcode/` is no longer used

**user decided.** Remove the repository's `.zcode/` folder and its stale plan.

**Why:** the folder is no longer part of the user's workflow, and keeping its plan/configuration adds clutter.

**Rules out:** recreating `.zcode/` project configuration unless the user later chooses to use it again.

## 2026-11-04 · Memory lives in git, not in a tool

**user decided.** The agent docs are tracked files in this repo; the log and decisions ship with the code.

**Why:** five of eleven docs were untracked until today, which meant the entire "memory" existed on exactly one laptop and was invisible to every clone, every other machine, and every other agent.

**Rules out:** a memory MCP, a vector DB, or Obsidian as the source of truth for *rules*. Those can hold sources; they must not hold the rules.

## 2026-10-27 · `android/app/google-services.json` is untracked

**user decided** (`fdac207`). The file is gitignored.

**Why:** it carries a Firebase API key.

**Rules out:** committing any file under `android/app/` that contains credentials.

## 2026-10-07 · Class codes replace UUID invites

**user decided** (`59582a5`). A 6-character class code is the enrollment token; `parentEnrollPath` uppercases it into `?invite=CODE`.

**Why:** a UUID invite link is impossible to read aloud at a pool desk or print on a card. A 6-char code works spoken, written, and typed.

**Rules out:** reverting to profile-UUID invites. Treat `README.md` § invite as stale where it still says `<uuid>`.

## 2026-10-06 · No router library

**user decided.** Routing is `src/hooks/useAppPath.ts` plus the if-chain in `src/App.tsx`; paths are built in `src/lib/appNavigation.ts`.

**Why:** the route table is small enough for an if-chain, and keeping history handling hand-rolled avoided a library fighting the Capacitor WebView's back button. `[inferred]` — the "small enough" part is from the code; the Capacitor reason is a reconstruction, confirm or delete.

**Rules out:** adding `react-router` or a similar dependency. New routes go through `appNavigation.ts` so `isKnownParentPath` / `isKnownInstructorPath` stay exhaustive.

---

## Open questions (unconfirmed — resolve and promote or delete)

1. **Superseded 2026-12-17 by private student progress photos.** Why is `progress-photos` a **public** bucket? It is the one place a parent's photo is fetchable by URL. Was that a deliberate trade for simple `<img>` tags, or has it just never been revisited?
2. Two time zones coexist by design (pool zone for sessions/BUDS, device zone for agenda and class-creation defaults). Was "device zone when creating a class" intended, or fallout — editing a class while travelling overwrites the pool zone?
3. `docs/sql/` has duplicate numbers (`12-class-pricing`/`12-class-slots`, `13-*`). Was the numbering ever load-bearing for deploys, or is it documentation only? Determines whether they get renumbered or just annotated.
4. `docs/PROJECT_CONTEXT.md` describes "Today's foundation scope" as auth UI + four models — three weeks out of date. Keep it as the original product intent, or fold it into `CODEBASE_MAP.md` and delete?

## 2026-11-20 — Courses terminology

The user requested that Classes become Courses throughout both UI and code. Renamed application types, components, files, helpers, route/query builders, reminders and export labels. Canonical routes use `/courses` and `/instructor/courses`. Saved class routes and parameters redirect to course equivalents. Existing Supabase table/column/RPC names stay as storage contracts translated inside `src/lib/api/`; no database migration is required. This keeps current data and shared links usable.

## 2026-11-20 — Courses contain sessions

The user clarified that the children of a course are always called sessions. Course remains the enrolled offering and owns codes, enrollment, pricing and course settings. Session refers to an individual scheduled meeting, including its time, attendance, check-in and reminder. Existing slot URLs/database contracts and saved BUDS question snapshots remain compatible; legacy question text is normalized for display and recognition.

## 2026-11-20 — Remove parent self-service course withdrawal

The user requested removal of the parent Leave course action and the warning about giving up a spot and needing a code to rejoin. Removed this flow from parent course details and the swimmer’s Courses & schedule tab, including the unused client API helper. Instructor roster management remains available. This is an application feature removal; existing database policies are unchanged.

## 2026-11-20 — Separate course schedules from paperwork

*Signed-document and daily-history presentation superseded by the unified Document history decision below; the course/paperwork split remains current.*

The user approved moving course forms out of the parent swimmer Courses & schedule tab into the renamed Forms & waivers tab. Pending non-daily forms and signed documents are grouped by course. Daily BUDS check-ins are completed on Today; their history stays in Forms & waivers. Existing `?tab=waivers` links remain valid. This gives enrollment/scheduling and paperwork separate purposes.

## 2026-11-20 — Parent document download history

*Placement superseded by the standalone-view decision below; the unified archive and download behavior remain current.*

Parents can download saved signed course forms and daily BUDS records from one Document history in Forms & waivers. History is grouped by signing month, newest first, with a dated entry and PDF download per submission and Load older records for earlier entries. PDFs use the selected submission’s recorded answers, agreement and signature. API reads paginate all saved submissions under existing parent access policies; no schema/storage change or historical version backfill is introduced. This makes older saved documents discoverable without splitting course forms and daily check-ins into separate archives.

## 2026-11-20 — Parent document history is a standalone view

The swimmer profile’s Forms & waivers tab links to a dedicated Document history route where the full history component renders. The route has its own page title and returns to the profile’s Forms & waivers tab. Keep the unified archive, existing parent access checks, and per-record PDF behavior from the prior decision.
