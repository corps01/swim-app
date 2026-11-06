# DECISIONS — why it is like this

One entry per decision that someone will later ask "why on earth…" about. Not a changelog (that is [LOG.md](LOG.md)) and not a spec.

**Format:** date · the decision · the *why* · what it rules out.

**Rules for this file**
- A decision that gets reversed keeps its line. Add `**Superseded 2026-11-04 by:** …` underneath. The old question is never "what is the rule", it is "why did we stop doing X" — that needs the corpse.
- Status and open tasks do **not** live here; those are rewritten in place in `AGENTS.md`.
- Only `user decided` lines are binding. Anything marked `[inferred]` was reconstructed by an agent from code/docs and has not been confirmed — correct or delete it.

---

## 2026-11-05 — External checkout links are the payment scope

**User decided:** instructors provide external checkout links; provider account connections and transaction tracking are not launch requirements.

**Why:** the intended flow is for parents to open the instructor's checkout destination. Connecting payment accounts would add provider authorization, ownership validation and disconnect behavior. Tracking payment status would also require provider callbacks, transaction records, receipts, refunds and reconciliation.

**Rules out:** claiming that SplashPass verifies payment ownership or completion. Payment settings can store and validate links, and parent class details can open them.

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

1. Why is `progress-photos` a **public** bucket? It is the one place a parent's photo is fetchable by URL. Was that a deliberate trade for simple `<img>` tags, or has it just never been revisited?
2. Two time zones coexist by design (pool zone for sessions/BUDS, device zone for agenda and class-creation defaults). Was "device zone when creating a class" intended, or fallout — editing a class while travelling overwrites the pool zone?
3. `docs/sql/` has duplicate numbers (`12-class-pricing`/`12-class-slots`, `13-*`). Was the numbering ever load-bearing for deploys, or is it documentation only? Determines whether they get renumbered or just annotated.
4. `docs/PROJECT_CONTEXT.md` describes "Today's foundation scope" as auth UI + four models — three weeks out of date. Keep it as the original product intent, or fold it into `CODEBASE_MAP.md` and delete?
