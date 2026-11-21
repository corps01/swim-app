# SplashPass

Parent enrollment for swim courses: Supabase auth, child profiles, and instructor linking.

> **For coding agents:** start at [AGENTS.md](AGENTS.md) — rules, project card, and where to look. This README covers local setup only.

## Stack

- React + TypeScript + Vite + Tailwind CSS
- Supabase Auth + Postgres (`profiles`, `children`, `parent_child_relationships`, `child_instructor_relationships`)

## Local development

```bash
cp .env.example .env
# Add your Supabase URL and anon key (project URL only, not /rest/v1)
npm install
npm run dev
```

In **Supabase → SQL Editor**, follow the [migration run order](docs/sql/README.md). Step-by-step: [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). Without those policies and grants, sign-in can succeed in Auth but the app cannot load `profiles`, so you stay on the login screen.

If you already confirmed email before running that SQL, sign in again after running the script. For a user missing a profile row, insert one in SQL (replace the user id from **Authentication → Users**):

```sql
insert into public.profiles (id, role, full_name)
values ('<auth-user-uuid>', 'parent', 'Your Name')
on conflict (id) do nothing;
```

## Auth & data hooks

| File | Purpose |
|------|---------|
| `src/lib/env.ts` | Validates `SUPABASE_*` env vars |
| `src/lib/supabase.ts` | Supabase client singleton |
| `src/hooks/useAuth.ts` | Session + sign-in/up/out against Supabase Auth |
| `src/hooks/useParentSwimmers.ts` | Loads enrolled children for the signed-in parent |
| `src/hooks/useEnrollment.ts` | Submits enrollment with loading/error state |
| `src/lib/api/enrollment.ts` | Submits atomic enrollment and slot claims |
| `src/lib/api/profile.ts` | Manages profiles and instructor payment methods |

Parent sign-up creates a `profiles` row with `role = parent`. Enrolment is by **6-character course code** (`?invite=CODE`, uppercased by `parentEnrollPath`); a time-slot invite adds `&slot=HHMM` and uses the atomic enrollment flow described in the [SQL guide](docs/sql/README.md).

Product requirements: [docs/SWIM_FORM_REQUIREMENTS.md](docs/SWIM_FORM_REQUIREMENTS.md)

The app calls these **courses** in code and UI. Canonical URLs use `/courses` and `/instructor/courses`; saved `/classes` links and `classId` parameters redirect to their course equivalents. Existing Supabase `classes` / `class_*` tables, columns and RPCs remain the storage contract and are translated inside `src/lib/api/`. No database migration is required for this rename.

A **course** is the enrolled offering; its individual scheduled meetings are **sessions**. Session wording is used for meeting times, attendance, daily check-ins, reminders and exports.
