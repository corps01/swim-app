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

- 2026-11-23: Created `output/pdf/splashpass-overview.pdf` and editable HTML with a broader lesson-based program description and five objectives, including planned white labeling. Applied app CSS colors, typography and rounded cards; verified the rendered one-page PDF.

- 2026-11-23: Revised the overview PDF and HTML objectives around customer benefits, replacing internal expansion goals with easier participation and visible progress. Regenerated and visually reviewed the one-page PDF.

- 2026-11-24: Began `Ticket drafts.md` with two white-labeling requirements dictated by the user: configurable business identity/colors/student terminology and branded downloadable PDFs. Trello card creation is deferred until the list is agreed. All 45 open cards on Swim App – Wavefront were archived at the user's request; the board was verified empty.
- 2026-11-24: Added “Mejorar lectura de los cursos” as a separate second ticket in `Ticket drafts.md`; its two requirements await clarification.
- 2026-11-24: Drafted the course-editing ticket requirements in Spanish: accessible editing, days first, schedule/capacity validation, and session durations from 5 to 60 minutes in five-minute increments. Simultaneous-student capacity calculation remains to clarify.
- 2026-11-24: User corrected the course-editing ticket language to English and clarified sessions are usually one-on-one. Updated the draft to validate capacity against one-on-one session slots; this supersedes the Spanish wording and pending simultaneous-capacity question above.
- 2026-11-24: Added a third ticket for parent slot previews before course enrollment, with a suggested slot-details requirement and the user's requested third point to explore a calendar view.
- 2026-11-24: Added “Improve / validate the notification system” as the fourth draft ticket, covering notification logs and distinct teacher/parent notifications; detailed requirements remain open.
- 2026-11-24: Added a fifth draft ticket to make existing PDF download actions easier to find for parents and teachers.
- 2026-11-24: Added a sixth draft ticket for a payment/finance feature informed by other platforms and PayPal/Square integration research. Integration implementation is not decided; the existing external-payment/manual-tracking direction remains unchanged.
- 2026-11-24: Added a seventh draft ticket for a teacher calendar overview and session roster access, separate from parent availability previews. Meaning of “seasons” remains to clarify.
- 2026-11-24: Added an eighth draft ticket for Android/iOS verification of notifications, camera/picture-taking, external payment links, signing, signed PDFs and PDF downloads. This records planned checks, not verification results.
- 2026-11-24: Added a ninth draft ticket for defining a marketing plan and aligning available client content, responsibilities and scope, using concise client-facing wording.
- 2026-11-24: Added a tenth draft ticket for an application maintenance plan covering ongoing needs, client expectations, support availability, scope and pricing.
- 2026-11-24: Added an eleventh draft ticket for creating a user manual; its description explicitly records that scope and requirements must be discussed with Cynthia.
- 2026-11-24: Added the twelfth and final dictated ticket for competitor feature/advantage research and assessment of potential SplashPass adaptations. Draft collection is complete; Trello creation has not yet occurred.
- 2026-11-24: Converted draft requirements to Markdown checkboxes and uploaded all twelve cards to Swim App – Wavefront's To-do list with native Requirements checklists where requirements are defined. The user-manual card retains its Cynthia-discussion description. Renamed workflow columns to Work in progress and Cynthia review, retained To-do and Done, and archived empty Import links/To Present lists.
- 2026-11-24: Created `Three phase plan through January 1.md` for user review, grouping the twelve ticket topics into Nov 24–Dec 6, Dec 7–20 and Dec 21–Jan 1 phases. Payment implementation remains conditional on research/scope; Jan 1 is a review checkpoint, not a launch commitment. PDF conversion waits for user review. Restored Documents and Import links columns at the user's request; Import links shows four restored reference cards.

- 2026-11-24: Simplified the three-phase plan to dated ticket lists and one payment-scope note at the user’s request. Retained all twelve ticket topics; PDF conversion remains pending review.

- 2026-11-24: Generated `output/pdf/splashpass-three-phase-plan.pdf` and editable HTML from the approved simplified plan, using Plus Jakarta Sans and app teal/surface tokens. Rendered and visually verified the one-page A4 PDF.

- 2026-11-24: Added a matching payment-schedule page to the plan PDF/HTML and Markdown: $1,800 total, $750 received, $1,050 remaining split $375/$375/$300 across phases. Payment timing remains to confirm. Verified two-page output and visually reviewed the payment page.
- 2026-11-30: Implemented per-instructor white labeling behind `docs/sql/23-instructor-branding.sql`: business name, private logo upload, singular/plural student terminology, authenticated shell and post-login splash branding, parent-linked instructor branding, and business identity/logo/terminology in BUDS and signed-form PDFs. Colors remain deferred. `npm run build` and `npm run lint` completed; browser verification was intentionally left to the user.
- 2026-11-30: Added a White-labeling link to instructor Settings → General and routed newly created instructors to the branding page after signup or their first confirmed sign-in. `npm run build` completed; browser verification remains for the user.
- 2026-11-30: Promoted Edit course into a visible action on instructor course cards and the Course details header, using the existing canonical edit route. `npm run build` completed; browser verification remains for the user.
- 2026-11-30: Reordered the shared course form into Course details, Schedule, Location, Enrollment and Payment sections; schedule fields now read name, days, times, session length and season dates before the supporting settings. Renamed the edit screen and save action for clarity. `npm run build` and `npm run lint` completed; browser verification remains for the user.
- 2026-11-30: Added shared course schedule validation for positive whole-number capacity and one-on-one slot limits. Create and edit now reject capacity above the generated slot count, while the form displays the available count and clearer slot-preview wording. `npm run build` and `npm run lint` completed with existing warnings; browser verification remains for the user.
- 2026-12-03: Added demo-only payment-center UI for instructor and parent flows with fixture data: Stripe Connect, PayPal and Square connection cards, course payment plans, balances, reminders, receipts, reports, provider selection and demo checkout feedback. Added role-protected `/instructor/payments` and `/payments` routes plus a development-only `/demo/payments/parent` walkthrough route. `npm run build` passed; `npm run lint` exited 0 with existing React/compiler warnings. Browser-verified both payment centers at mobile width; real provider authorization, capture and webhooks remain unimplemented.
- 2026-12-03: Added the instructor payment reports workspace at `/instructor/payments/reports`, modeled on the reference report: date/provider/course/type/status filters, structured family/swimmer rows, provider transaction IDs, status badges, gross/fee/refund/net summaries, inline transaction details, separate fee and refund sections, and demo print/CSV actions. `npm run build` passed; `npm run lint` exited 0 with existing React/compiler warnings. Live provider synchronization remains unimplemented.
- 2026-12-03: Added the instructor `/instructor/payments/settings` demo workspace based on the second reference: per-session lesson fee rules, course deposits, weekly fee accrual day, upcoming charge preview, sibling discounts, customer payment methods, prepaid packages, and gift certificates. Added a Billing settings entry point from Payment center; all controls remain demo state until payment persistence is implemented.
- 2026-12-03: Implemented adaptive role navigation: Payments is a first-class fifth destination on mobile for instructors and parents, payment sub-pages retain the active Payments state, large screens use a persistent sidebar, medium screens retain the compact top navigation, and shell spacing accounts for the safe-area inset. Back/profile controls now meet 44px touch sizing, and duplicate provider-link access was consolidated under Billing settings.
- 2026-12-03: Tightened the payment model around Courses: the existing Course create/edit Payment section owns the per-session price and family-facing payment notes, while Payment Center now presents course-linked pricing and balances rather than creating standalone plans. Provider toggles and account-wide billing settings remain local demo state behind a provider-neutral store for future Stripe, PayPal, Square, or Supabase adapters.
- 2026-12-03: Reframed the payment UI around the approved provider-integration direction. Added instructor provider setup and hosted-checkout lifecycle previews, parent provider handoff and waiting-for-confirmation states, and provider-oriented report/status language for PayPal and Square. Removed fake editable billing rules from settings and kept Course pricing/payment notes on Course edit. This is UI-only: no OAuth, hosted checkout, capture, webhook, reconciliation, receipt storage, or provider verification is connected.
- 2026-12-03: Recorded the user's payment-scope reversal in `docs/DECISIONS.md`, `TODO.md`, `docs/SPLASHPASS_MODULE_TODOS.md`, and `docs/SPLASHPASS_GAP_ANALYSIS.md`: UI first, then hosted PayPal/Square checkout with provider authorization and signed webhooks; direct card handling, provider passwords, autopay, and broader reconciliation remain excluded or separately gated.
- 2026-12-03: Added instructor student-focused payment reports. Payment Center now loads linked students from the instructor roster and opens a real URL-scoped report with student, Course, provider event, fee, refund, and empty-state context. Browser verification covered a student with no events and a fixture student with a confirmed PayPal event; `npm run build`, `npm run lint`, and `git diff --check` completed.
- 2026-12-03: Audited the focused student payment report against the Apple design skill and local screen principles. Reworked the hierarchy so the selected student/course context leads, provider-status meaning is explicit, at-a-glance totals precede refinements, and empty states offer a clear return path. Preserved the all-students report mode and ensured URL-provided course names remain available in the course filter.
- 2026-12-03: Replaced the loose Payment Center course summary with an active-courses workspace backed by the instructor’s real course and swimmer data. Desktop shows a responsive table; mobile shows stacked course cards with price per session, enrollment, season, payment setup status, and direct Edit pricing actions that return to Payment Center.
- 2026-12-03: Fixed Course edit payment hydration so saved numeric prices returned as numbers or numeric strings are displayed, including zero values. Added a clear Saved course price / Not set yet hint; browser verification showed a saved course displaying `750` in the field.
- 2026-12-03: Redesigned the shared Course create/edit form using the Apple design skill: grouped inputs into distinct Course details, Schedule, Location, Enrollment and Course payment cards; added consistent touch sizing, contextual guidance, dynamic capacity feedback, currency-aware price presentation, and an inline family-facing payment summary. Browser-verified the mobile edit flow with a saved `$750` course price.
- 2026-12-03: Completed a white-label terminology and visual audit across authenticated, public, enrollment, health-check, notification, PDF, payment-demo and launch surfaces. Replaced visible swim-specific icons, wave decorations, swimmer/coach/pool/deck/lesson wording and swim-themed demo fixtures with neutral business, student, instructor, location, session and activity language. Kept legacy database fields and compatibility routes unchanged, verified `npm run build` and `npm run lint` (existing warnings only), and visually checked the local login screen with the neutral building icon.
- 2026-12-03: Removed the instructor Payment center hero-level `Manage course pricing` button because it was too narrow for the page context. Pricing remains available from each active course row; reports and Billing settings remain in the lower review section. `npm run build` and `npm run lint` completed, and the rendered payment page was browser-verified without the hero action.
- 2026-12-03: Started the prototype-app reference map from the supplied home-screen screenshot. Preserved the original image at `docs/reference/prototype-app/home-screen.png` and documented the observed Daily Details navigation, schedule, student, payment and communication features in `docs/reference/prototype-app-map.md`; further behavior remains to verify from additional screenshots.
- 2026-12-03: Expanded the prototype-app map with a feature-capture standard covering navigation, actions, data, permissions, states, communications, payments, scheduling, reporting, printing, responsive behavior, terminology and open questions for each future reference screen.
- 2026-12-03: Preserved a second supplied prototype screenshot at `docs/reference/prototype-app/home-screen-communication-actions.png` and expanded the map to document the Daily Details home-screen communication actions (`Send Email`, `Send Invoice`, `Send Text Message`) while leaving recipient and send-flow behavior explicitly unconfirmed.
- 2026-12-03: Preserved the supplied calendar screenshot at `docs/reference/prototype-app/calendar-date-switcher.png` and documented the scrollable month grids and clickable date links used to switch the Daily Details day, with transition behavior and date-availability rules still to verify.
- 2026-12-03: Preserved `Printable - Week of Feb 02, 2026.pdf` as `docs/reference/prototype-app/printable-week-of-feb-02-2026.pdf`, visually reviewed both pages, and documented the Printable workflow. The map records user-confirmed weekly/monthly/other report scopes while using the PDF as direct evidence for the two-page weekly schedule, student/contact, balance and availability format.
- 2026-12-03: Preserved the supplied Schedule Viewer menu at `docs/reference/prototype-app/schedule-viewer-menu.png` and added its seven visible destinations to the prototype navigation map: Weekly Details, Daily Details, At-A-Glance, Entire Schedule, Permissions, Diagnose Issues and Session Start Dates.
- 2026-12-03: Preserved the supplied Weekly Details screenshot at `docs/reference/prototype-app/weekly-details-view.png` and documented its week-level schedule matrix, ten-minute availability rows, per-day condition checks, student assignment, bulk communications, and Expand Lessons / Contract Lessons operations; exact mutation scope remains to verify.
- 2026-12-03: Preserved the Weekly Details action-bar close-up at `docs/reference/prototype-app/weekly-details-actions.png` and confirmed the visual grouping of three communication actions above the two week-wide lesson-timing actions.
- 2026-12-03: Added a durable structured evidence index and record format to `docs/reference/prototype-app-map.md`, assigning stable IDs to all seven current prototype references and defining the fields future screenshots, PDFs and demonstrated flows must capture.
- 2026-12-03: Preserved the Students view at `docs/reference/prototype-app/students-view.png`, added stable ID `STUDENTS-01`, and documented student/account records, contact and notification data, sibling and archive actions, bulk communication/payment/account operations, mailing labels, and unformatted data export. Row colors and abbreviated notification states remain unconfirmed.
- 2026-12-03: Preserved the Account Details view at `docs/reference/prototype-app/account-details-view.png`, added stable ID `ACCOUNT-DETAILS-01`, and documented account summaries, linked students, per-student lesson fees, automatic invoicing, payments/credits/charges, schedules, forms, portal access, and prior-year summaries.
- 2026-12-03: Preserved a clearer student-context capture of the same Account Details screen at `docs/reference/prototype-app/account-details-student-context.png`, added stable ID `ACCOUNT-DETAILS-02`, and linked it to the existing account-level record. The separate Student Info profile remains unobserved.
- 2026-12-03: Recorded an emerging product-orientation insight in `docs/reference/prototype-app-map.md`: the supplied prototype appears management/administration-centered, with strong account, payment, scheduling, contact, reporting and bulk-operation workflows; teaching/progress capabilities have not yet appeared prominently in the captured evidence and remain an investigation area.
- 2026-12-03: Refined the prototype scope interpretation with the user's assessment: the reviewed app is likely focused on money, scheduling, location, accounts, forms, communications, and operational reporting, with student evaluation and instructional progress tracking outside its apparent scope.
- 2026-12-03: Added a `Reference baseline for future TODOs` to `docs/reference/prototype-app-map.md`, organizing the prototype's management capabilities, likely out-of-scope teaching features, and a rule for converting observations into deliberate TODO categories.
- 2026-12-03: Preserved the Settings menu at `docs/reference/prototype-app/settings-menu.png`, added stable ID `SETTINGS-MENU-01`, and documented its nine administrative destinations: Locations, Lesson Types, Fees/Payments, Customer Pages, Emails/Invoices, Text Messages, Forms, Clean Up & Reset, and Your Account.
- 2026-12-03: Preserved the detailed Fees/Payments settings page at `docs/reference/prototype-app/fees-payments-settings.png`, added stable ID `SETTINGS-FEES-01`, and documented lesson pricing, deposits, weekly accrual, upcoming fees, sibling registration/discounts, payment providers and methods, autopay, handling fees, signup payments, packages, and gift certificates.
- 2026-12-03: Preserved the Emails/Invoices settings page at `docs/reference/prototype-app/emails-invoices-settings.png`, added stable ID `SETTINGS-EMAILS-01`, and documented sender identity, administrator notification triggers, email branding, timing/time zones, automatic/manual invoice and form messages, signup/reminder workflows, canned emails, and attachments. Text Messages settings remain to capture.
- 2026-12-03: Preserved the Your Account settings page at `docs/reference/prototype-app/your-account-settings.png`, added stable ID `SETTINGS-ACCOUNT-01`, and documented password reset, account balance/payment access, future-payment authorization, and staff-form records. The screenshot does not show profile-image configuration.
- 2026-12-03: Preserved the Reports and Support menus at `docs/reference/prototype-app/reports-menu.png` and `docs/reference/prototype-app/support-menu.png`, added stable IDs `REPORTS-MENU-01` and `SUPPORT-MENU-01`, and documented their nine reporting/operations destinations and seven help/feedback destinations, including the shared Diagnose Issues entry.
- 2026-12-03: Preserved the Lesson/Student Reports dashboard at `docs/reference/prototype-app/lesson-student-reports.png`, added stable ID `LESSON-STUDENT-REPORTS-01`, and documented its date-ranged summary cards, print/export/annual-comparison controls, full report variants, attendance breakdown options, financial summaries, and lesson utilization charts.
- 2026-12-03: Preserved the Forms report at `docs/reference/prototype-app/forms-report.png`, added stable ID `FORMS-REPORT-01`, and documented year/review filters, sorting, review status, PDF/history actions, range selection, individual/ZIP downloads, analyzed summaries, and browser PDF export guidance.
- 2026-12-03: Preserved the individual form review screen at `docs/reference/prototype-app/form-review-view.png`, added stable ID `FORM-REVIEW-01`, and documented the submitted legal document, participant/guardian fields, e-signature/date fields, Submit action, and separate Reviewed checkbox.
- 2026-12-03: Preserved the Activity Log at `docs/reference/prototype-app/activity-log.png`, added stable ID `ACTIVITY-LOG-01`, and documented its chronological audit entries for fee/status changes, added/deleted lesson blocks, student removals, schedule context, and student-impact statements.
- 2026-12-03: Preserved the Text Report screenshot at `docs/reference/prototype-app/text-report-conversation-view.png`, added stable ID `TEXT-REPORT-01`, and documented chronological versus conversation-oriented text history, search, Submit behavior, and the account-level empty state. Live composing/reply behavior remains unconfirmed.
- 2026-12-03: Preserved the Change Schedule Add Lessons wizard at `docs/reference/prototype-app/add-lessons-schedule-wizard.png`, added stable ID `SCHEDULE-ADD-01`, and documented its seven-step recurring schedule creation flow: date/time block, weekdays, interval, lesson permissions, location, session boundary, and Submit.
- 2026-12-03: Added a “Reference app implementation candidates” section to `Ticket drafts.md` from the feature comparison. It records desired public marketing/enrollment, parent portal, payment, scheduling, school operations, communication, and instructor mobile workflow capabilities. Added pointers in `TODO.md` and the project card; no release commitment or payment-scope reversal was made.
- 2026-12-03: Added a clearly labeled reference-app comparison findings subsection to `Ticket drafts.md` for the requested authentication, branding, enrollment, scheduling, payment, communication, location and family-record gaps. These notes are context for prioritization and are not standalone TODO items.
- 2026-12-03: Created `docs/SPLASHPASS_GAP_ANALYSIS.md` and `docs/SPLASHPASS_MODULE_TODOS.md` after auditing the current working tree, code, migrations, backlog, project log, prototype map, and ticket drafts. The analysis separates implemented, partial, relevant, unnecessary, intentional, decision-dependent, and verification-only differences; records per-module plans and a phased roadmap; and updates `TODO.md` and the project status to point to the new planning source.
