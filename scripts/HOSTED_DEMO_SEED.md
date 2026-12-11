# Hosted SplashPass demo seed

The connected `swim form app` Supabase project is the app database. The Supabase Dashboard labels its main branch `PRODUCTION`. With user authorization, migrations 33–36 were applied there on 2026-12-11, including the `public.classes.course_type_id` field. This [SQL script](./seed-hosted-demo.sql) resets its application tables and removes Auth users other than the two requested accounts. It retains those two Auth IDs, identities, and passwords. The script runs inside one transaction and can be rerun in the Supabase SQL Editor without reading or storing service-role secrets.

To rerun it, open the connected project's SQL Editor, paste the entire `scripts/seed-hosted-demo.sql` file, and run it as one query. Check its final count row for two Courses, two children, one daily BUDS submission, and one waitlist entry.

Migration 37 does not change the fixture shape: this script already writes the retained `lat`/`lng` location fields and never references the removed legacy columns or assignment index.

Fixture accounts:

| Role | Email | Profile |
| --- | --- | --- |
| Instructor | `feyey61013@aminavin.com` | Maya Bennett, Aminavin Swim Studio |
| Parent | `gamitoy236@aminavin.com` | Jordan Bennett |

The instructor has two saved New York pool locations, `ISR Full Session` and `ISR Refresher` Course types, and demo external payment handles. `FYE610` is an open weekday Course at $50 per Session with a 50/50 Course payment schedule. `GAM236` is a full Saturday Refresher Course at $55 per Session with a waitlist. The pool timezone is taken from the instructor's previously saved Course before the reset.

Sofia Bennett is enrolled and assigned Sessions; Leo Bennett is enrolled in `FYE610` without a slot and waits for `GAM236`. Sofia has a signed, cleared BUDS check-in for the pool's current date and a signed seasonal waiver. Leo's BUDS and waiver remain pending. The seed also includes one future Session time override, attendance rows, a two-stage Session invoice, and one instructor-recorded payment. The app generates invoice and payment-record PDFs from those billing rows. No provider payment was processed or verified.

The SQL reset clears application rows. On 2026-12-11, the three old `instructor-branding` files and five old `progress-photos` files were separately deleted through the Supabase Storage Dashboard with user authorization. A subsequent query found zero objects in those buckets and `payment-receipts`. Re-running the SQL seed does not delete any Storage files uploaded later; remove those separately in the Dashboard when another full reset is needed. The seed does not attach a provider receipt file because there is no Storage upload in the database SQL path.
