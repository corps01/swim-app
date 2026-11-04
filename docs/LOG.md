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

