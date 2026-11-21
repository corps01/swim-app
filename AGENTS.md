# AGENTS.md — SplashPass

**This is the only file to read at session start. Everything else is on demand.**

Rules use **MUST** / **NEVER** / **PREFER**. Every rule carries a *why* — a rule you understand beats a bare command. When a rule and this paragraph disagree, the dated decision in `docs/DECISIONS.md` wins.

---

## Project card

> Pruned by hand. Must only ever say what is true *now*. Full backlog: [TODO.md](TODO.md).

- **What:** swim-lesson app. Parents enroll by 6-char course code, sign waivers + daily ISR "BUDS" health check, follow progress logs. Instructors build scheduled courses, run a live pool-deck roster.
- **Ships as:** web SPA on Vercel + Capacitor Android app (`com.swimapp.app`).
- **Stack:** React 19 · Vite 8 · TypeScript 6 (`strict` **off**, unused locals/params **on**) · Tailwind 3 (Material 3 tokens) · Supabase (Postgres + RLS, Storage, Edge Functions) · Capacitor 8 · OneSignal + local notifications · oxlint · **no tests**.
- **Where things live:** `src/pages/{parent,instructor}` screens · `src/components` (+ `ui/` primitives) · `src/lib/api` — *all* Supabase access · `src/lib` domain + time-zone helpers · `src/services` on-device alarms · `docs/sql/01..22` migrations · `supabase/functions/send-form-reminders` cron push.
- **Routing:** no router library. `src/hooks/useAppPath.ts` + the if-chain in `src/App.tsx`, paths built in `src/lib/appNavigation.ts`.
- **Last status (2026-11-21):** Signup/enrollment, course creation and BUDS received a local flow audit: password spaces preserved through signup, sign-in and password updates, blank names rejected, invite/network retries retained, swimmer-load errors gated, enrollment success links to forms, course creation validates timezone and locks duplicate submission, and BUDS uses scheduled session time with same-day updates, fresh signatures after editing, URL-based review and direct Today completion. Isolated browser fixtures and targeted logic checks verified these paths; live email/database/concurrency and Android verification remain outstanding in docs/FEATURE_CHECKLIST.md. Only the shared parent/instructor sticky title header has liquid-glass styling, with blur, reflective edges and opaque fallbacks. Navigation and title bars have no shadows for a quieter appearance. The separate back button, title text, main navigation and tabs retain their original styling. Parent/instructor Activity & photos posts now share a narrower 576px timeline, reduced card padding/spacing, smaller headers, and compact photo layouts (320px single-photo cap, two-column galleries). Session roster swimmer cards keep existing health notes always expanded in an amber block and highlight Log progress as a filled teal action, full width on mobile. Parent/instructor shells now use a compact single-row back/title heading aligned to the content column, with a 44px chevron control, responsive wrapping title, and no decorative stripe. Parent Today keeps the Add child (+) button visible beside the horizontally scrolling swimmer filters. Parent enrollment now shows the selected swimmer first with an inline Change action when opened from a swimmer profile; the shared chooser uses compact controls, course entry suggests active courses attended by other children in the family (excluding the selected swimmer’s active/pending courses) before offering code entry, and confirmed course titles avoid duplicated details. Instructor Swimmers no longer shows the misleading Missing/Issues/Completed filters derived from enrollment status; search explicitly covers swimmers, parents and courses. Instructor Today session cards now use a compact course-color header, prominent session time and plain pool metadata, a swimmer/form summary with up to two avatar badges plus a remaining count, and a compact Open roster footer labelled Attendance · BUDS review; session cards stay stationary on hover, and shift banners are unchanged. Parent Activity & photos now always shows the complete timeline without All/Photos/Notes filters. Parent Swimmers cards show student identity and enrollment status without course previews; the full card opens Student details. Parent Courses & schedule cards focus on enrollment and session details; Forms & waivers groups pending course forms by course and links to a dedicated Document history screen for dated, month-grouped signed forms and daily BUDS records with per-record PDFs and Load older records. Parent swimmer pages use Student details in the header and show the swimmer name only in the profile card. Parent swimmer health notes sit inside the main profile card with amber highlighting; editing lives under Edit profile. Parent self-service Leave course controls and their client API helper were removed from course/swimmer screens. Parent Today avatars and names open swimmer profiles; time previews open the swimmer’s course details and schedule. Scheduled meetings within a course now use Session/Sessions across the UI, scheduling, check-ins, PDFs and reminders; legacy BUDS wording is recognized without rewriting saved snapshots. Application code, screens and canonical URLs now use Courses; legacy Classes links redirect, and API adapters preserve existing Supabase schema/RPC contracts. Parent Today keeps loading visible until all required data resolves. Instructor Today keeps its header, greeting and date picker mounted while agenda loading/errors appear only in the session list; unresolved totals show dashes. Both screens show request failures without false empty states. Login layout now reserves space for both role descriptions so switching Parent/Instructor keeps cards steady; the small SplashPass label above the heading was removed, and Forgot password now sits inside the login card. Local source includes atomic course pricing/enrollment, recurring slots, external checkout links, public instructor pages, pool-local forms, schedule exceptions, account recovery and multi-photo progress logs. Migrations 21 and 22 tighten signature and payment-method access; PGlite and browser fixtures verified local behavior as of Nov 5. The superficial feature audit is [Feature audit - 2026-11-10.md](Feature%20audit%20-%202026-11-10.md); meeting notes and proposed tickets/timeline are recorded in planning drafts. Nineteen `[DRAFT]` proposed cards are now in the Swim App – Wavefront Trello board, and [SplashPass release overview.pptx](presentation-output/SplashPass%20release%20overview.pptx) summarizes them. Current recommendation: teacher demo Dec 11, closed beta Jan 11–22, broader web launch Feb 1, subject to original timeline and scope review. Jan 1 is not recommended for first-time public launch. Android is unpublished.
- **Branch caveat:** A local checkout may contain commits or changes that are not on `origin`. Check `git status` and `git log` before reasoning about what is deployed.
- **Open right now:** see `TODO.md` for release work. Course/session terminology changes are local; publish the updated web app and reminder Edge Function together when releasing them. Configure the web origin and Auth redirects, then follow the documented upgrade and rollout through migration 22. Verify live access isolation, concurrent enrollment, email and push delivery. Android PDF, checkout, camera and reminders need a device pass. Keep the mobile app “coming soon” until a real store URL exists. Separately, reconcile the Trello draft cards against the original timeline, confirm teacher demo/beta/public-launch scope, scope freeze, and Cynthia's preview/feedback turnaround before moving cards out of draft status.

---

## Decisions — dated, and they win

Newest first. A reversal gets a new line; the old one stays, marked `superseded`. Full narrative: [docs/DECISIONS.md](docs/DECISIONS.md).

- **2026-11-20 — user decided:** a Course contains Sessions. Individual scheduled meetings must be named Session/Sessions in application wording. *Why: distinguish course enrollment from each meeting’s schedule, attendance and check-in.*
- **2026-11-20 — user decided:** rename Classes to Courses throughout UI and application code. Canonical routes use `/courses`; legacy class routes/query parameters redirect, and API adapters retain existing Supabase `classes` / `class_*` contracts without a migration. *Why: use one product term consistently while preserving saved links and existing data.*
- **2026-11-10 — user decided direction:** actual payments happen in external platforms; SplashPass may manually track dues/status, send reminders, and hold provider-generated receipt attachments. No provider connections or automatic transaction verification. *Why: retain a simple payment checklist and parent receipt history without moving money in the app. Launch timing is still open.*
- **2026-11-05 — user decided (partially superseded 2026-11-10):** use external checkout links only; provider account connections and transaction tracking were out of scope. *Why: payment-provider connections and automatic transaction tracking were outside the intended product scope. The new direction permits manual status tracking and receipt attachments; the original reason still rules out integrations and automation.*
- **2026-11-04 — user decided:** `AGENTS.md` is the sole canonical agent guide. *Why: the user works in Codex; a second tool-specific guide is unused and can drift.*
- **2026-11-04 — user decided:** `.zcode/` is no longer used and was removed. *Why: its stale plan and configuration only added clutter.*
- **2026-11-04 — user decided:** `CLAUDE.md` is no longer used and was removed. *Why: the user works in Codex and wants one project guide.*
- **2026-10-27 — user decided:** `android/app/google-services.json` is untracked and ignored. *Why: it carries a Firebase API key.*
- **2026-10-06 — user decided:** no router library; routing is a hand-rolled `history.pushState` hook. *Why: the if-chain in `App.tsx` is small enough, and it kept deep links working in the Capacitor WebView.*

---

## Rules

### Build & verify

- **MUST** run `npm run build` (`tsc -b && vite build`) before saying a change compiles. *Why: `strict` is off but `noUnusedLocals`/`noUnusedParameters` are errors, so a leftover import or unused param fails the build.*
- **NEVER** claim "fixed" or "done" for a UI change without loading the screen (dev server or screenshot in the same task). *Why: the failure mode is editing markup, declaring success, and shipping a page that 500s. This repo has no tests to catch it.*
- **MUST NOT** say tests pass. There are none. *Why: `package.json` has `dev`/`build`/`lint`/`preview` only.*
- **PREFER** `npm run lint` (oxlint) over ad-hoc greps for style problems.

### Env & client config

- **MUST** remember `SUPABASE_`, `ONESIGNAL_APP_ID`, and the explicit `PUBLIC_APP_URL` / `PUBLIC_ANDROID_APP_URL` / `PUBLIC_IOS_APP_URL` values reach the browser. *Why: `vite.config.ts` sets `envPrefix` and thereby **replaces** Vite's default `VITE_` prefix.*
- **NEVER** rely on `VITE_PUBLIC_APP_URL` — it is never loaded. Use `PUBLIC_APP_URL` for public/invite links; the fallback browser origin is localhost inside Capacitor. *Why: shared links must use the deployed web origin.*

### Data & Supabase

- **MUST** put every Supabase call in `src/lib/api/*` and use `getSupabaseClient()` + `formatAppError`. *Why: the missing-table/column fallbacks and the `docs/sql/NN-*.sql` hints live in that wrapper; a raw client call loses them.*
- **MUST** treat Postgres `23505` as a known outcome, not a crash: success for cheers, re-read for enrollments, "already signed" for waivers. *Why: gotcha in Conventions — users double-tap.*
- **NEVER** touch `progress-photos` bucket assumptions — it is **public**. *Why: anyone with the URL can fetch a photo; a failed log insert leaves an orphaned upload. Keep new buckets private.*

### Migrations (`docs/sql/`)

- **MUST** make every migration re-runnable. *Why: they get re-applied to the same project; a half-applied non-idempotent script leaves schema drift nobody can see.*
- **MUST** pick the next genuinely free number and document it in `docs/sql/README.md`. *Why: **numbers 12 and 13 are already duplicated** (`12-class-pricing` + `12-class-slots`, `13-enrollment-unique-fix` + `13-payment-methods`), so "run in order" is currently alphabetical guesswork. Do not add a third.*
- **NEVER** re-run `03-schedules.sql` or `04-class-schedule-rpcs.sql` after `12-class-slots.sql`. Re-run `12` instead. *Why: gotcha #3 — 12 overrides 03/04 and re-running them strips slot handling.*
- **NEVER** hardcode a time zone. *Why: **two** zones — the pool zone drives sessions and BUDS; the device zone drives the agenda's "today", `effective_from` defaults, log timestamps, and the zone saved when creating/editing a class (so editing while travelling silently overwrites it).*

### UI

- **MUST** call the enrolled offering a Course and each scheduled meeting a Session; use Session/Sessions in meeting labels, reminders, attendance and check-ins. *Why: a course contains sessions, so using Course for an individual meeting blurs the hierarchy.*

- **MUST** follow [docs/DESIGN_PRINCIPLES.md](docs/DESIGN_PRINCIPLES.md) for any new or redesigned screen, using the instructor swimmer view as the reference. *Why: the design doc exists because ad-hoc patterns drifted; inventing a new one costs more than copying an old one.*
- **NEVER** build a modal or overlay. **MUST** make each tab or sub-view a real URL. *Why: design principle #2 — back/forward, refresh, and shared links must work.*
- **MUST** render every screen inside `InstructorShell` / `ParentShell`. *Why: principle #4 — the role tabs must never disappear.*
- **MUST** use `bg-surface` for page roots, never `bg-slate-50`. *Why: `slate-50` is for blocks *inside* cards; using it on the root flattens the whole page.*
- **MUST** use `src/lib/appNavigation.ts` path builders instead of hand-written route strings. *Why: paths are validated by `isKnownParentPath` / `isKnownInstructorPath`; a typo renders a blank route with no error.*

### Android release

- **MUST** run `npx cap sync android` after a web build if the app build should reflect it. *Why: `android/app/src/main/assets/public` is an ignored build copy of `dist` that must be regenerated.*
- **NEVER** commit `.env` or `google-services.json`.

### Docs & memory

- **MUST** keep one fact in one place. If two docs disagree, fix the stale one in the same change. *Why: an agent that trusts a stale doc writes the wrong flow and never notices — `README.md` described UUID invites for three weeks after class codes replaced them.*
- **MUST** give every new rule a weight and a *why*. *Why: the why is what lets the rule survive an edge case instead of being dropped the first time it is inconvenient.*
- **MUST** append dated lines to [docs/LOG.md](docs/LOG.md) when project files changed in a task, and update this card's status/open-tasks block. *Why: unwritten work is work the next session re-does.*
- **MUST** rewrite status and open-task lines in place, but mark reversed decisions `superseded by …` rather than deleting them. *Why: the later question is "why did we stop doing X", and that needs the corpse.*
- **NEVER** auto-load the reference docs below. Read the one you need.

---

## Where to look (on demand only)

| File | ~tokens | Read it when |
| --- | --- | --- |
| [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) | 7.3k | architecture, data flow, gotchas, "where does X live" |
| [docs/DESIGN_PRINCIPLES.md](docs/DESIGN_PRINCIPLES.md) | 4.9k | touching any UI |
| [docs/database-schema-reference.md](docs/database-schema-reference.md) | 9.4k | tables, RLS, columns |
| [docs/FEATURE_CHECKLIST.md](docs/FEATURE_CHECKLIST.md) | 5.5k | verifying a screen by hand |
| [docs/sql/README.md](docs/sql/README.md) | 1.8k | before running or adding migrations |
| [docs/DECISIONS.md](docs/DECISIONS.md) | small | "why is it like this" |
| [docs/LOG.md](docs/LOG.md) | grows | "what happened in September" — grep, don't read |
| [TODO.md](TODO.md) | ~3k | backlog, prior decisions on scope |

**Known stale:** `docs/PROJECT_CONTEXT.md` (superseded by `CODEBASE_MAP.md`, banner added 2026-11-04 — kept for the original product intent only). Anything you find stale that is *not* listed here: fix it and delete its entry from this line.
