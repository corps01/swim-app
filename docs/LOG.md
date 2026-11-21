# LOG — what happened

Dated record of work done. Newest first. **Grep this file; never read it whole** — it is allowed to grow forever.

Append at the end of any task that changed project files. One entry per session or per commit. Each line says *what* and, where it matters, *why*. Decisions get their full reasoning in [DECISIONS.md](DECISIONS.md) — link, don't duplicate.

> Seeded 2026-11-04 from `git log` (12 commits, 2026-10-06 → 2026-10-27). Everything before 2026-10-06 predates the repository, so it is not recoverable. Doc files were never committed, so their dates below are file timestamps, marked *(mtime)*.

- 2026-11-10 — Added `Cynthia input.md` as an unapproved planning draft for the new meeting ideas, documenting overlaps with existing recurring slots and external checkout links, the payment-scope decision that needs revisiting, and questions for replanning against the Jan 1 target. Updated the project card to point to the draft; did not promote ideas into committed backlog tasks.
- 2026-11-10 — Expanded `Cynthia input.md` after reviewing the full meeting transcript. Added lesson-type configuration, capacity visibility, manual roster assignment, payment schedules and reminders, reports, absence requests, private-note questions, demo pricing-input feedback, UI notes, and Android/iPhone verification; all remain unapproved planning input.
- 2026-11-10 — Renamed the meeting draft to `Client meeting notes - 2026-11-10.md` for archiving and incorporated the user's follow-up direction: course/slot terminology, recommended messaging and agenda approaches, instructor-only notes, manual payment tracking with receipt attachments, white-labeling, multilingual support, the pending original timeline, and a proposed follow-up time. Updated project-card links; recommendations remain unapproved.
- 2026-11-10 — Recorded the user's payment model direction in `docs/DECISIONS.md`: payments stay external, with optional manual status/dues tracking, reminders, and provider-generated receipt attachments in SplashPass; provider connections and automatic verification remain out of scope. Marked the Nov 5 checkout-only decision as partially superseded and updated the canonical project card.
- 2026-11-10 — Added `Proposed tickets and timeline - 2026-11-10.md` with draft ticket scopes, rough engineering-day estimates, release-gate carryover, Jan 1 sequencing, and recommended scope cuts because the full list exceeds the remaining calendar. Updated `TODO.md` to reflect the manual payment direction and link the planning drafts; no draft tickets were marked committed.
- 2026-11-10 — Added `Feature audit - 2026-11-10.md` as a superficial local-source comparison of current capability and Cynthia's ideas, explicitly separating local implementation from production/device verification. Updated the proposed schedule/roster ticket to account for existing slot assignment and capacity foundations; linked the audit from planning docs and the project card.
- 2026-11-10 — Strengthened the proposed Jan 1 plan with a Cynthia UAT workflow, fixed two-business-day feedback windows, preview release dates (Nov 27, Dec 4, Dec 11), feature freeze (Dec 18), acceptance/go-no-go (Dec 22–23), production deployment checks (Dec 28–30), and Jan 1 web launch gate. Added explicit web-vs-Android launch assumption and scope-freeze/change-control conditions.
- 2026-11-10 — Made Cynthia's testing a named P0 ticket with preview materials, parent/instructor test data, pass/bug/change-request triage, and four dated UAT windows. Added the web launch decision gate and refreshed the draft effort range to include UI, UAT coordination, go/no-go, and launch work.
- 2026-11-10 — Reworked the preview sequence so Preview 1 covers the core course/slot/location slice on Dec 4, Preview 2 covers at most one major feature (messaging or manual payments) on Dec 18, and final UAT closes Dec 22. Added a confidence rule tied to the original baseline, staffing, preview dates, and production gates.
- 2026-11-10 — Added a more realistic staged release recommendation to the planning draft: shareable synthetic-data teacher demo Dec 11, closed teacher beta Jan 11–22, and broader web launch Feb 1. Kept Jan 1 as the original target but marked it unsuitable for a first-time public rollout; documented that full feature scope may push broad release into March or later.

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

- 2026-11-10 — Added 19 `[DRAFT]` planning cards with acceptance criteria, estimates, Cynthia review/UAT steps, and proposed dates to the Swim App – Wavefront Trello board; created an editable five-slide release overview PowerPoint for the demo/beta/web-launch recommendation. Cards remain unapproved pending reconciliation with the original timeline. PowerPoint package and layout validation passed.

## 2026-11-20 — Login layout stability

- Reserved shared grid space for Parent/Instructor header and account prompt copy to prevent role switching from shifting the centered login cards. Removed the small SplashPass label above the heading.
- Verified the login screen in the browser at desktop and 375px mobile widths: form card height and top position remain identical across roles. Build succeeded; lint completed with existing warnings elsewhere.

- 2026-11-20 — Moved Forgot password inside the login card below the sign-in button. Verified placement in the browser; `npm run build` succeeded.

## 2026-11-20 — Today loading follows request completion

- Parent Today now waits for swimmers and their lesson/BUDS outlook before showing metrics, filters, lessons or empty states. Outlook completion is tied to the swimmer data it belongs to; failures end loading with an error.
- Instructor Today waits for classes and the selected day’s agenda before displaying its summary. Obsolete agenda responses are ignored after day changes or unmount.
- Verified actual page components in a temporary browser fixture with manually completed requests: parent stays loading after swimmers resolve, renders after outlook resolves, and shows outlook errors; instructor waits for both agenda and classes, returns to loading on day changes, and displays failed-request errors. `npm run build` succeeded; lint completed with existing warnings. No production data was changed.

## 2026-11-20 — Rename Classes to Courses

- Renamed course screens, components, hooks, types, filenames, domain fields, navigation builders and query parameters across the application. Updated parent/instructor navigation, invitations and enrollment, public listings, form labels, PDFs and local/server reminder copy. CSS class names and installed notification identifiers retain their technical meanings.
- Added canonical course routes and redirects for old class URLs/query parameters, including nested Back links. API adapters map existing database fields and enrollment/public-page RPC payloads to course domain fields. Existing Supabase tables, columns, RPC names and migration files remain intact; no schema migration is required.
- Updated active setup, design, feature-checklist and code-map documentation and recorded the terminology decision. Existing planning drafts and historical log entries remain historical records.
- Verification: `npm run build` succeeded; `npm run lint` completed with existing warnings. Temporary checks verified 27 navigation, legacy-link, error-copy and API-adapter assertions and compared database query contracts across 28 API/Edge Function files with no changes. Browser fixtures loaded instructor course list/create/roster/share and parent course list/detail/invite enrollment with sample data, checked old-link redirects and a 390px mobile layout, and reported no console errors. No live records were changed. Web/Edge Function deployment and Android device verification remain separate release steps.

## 2026-11-20 — Courses contain sessions

- Audited individual-meeting references and standardized Session/Sessions across parent/instructor Today screens, schedule/session-time pages, creation/editing, enrollment, check-ins, public listings, exports, reminders and attendance copy. Course remains the offering used for enrollment, join codes and course settings; the instructor Today summary now labels its meeting count Sessions.
- Renamed session-related domain identifiers, timing fields, report types and alarm helpers/files. Existing slot URLs, schema identifiers and installed notification identifiers remain compatible.
- Added presentation normalization for legacy BUDS lesson wording and normalized fitness recognition, question deduplication and report grouping so old snapshots still work. Stored question/answer snapshots are not rewritten.
- Updated active terminology guidance and the dated decision. `npm run build` succeeded; `npm run lint` completed with existing warnings. Temporary checks verified 14 session/BUDS compatibility assertions plus the prior 27 course/navigation/API assertions; static comparison across 28 API/Edge Function files found unchanged database query contracts. Browser sample-data fixtures verified parent/instructor Today, course schedule and individual session pages, including 390px mobile Today, with no console errors. Production/device rollout remains pending.

## 2026-11-20 — Today card navigation

- Made the Today swimmer avatar a keyboard-accessible profile button and the full session-time preview a button opening the selected swimmer’s course details/schedule. Kept the existing swimmer-name profile action and course-name action. Added clear accessible labels and focus feedback; cards without navigation callbacks retain plain display elements.
- `npm run build` succeeded; lint completed with existing warnings. Browser fixtures clicked avatar and name to the correct swimmer profile, returned with browser Back, and clicked the time preview to the corresponding swimmer/course page. Verified the rendered Today layout.

## 2026-11-20 — Remove parent Leave course flow

- Removed the enrollment/Leave course section and spot-forfeiture warning from parent course details, plus Leave course and its confirmation from the swimmer’s Courses & schedule tab. Removed the unused parent enrollment deletion API helper and associated state/handlers. Preserved copy/payment error display after removing the enrollment section.
- Updated active feature/map documentation and recorded the decision. `npm run build` succeeded; lint completed with existing warnings. Browser fixtures loaded both parent views and confirmed zero Leave course buttons or forfeiture warnings. No existing enrollments or database policies were changed.

## 2026-11-20 — Embed health notes in swimmer profile card

- Moved parent swimmer Health notes into the main identity card. Added an embedded variant to the shared HealthNotesCard with a divider instead of a separate bordered card; retained note highlighting, empty guidance and Edit navigation. Default shared-card presentation remains available elsewhere.
- `npm run build` succeeded; lint completed with existing warnings. Loaded the user’s actual swimmer page and verified the note section is nested in the identity card, with the note and Edit control visible.

## 2026-11-20 — Simplify student details headings

- Changed the parent swimmer page shell title to Student details, removed the duplicate name beside Back, and promoted the profile-card name to the page h1. Back and Edit profile remain at opposite ends of the action row.
- `npm run build` succeeded. Verified the user’s actual page in the browser: Student details appears in the header and the name appears once in the profile card.

## 2026-11-20 — Clarify parent swimmer course cards

- Replaced the ambiguous course/form-chip block with an enrolled-course card: status, coach, labeled session time and pool, guidance when time is unassigned, Forms & check-ins rows with explicit Sign/Signed states and a count awaiting signature, plus a View course footer. Signed rows are informational; unsigned rows retain questionnaire navigation. Course links preserve the Courses tab as the return destination.
- `npm run build` succeeded; lint completed with existing warnings. Verified the user’s actual course/forms, clicked View course and returned to the Courses tab, and inspected 390px mobile and the existing viewport. Long titles wrap and all course/form actions remain visible.

## 2026-11-20 — Remove parent activity filter

- Hid the All/Photos/Notes selector on the parent swimmer timeline and ensured all logs display. Added an optional filter-display prop to the shared timeline; instructor views retain their default filtering behavior.
- `npm run build` succeeded. Verified the user’s Activity & photos screen has zero Filter activity controls and still renders the progress note, photo and cheer state.

## 2026-11-20 — Separate schedules, forms and waivers

- Removed forms/check-ins from parent swimmer course cards so Courses & schedule focuses on enrollment, coach, pool, session time and course navigation. Renamed Waivers to Forms & waivers while retaining the existing `?tab=waivers` URL.
- Added pending non-daily course forms grouped by course, signed documents grouped by stable course ID with signature dates, and a separate daily BUDS section linking to Today with check-in history. Extended signed-history API mapping with the existing database course ID; no schema change. Updated the three tabs to a responsive segmented control so all labels fit on phones.
- `npm run build` succeeded; lint completed with existing warnings. Verified both tabs on the user’s actual page, pending/signed separation, opening the pending questionnaire and browser Back, the empty daily-history state, no forms on course cards, and mobile layout without horizontal overflow. Browser console had no errors. No form was signed and no stored data changed.

## 2026-11-20 — Parent signed-document and BUDS download history

- Added parent PDF download actions reusing the existing signed-submission exporter for saved course forms and daily BUDS. Kept parent RLS and checked that a fetched submission belongs to the displayed swimmer; added busy, error and completion feedback.
- Reworked the archive into a dedicated Document history component with signing-month groups, individual dates/type/course context, ten entries at a time and Load older records. History API paginates in stable signing-date/ID order beyond the default response limit, with a missing-session-column fallback that does not swallow access errors. No existing form data or schema changed.
- `npm run build` succeeded; lint completed with existing warnings. Downloaded the real parent signed form and a sample daily BUDS PDF through the browser, rendered and visually inspected both layouts (including the BUDS signature page). Browser fixtures verified 10→12 older entries and the oldest entry’s correct submission ID. Temporary API checks verified 1,101 retrieved records, stable page ordering, legacy-column compatibility and permission errors without fallback. The actual swimmer currently has one saved historical submission, dated Oct 13, 2026.

## 2026-11-20 — Edit health notes through Edit profile

- Removed the Health notes Edit shortcut from the parent swimmer card and directed its empty-state guidance to Edit profile. The profile editor already contains the notes field.
- `npm run build` succeeded. Verified the actual parent page: notes remain visible, the separate Edit action is absent, and Edit profile remains available.

## 2026-11-20 — Move document history to its own screen

- Added a dedicated parent `/swimmers/:childId/documents` route. Forms & waivers now links to the separate screen; the full dated archive and PDF actions render there, with a Student details back link.
- Removed history fetching from the profile tab so it loads only when parents open the dedicated view. Updated the feature checklist and project status. Left `docs/CODEBASE_MAP.md` unchanged per user instruction.
- `npm run build` succeeded. Verified the dedicated route in the browser with two saved records across separate months and the individual PDF download controls visible.

## 2026-11-20 — Simplify parent swimmer cards

- Removed the course previews and the bottom Progress, health notes & forms action from `/swimmers`. Each full swimmer card now opens Student details; enrollment remains available from the page-level action. Updated the feature checklist and project status.
- Per user preference, skipped browser verification. `npm run build` succeeded.

- 2026-11-20 — Improved instructor Today session card hierarchy: course title first, compact session status, grouped time/duration, plain pool metadata, separated deck-check section, amber medical/form note chips, and a quiet forms summary with Open deck. Browser-verified real component fixtures at wide and 320px card widths and checked the deck callback. Lint completed with existing warnings and no errors. Build attempted; blocked by existing InstructorFormsPage.tsx:39 using unsupported activeTab="forms". Temporary preview files removed.

- 2026-11-20 — Kept instructor Today mounted during agenda requests: loading/errors now live in the pool agenda section, the date picker remains usable, hero totals show dashes until ready, and the daily prompt cannot open a stale session while loading. Verified pending, empty, failed and recovered date requests in the real screen with temporary browser fixtures; removed the fixtures afterward. Production build succeeded; lint completed with existing warnings and no errors.

- 2026-11-20 — Removed instructor Swimmers Missing/Issues/Completed filters and the enrollment-to-form-status mapping: the API returns active enrollment links, not form/check-in status, so Completed was misleading and Issues unreachable. Kept search, clarified its swimmer/parent/course scope and updated the empty-search reset copy. Production build succeeded. Visual checking left to the user as requested.

- 2026-11-20 — Clarified parent enrollment hierarchy: profile entry shows the preselected swimmer in a compact Enrolling swimmer summary with Change; shared selection comes first with compact Existing/New controls and a visible selected check. Added a Find the course section with code guidance, reduced the shared code input height/radius, simplified the confirmed course banner title, and made the enrollment action rectangular. Removed duplicate first-child instructions. Build succeeded; targeted lint completed with existing warnings and no errors. Visual review left to the user per their request.

- 2026-11-20 — Added family course suggestions to parent enrollment using other children’s active enrollments, deduplicated by course and excluding the selected swimmer’s active/pending enrollments. Each suggestion names the enrolled children and shows instructor/schedule context. Selecting a suggestion reads its invite code through the existing parent API and opens normal course review before confirmation; code entry remains available. Build succeeded; targeted lint completed with existing warnings and no errors. Visual review left to the user as requested.

- 2026-11-20 — Moved Parent Today’s Add child (+) action outside the swimmer filter scroller so it stays visible on mobile; swimmer names scroll in the remaining width. Increased its touch target to 40px and added a visible keyboard focus outline. Production build succeeded; visual review left to the user as requested.

- 2026-11-20 — Aligned instructor agenda session cards with parent CourseOverviewCard styling: stable course-accent wave header and compact timing badge, inset session/pool details with secondary duration, Swimmers/count section with avatar/name rows and explicit medical/form notes, and retained the quiet forms/Open deck footer. Evening and other shift banners unchanged per user request. Production build succeeded; targeted lint reported no warnings or errors. Visual review left to the user as requested.

- 2026-11-20 — Refined instructor session cards toward the parent course reference with more breathing room above schedule/pool details, season dates when available, and a simple enrolled count. Swimmers now appear as wrapping compact badges with 32px initials avatars and optional session times; removed visible Medical note text while retaining the medical icon/tooltip, and kept form alerts visible. Evening banner unchanged. Production build and targeted lint succeeded. Visual review left to the user as requested.

- 2026-11-20 — Refined shared parent/instructor page navigation: compact single-row back/title hierarchy, 44px circular chevron back control with keyboard focus treatment, 20/24px wrapping titles, and content-aligned heading widths including wide instructor screens. Removed the decorative gradient stripe and separate back row. Updated the design guide’s stale PageTopBar pattern. Production build and targeted lint succeeded. Visual review left to the user as requested.

- 2026-11-20 — Clarified instructor agenda cards as session previews and gateways to roster work: Current/Next session context, more prominent session time, and a full-width Open session roster footer explaining “Mark attendance and review BUDS check-ins.” Kept the whole card clickable, moved forms status into the secondary summary, and removed course season dates to focus on the selected session. Shift banners unchanged. Production build and targeted lint succeeded. Visual review left to the user as requested.

- 2026-11-20 — Condensed instructor agenda session cards into quick roster entry points: retained course-color/status header, made time prominent with plain pool metadata, removed redundant session labels/inset panels/duration and large footer treatment, combined swimmer/form counts, and limited swimmer previews to two compact avatar badges plus a remaining count. Kept the whole card clickable with Open roster and Attendance · BUDS review in a small footer. Shift banners unchanged. Production build and targeted lint succeeded; visual review left to the user as requested.

- 2026-11-20 — Removed the instructor agenda session card’s hover translation so it stays stationary while retaining hover color/shadow feedback. Visual review left to the user as requested.

- 2026-11-20 — Improved session roster swimmer cards: existing health notes now remain visible in a labelled amber block instead of a collapsible toggle; Log progress is the first, filled teal action with a 44px target and full width on mobile. Signed form and Call parent remain secondary with 44px targets; attendance controls retain their behavior. Updated the design guide to match. Production build and targeted lint succeeded; visual review left to the user as requested.

- 2026-11-20 — Made shared parent/instructor Activity & photos posts smaller: capped timeline width at 576px, reduced card padding and vertical gaps, shrank author icons/headings, capped single photos at 320px, and used compact two-column multi-photo galleries. All note text, photos and role-specific actions remain available. Updated the design guide. Production build and targeted lint succeeded; visual review left to the user as requested.

- 2026-11-20 — Audited parent/instructor route builders, guards, dispatch, public/auth links and back flows. Fixed trailing-slash normalization and invalid time-slot guards; moved legacy course slots/share/manage redirects out of render and preserved query context. Back now uses tracked app history depth, role/invite corrections replace entries, and enrollment query cleanup preserves history state. Course submissions return to Forms; form cancel/save returns to its source; created swimmer profiles replace the completed creation form. Parent profile tabs preserve their return origin without stacking tab history. Corrected shell titles for deck/progress/student tabs/add-swimmer/BUDS, matched submission navigation tabs to their origin, and renamed enrollment completion action to Done. Verified 81 temporary navigation assertions across 41 private route examples, public/password paths, legacy/back links, role correction and mocked browser history. Production build succeeded; lint completed with existing warnings and no errors. No live authenticated/data-access walkthrough performed; manual UI review remains with the user.

- 2026-11-20: Added shared liquid-glass navigation/title bars to parent and instructor shells, including mobile navigation, reflective back/selected-tab controls, and reduced-transparency/unsupported-browser fallbacks. Verified the live parent Student details screen in Chrome; build and lint succeeded.

- 2026-11-20: Refined glass styling using the supplied button markup as inspiration: rounded title capsule, inset 44px back control, circular reflected highlights and stronger beveled edges. Visually verified the live Account screen; build and lint completed (existing lint warnings remain).

- 2026-11-20: Restored the original plain 32px back button at user request; retained the glass title container. Supersedes the inset 44px glass back-button treatment above. Verified live Courses screen; build blocked by unrelated unused declarations in ProgressTimeline.tsx.

- 2026-11-20: Separated the original back-arrow button from the glass title capsule at user request. Verified live Swimmers screen; npm run build succeeded.

- 2026-11-20: Limited liquid glass to the full-width sticky title/back header per user clarification, superseding the capsule/control treatments above. Restored original title, back-button spacing, desktop navigation, selected tabs and mobile navigation; removed unused glass control styles. Verified live Today screen; build succeeded.

- 2026-11-20: Removed shadows from desktop/mobile navigation bars and the glass title header for a less intrusive appearance. Verified live Today screen; build succeeded.

- 2026-11-21: Audited parent signup/enrollment, instructor course creation and daily BUDS. Preserved password spaces through signup, sign-in and password changes; rejected blank signup names; preserved invite links on transient lookup failures, gated enrollment on swimmer loading, and added a forms handoff. Course creation now validates timezone and prevents duplicate submission. BUDS uses the scheduled session time, supports same-day updates with a fresh signature after answer edits, validates answers consistently, and preserves review navigation. Isolated browser fixtures and targeted logic checks were previously used; build succeeds. Real browser checks remain for the user.
- 2026-11-21: Restored the existing project log after detecting it had been replaced with a duplicate of the agent guide in the working tree. Kept the original history and appended the current flow audit entry.
