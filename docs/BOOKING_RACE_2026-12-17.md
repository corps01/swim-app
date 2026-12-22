# Last-place booking verification · December 17, 2026

**No double-booking in seven isolated PostgreSQL scenarios.** A parent request enters review. The first successful instructor approval to lock the course reserves the place. In the waitlist-off cases B won despite A submitting first.

| Competition | Waitlist | Result |
| --- | --- | --- |
| Same time, one Session place | On | A approved, B waiting at position 1 |
| Same time, one Session place | Off | B approved, A declined |
| Different times, one Course place | On | A approved, B waiting at position 1 |
| Different times, one Course place | Off | B approved, A declined |
| Different times, two Course places | On | Both approved |
| B submits while A is being approved | On | A approved, B waitlisted |
| B submits while A is being approved | Off | A approved, B receives “This Session just filled. Choose another time.” No second request persisted. |

## Evidence

[The verification script](../scripts/verification/booking-race.mjs) creates a disposable database on a private Unix socket. It loads the shared synthetic Auth and Storage schema, repository SQL through 40 and migrations 41–49 and 56, omitting the pg_cron scheduling block. Each scenario uses a fresh course and a different weekday. No hosted project, real accounts or provider transactions are involved.

Two authenticated sessions use separate family identities. Each race holds one transaction open until a third connection sees the second waiting on the first via pg_blocking_pids. The first five cases overlap parent submissions and then overlap instructor approvals. The final two overlap an approval with a submission. All 12 waits were observed. Assertions cover pending requests, retries, enrollment and assignment counts, parent-specific visibility, unpaid status and queue ownership and position in the approval races.

## Approval feedback after migration 56

The initial run returned “query returned no rows” when a second approval waited for the first. [Migration 56](../supabase/migrations/20261217230000_56_booking_decision_feedback.sql) reloads the instructor’s request after obtaining the course lock. All seven scenarios completed again with 12 confirmed lock waits and unchanged capacity outcomes.

- Waitlist enabled — “The last spot was taken. This student is on the waitlist.”
- Waitlist disabled — “The last spot was taken. This request was closed.”

The script asserts both messages during contention and on a later retry. Retrying a winning approval returns the general no-longer-pending message. The live function body matched the verified migration and anonymous execution remains denied. The local client also covers a capacity decision returned as a status. Two-screen browser refresh and live contention are unverified.

## Reproduce

Run `node scripts/verification/booking-race.mjs` from the project root with PostgreSQL initdb and pg_ctl on PATH and the Node pg package resolvable locally or via NODE_PATH. The run used the embedded-postgres 19.0.0-beta.20 distribution and pg 8.23.1. The script creates and stops its own local cluster and removes its temporary directory.
