# Release: dated Sessions, messages and refunds (62–71)

Prepared December 31, 2026. Nothing here has been run on the live project. Branch: `flat-layout`, already merged with `main`.

The database, functions and website must go out in one sitting. Allow an hour at a quiet time. Between steps 3 and 5, families on the old website cannot enroll a linked student, so do not stop there.

**After step 3 there is no quick way back.** The old website does not work fully with the new database. Fix problems forward. Restoring the backup loses everything saved since it was made.

## 1. Before the day

- [ ] Confirm a recent backup of project `nczochnuyrrpvbihfhqx` exists in Supabase → Database → Backups. If the plan has none, take a full dump first.
- [ ] Run [release-62-71-preflight.sql](sql/release-62-71-preflight.sql) in the Supabase SQL editor. It only reads. Any row marked `STOP` must be explained before going on. Keep the result.
- [ ] Decide on messages. Push, email and texts stay off until their secrets and the every-minute `notification-worker` call exist. The app inbox works without them. Setup: [NOTIFICATIONS.md](NOTIFICATIONS.md#setup). If old notices are waiting, those under 48 hours old can go out when the worker first runs.
- [ ] Check the return address after card payments. Without the `APP_ORIGIN` function secret, Stripe and Square send people to `swim-app-corps01s-projects.vercel.app`, where someone signed in on `deepgoal.pro` is signed out. Set `APP_ORIGIN` to `https://deepgoal.pro`. In the same minute, change the Square sandbox OAuth redirect to `https://deepgoal.pro/instructor/payments/providers`, or connecting Square fails.
- [ ] Set `PUBLIC_APP_URL` to `https://deepgoal.pro` for functions, so message links open the right site.
- [ ] Check that payments are still in test mode. This release does not turn on real payments.

## 2. Just before

- [ ] Run the preflight again. No `STOP` rows.
- [ ] Take or confirm a fresh backup and note the time.
- [ ] Check that `flat-layout` still contains `main`: `git fetch && git merge-base --is-ancestor origin/main origin/flat-layout && echo ready`

## 3. Database

Run each file from `supabase/migrations` on its own, in this order. Each one is a single transaction, so a file that fails changes nothing. **Stop at the first error** and do not skip a file. Rerunning a file is safe only if every later one is then run again too.

1. `20261230000100_62_locations_and_access.sql`
2. `20261230000200_63_dated_sessions.sql`
3. `20261230000300_64_cancellations_and_outcomes.sql`
4. `20261230000400_65_payment_refunds.sql`
5. `20261230000500_66_family_records.sql`
6. `20261230000600_67_session_completion.sql`
7. `20261230000700_68_owner_metrics.sql`
8. `20261230000800_69_messages.sql`
9. `20261230000900_70_message_audiences.sql`
10. `20261231000100_71_coherence.sql`

Do not use `supabase db push`. Scripts 01–23 are not in the project's migration history. Do not run 54 with these. It is a separate release.

What changes in existing data: location notes become private, courses linked to another instructor's location lose that link, and waiting requests in cancelled courses are declined with a notice to the family.

## 4. Functions, straight after

Deploy from the `flat-layout` checkout. `supabase/config.toml` holds each function's access setting. Keep it: all of these check the caller themselves except `send-form-reminders`, which also keeps Supabase's own check.

`payment-refund` (new), `hosted-checkout`, `payment-accounts`, `stripe-webhook`, `square-webhook`, `paypal-create-order`, `paypal-capture-order`, `paypal-seller`, `paypal-webhook`, `paypal-sandbox-webhook`, `paypal-platform-webhook`, `notification-worker`, `send-form-reminders`

- [ ] All 13 deployed. `payment-refund` refuses a request without a sign-in (401).

## 5. Website, straight after

- [ ] Push the branch to `main`. Vercel deploys it in about a minute: `git push origin flat-layout:main`
- [ ] Open `https://deepgoal.pro` and confirm the new version loads.

## 6. Check it live

Use the test instructor and a test family, not a customer.

- [ ] Family: Today, My bookings and a course open without errors. Book a Session, reschedule it and cancel it.
- [ ] Instructor: Calendar day, week and month. Approve a request, move a Session and see the family's notice.
- [ ] A location's entry notes show only to booked families. Ask instructors to review what is public.
- [ ] Pay a test booking with Stripe and return to `deepgoal.pro` still signed in. Refund a cancelled Session.
- [ ] Payments and Reports totals match what they showed before the release.
- [ ] `select jobname, schedule from cron.job` lists `deepgoal-reminders`.
- [ ] Supabase logs show no repeating errors for the next hour.

PayPal instructors connected before this release may need to reconnect before refunds work.

## If something goes wrong

- **A migration fails:** stop. The live site still runs on what finished. After 62 alone the old website keeps working. From 63 on, fix the cause and finish the list.
- **A function fails to deploy:** continue with the others, then retry it. Refunds, payments or messages may be affected until it is done.
- **The website has a problem:** fix it on the branch and push again. Do not use Vercel's rollback as a lasting fix, because the old version cannot enroll students any more.

## What was checked beforehand

- 62–71 were applied to a disposable database at migration 61 without 54, like the live project. It held paid, refunded, approved, declined and waiting bookings, a cancelled course and entry notes. Every row and payment was kept, and running all ten again changed nothing (`release-rehearsal.mjs`).
- 25 database and browser suites passed on the full set with made-up data. Build and lint completed.
- Not checked: the live database's own functions and data (that is the preflight), real provider replies, and Supabase's own bundling of the functions.
