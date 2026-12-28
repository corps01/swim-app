# SplashPass security review · December 17, 2026

**Hold release.** The [December 7 report](SECURITY_CHECKLIST_2026-12-07.md) documented exposed Supabase credentials and acceptance of disguised uploads. Neither incident is fully resolved. Checked items cover only the named executable checks. No customer data or provider transactions were needed.

## Update · December 28, 2026

- **Deployed browser files are clean.** All 127 script and style files referenced by https://swim-app-corps01s-projects.vercel.app were scanned. None held a Supabase secret key, service-role JWT or admin setting name. Only the publishable key appears. The leaked December 7 file is no longer served. The December 22 client is live.
- **Key replacement is reported by the user, not independently verified.** Confirm in Supabase that the legacy keys show as disabled. Edge Functions read `SUPABASE_SERVICE_ROLE_KEY`, so check a signed-in upload and test checkout after that change.
- Migration 54 and access log review remain open.

## Release blockers

1. **Credentials.** Publish the fixed SPA with only public configuration, remove server secrets from the web build environment and rescan the deployed assets. Replace and retire the exposed secret and legacy service-role credentials, migrate dependent clients and review access logs using [Supabase’s rotation procedure](https://supabase.com/docs/guides/security/rotate-leaked-api-keys). Rebuilding cannot invalidate previously downloaded keys. No revocation or web deployment was performed in this pass.
2. **Uploads.** Supabase has the validator and authorization helpers. The updated client routes eight writes through it. Publish that client and verify authenticated uploads before applying [54](../supabase/migrations/20261217210000_54_require_validated_upload.sql). Until then, older clients can still write directly. After cutover verify direct insert, replacement and move denial, valid uploads and cross-account denial in each bucket. Review existing files separately. The new validator handles new uploads only.

## Checklist

- [ ] **Admin routes** — December 7 navigation checks are historical. Current Edge Function authentication checks below do not cover the admin routes.
- [ ] **Record ownership** — Earlier billing and student isolation checks have not been repeated with current bookings, notifications and private documents.
- [ ] **Browser credentials** — Local production build and 120-file scan succeeded. Three canaries stayed out of the build and both privileged key configurations failed. Vite now exposes exact names. Deployed assets and key retirement remain open.
- [x] **Server pricing, handler boundary** — Both actual checkout handlers returned 400 for a supplied price of 0.01 before database reads. A valid creation request used the fixture database amount of USD 75.00. Database and provider were simulated.
- [x] **Quantities, handler boundary** — Both handlers returned 400 for −1 and 0 independently. Single-booking checkout rejects every quantity field. No database reads or provider requests occurred for these cases.
- [ ] **Payment verification** — A client completion claim returned 400. Missing provider capture returned 502 without settlement. Actual PayPal sandbox capture, recipient and amount mismatches, webhook delivery and duplicate settlement remain open.
- [ ] **Discount reuse** — No redemption feature identified.
- [ ] **Signup privileges** — Earlier trigger review did not exercise public signup. Retest resulting permissions in isolation.
- [ ] **Verification codes** — Auth OTP lockout and expiry remain unverified. Separate course previews now require sign-in. A local database fixture verified five misses, blocked availability lookup and access after the five-minute window. Live grants were verified. This does not cover every enrollment action.
- [ ] **Support AI** — No support bot identified.
- [ ] **Stored scripts** — Earlier browser evidence only. Retest current profiles, forms and document previews.
- [ ] **Uploads** — Local file and database checks below succeeded. Direct Storage cutover and authenticated end-to-end verification are pending.
- [x] **Git history, scoped scan** — Git ignored .env, .env.local and .env.production. Only .env.example appeared among environment files in reachable history. Added lines had zero non-canary matches for Supabase secret prefixes, decoded service-role JWTs, private key headers, classic GitHub tokens and AWS access key IDs. This does not cover other credential formats or the separate deployed leak.
- [ ] **SQL injection** — Earlier parameter checks only. Repeat current search, login and URL inputs in isolation.

## Evidence and scope

- Supabase migrations 51–53 applied. Database grants exclude anonymous access to upload authorization and both course previews. Neither client role can issue progress upload permits.
- The downloaded source of validated-upload v3 and paypal-create-order and paypal-capture-order v15 matched local source. Empty unauthenticated POSTs returned 401 on all three endpoints before the final validator cleanup change.
- `node scripts/verification/browser-env.mjs` built the SPA and checked credentials. `npm run lint` finished with warnings.
- `node scripts/verification/checkout-boundary.mjs` executed checkout entrypoints against in-memory Auth, database and PayPal fixtures.
- [Deno file checks](../scripts/verification/security.ts) accepted generated PNG, JPEG and PDF fixtures across four buckets, rejected plain text, truncated content, traversal paths and a JavaScript PDF. Images are decoded and re-encoded. PDF parsing and selected active-content checks do not establish malware-free documents. WebP and SVG selections convert to PNG in the browser, subject to size limits. Large images over eight megapixels may require resizing.
- [PGlite checks](../scripts/verification/security-db.mjs) replayed migrations 52–54 twice with synthetic permissive policies. Direct unauthenticated and signed-in insert attempts failed for all four buckets. The instructor permit allowed a write, revocation prevented another and direct update left the object unchanged. This fixture does not exercise the hosted Storage service.

## Follow-up · local release safeguards

- Every npm production build now checks generated browser assets for privileged JWTs, Supabase secret keys, private key headers and environment files. Synthetic build fixtures and the environment canary check verified rejection. Rotation and deployed environment review remain open.
- Vercel configuration limits frame ancestors and base URLs to the same origin. OAuth failures show local text instead of reflecting URL descriptions.
- Normal attendance reads and writes no longer mirror student marks on disk. Only missing-table errors permit a local fallback. Earlier unscoped keys are left untouched for recovery and ignored by the app. Account separation is logical, not encryption. Synthetic checks verified separate instructor/date keys and the roster card's pending and saved states. Live write failures and device review remain open.
