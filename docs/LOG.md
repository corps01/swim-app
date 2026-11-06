# LOG — what happened

Dated record of work done. Newest first. **Grep this file; never read it whole** — it is allowed to grow forever.

Append at the end of any task that changed project files. One entry per session or per commit. Each line says *what* and, where it matters, *why*. Decisions get their full reasoning in [DECISIONS.md](DECISIONS.md) — link, don't duplicate.

> Seeded 2026-11-04 from `git log` (12 commits, 2026-10-06 → 2026-10-27). Everything before 2026-10-06 predates the repository, so it is not recoverable. Doc files were never committed, so their dates below are file timestamps, marked *(mtime)*.

## 2026-11-04 — Remove unused `CLAUDE.md`

- Removed the Claude-specific pointer; `AGENTS.md` is the sole project agent guide.
- Updated the project card and decision history to reflect the user's Codex workflow.

## 2026-11-04 — Remove unused `.zcode/` folder

- Removed the stale `.zcode/plans/` implementation plan because the user no longer uses `.zcode/`.
- Kept `AGENTS.md` canonical and `CLAUDE.md` as its pointer; removed obsolete zcode references and recorded the updated decision.

---

## 2026-11-04 — Agent memory restructure *(mtime: AGENTS.md, docs/LOG.md, docs/DECISIONS.md)*

- Split the workspace context into the shape from the r/ClaudeCode "3 git repos of markdown" thread: **how I work** → `AGENTS.md` rules with weight + why; **what happened** → this log; **why** → `docs/DECISIONS.md`.
- `AGENTS.md` became canonical; `CLAUDE.md` reduced to a pointer (see DECISIONS 2026-11-04).
- Startup cost measured: 11 docs = 122,289 chars (~30k tokens) if all loaded; `CLAUDE.md` alone was 1,105 chars (~276 tok). New `AGENTS.md` ≈ 6.5k chars (~1.6k tok) so the whole session start fits in one file.
- **Discovered:** `docs/sql/` has duplicate numbers — `12-class-pricing` + `12-class-slots`, `13-enrollment-unique-fix` + `13-payment-methods`. Run order is alphabetical guesswork. Not yet fixed.
- **Discovered:** 5 of 11 docs were untracked in git (`CLAUDE.md`, `CODEBASE_MAP.md`, `DESIGN_PRINCIPLES.md`, `FEATURE_CHECKLIST.md`, `database-schema-reference.md`) — invisible to every other machine and every other agent. Committed with this change.
- Fixed stale `README.md` invite paragraph (claimed `?invite=<uuid>`; code uppercases a 6-char class code via `parentEnrollPath`).
- **Discovered (unresolved):** HEAD is a stale snapshot. Committing the docs revealed 96 modified files (+3094/−2222), 33 untracked, 11 deleted — sources touched up to 2026-11-03, while the last code commit is 2026-10-27. So the repo, not just the docs, was behind the machine. Migrations `12`–`16` are among the untracked files, meaning a fresh clone cannot reproduce the current schema. Left uncommitted pending a decision on how to slice it.

## 2026-10-27 — Stop tracking Firebase key · `fdac207`

- Removed `android/app/google-services.json` from git and added it to `.gitignore`. It carries a Firebase API key.
- Also the date `docs/CODEBASE_MAP.md` was last mapped (216 files, ~248k tokens).

## 2026-10-22 — BUDS clearance, deck roster, swimmer 360, notification settings · `fe61847`

- Instructor deck got live health clearance; swimmer detail became a 3-tab 360 view (activity / BUDS / waivers); notification preferences screen added.

## 2026-10-21 — Questionnaires · `b9783a4`

- Parents sign questionnaires; instructors review signed submissions from the deck. Backed by `07-questionnaire-engine.sql`.

## 2026-10-08 — Motion pass and enrollment polish

- `84203ec` slow water drift on class cards, staggered starts so they don't pulse in unison.
- `e8c1855` same drift shared with the class-code banner, progress button, coach greeting.
- `06c5481` parent enrollment and progress updates made easier to complete and find.
- `8bcaacf` instructor day schedules, deck sessions, parent progress diary.

## 2026-10-07 — Class-based enrollment · `59582a5`, `fdf727b`

- Replaced UUID invites with 6-character class codes; added role routing and refreshed both UX shells. This is the change that made `README.md`'s invite section stale.
- Brand mark simplified.

## 2026-10-06 — First three commits · `41d1cc0`, `48da4a6`, `abeb84d`

- `41d1cc0` SplashPass scaffolding: auth, parent enrollment, instructor signup UI.
- `48da4a6` parent join-class flow, instructor roster, RLS-backed enrollment.
- `abeb84d` refreshed home UIs; Supabase env vars simplified (this is when `envPrefix` dropped the `VITE_` default — see gotcha #1 in the codebase map).

## 2026-11-04 — Consolidate app and documentation changes for push

- User resolved the earlier decision to leave the large app/doc change set uncommitted by asking to push the current code.
- Includes class pricing and slots, payment settings, BUDS report exports, related UI changes, SQL migrations, and Android XML splash assets.
- `npm run build` passes. Deployment state has not been verified.


- 2026-11-04 — Linked instructor-owned checkout from parent class details, made payment settings navigable on mobile, and repaired payment RPC validation and ownership checks.

- 2026-11-04 — Added public `/learn/:instructorId` profiles with selected course details, session pricing, weekly schedules and open time slots, plus Account publishing/sharing controls. Added migration 17 with owner-only edits and a restricted anonymous read RPC. Registration preserves class/time through sign-up and confirmation URLs. Added public website/store configuration; mobile store buttons wait for publication.
- 2026-11-04 — Public-page verification completed with isolated PostgreSQL fixtures (migration replay, publication permissions and availability) and Chrome fixtures at phone/desktop widths (publishing, sign-up links, history and error states). Web build succeeded and Android assets synced. Production migration and public URL configuration remain pending.

- 2026-11-04 — Replaced the stale TODO list with a prioritized, source-backed gap review covering release readiness, enrollment consistency, pricing, timezones, compliance, navigation, payments and notifications. Corrected stale waiver-table and Android asset/Firebase tracking descriptions and marked legacy checklist routes. Documentation-only task; deployment and device behavior were not reverified.

- 2026-11-05 — Completed the feasible SplashPass backlog implementation: transactional pricing and enrollment, class capacity locks, atomic slot claims/idempotent request records, saved pool timezone handling, accurate date-aware form compliance, role shells/URL tabs, schedule exceptions propagated to BUDS and alarms, password recovery, recoverable external checkout settings, removal of inert actions, upload cleanup, route-level loading splits, next-swimmer deck flow, and multi-photo progress logs. Added/revised migrations 18–20 and replay/fixture verification, including legacy photo URL backfill, max-five constraint, instructor payment isolation, parent ownership, pricing rollback, enrollment retry/conflict rollback, and DST wall-clock conversion. Browser fixtures loaded key flows at 390px/1280px, including price-save failure, payment retry/removal, exception retry/cancel/time-change, swimmer detail/edit, multi-photo failed-upload cleanup/retry, and next-swimmer progression. `npm run build` passed; `npm run lint` exited 0 with existing React warnings; main entry chunk is 528.61 kB (153.30 kB gzip) and build still reports a chunk-size warning. `npx cap sync android` completed. Production migrations/deployment, real checkout destinations, push delivery, concurrent multi-connection capacity, native PDF/camera/alarms, and store publication remain unverified. Android stays unpublished and the “Mobile app coming soon” state remains until real store URLs exist.
- 2026-11-05 — Follow-up verification persisted the enrollment request UUID in session storage (no child data) and exercised an ambiguous gateway timeout, hard page refresh, identical re-entry and confirmed response at phone width. Re-ran `npm run build`, `npm run lint` (exit 0; 47 warnings), the isolated PGlite migration/permission fixtures (including migration 20 replay), and `npx cap sync android`. Enrollment's normal route is verified at phone width; TODO C4 records the remaining form-builder, submission, questionnaire and edit-class visual pass.
- 2026-11-05 — Changed the instructor agenda to place sessions from different pools in one two-column grid per time-of-day section at desktop widths, while retaining a single column on phones. Isolated browser fixture confirmed side-by-side cards at 1280px and stacked cards at 390px without horizontal overflow. Build passed; lint exited 0 with 47 warnings. Android assets synced; no device or deployment verification performed.
- 2026-11-05 — Fixed the payment-method “Show to parents” switch thumb, which was positioned relative to the full-height label and clipped vertically. Anchored it to the track and aligned it to the app’s existing switch treatment. Phone and desktop payment-settings screenshots show the corrected switch; build passed and lint exited 0 with 47 warnings. The broader fixture later stopped at an unrelated date-exception retry selector; that flow was not reverified in this pass.


## 2026-11-05 — Route verification and form access

- Added load retry to class edit, builder, questionnaire and signed review. Moved PDF download to the top bar and reserved icon dimensions to prevent horizontal overflow while fonts load. Fixed the password route’s role tab, deep-link Back fallback and whitespace handling to match sign-in.
- Added migration 21 for swimmer-specific signature permissions and fixed identity on daily updates. Migration 22 closes direct reads of hidden payment methods. Reused date-aware class-form lookup in the deck, with a neutral state for unavailable check results. Consolidated setup around the SQL run order and corrected the recovery redirect path.
- Ran isolated database fixtures for migration replay, signature access and payment visibility. Ran browser fixtures at 390 and 1280 px for the routed forms, payment switch, password navigation, deck compliance and public instructor registration handoff. `npm run build` and `npx cap sync android` completed. `npm run lint` exited 0 with 47 warnings. Production, push and device verification remain open.
