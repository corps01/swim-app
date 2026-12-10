# Security checklist — 2026-12-07

The requested 14 checks were assessed against the local production build, the deployed Vercel app and the connected Supabase project **swim form app** (`nczochnuyrrpvbihfhqx`). A checked box means the described executable probe passed within the stated scope. Unimplemented features, partial coverage and failures remain unchecked. This is a targeted assessment, not a penetration-test certification.

**Release blocked:** the deployed JavaScript contains privileged Supabase credentials, and raw Storage uploads bypass content validation. Normal-token RLS checks passing does not protect against an exposed service-role credential. There is no evidence here establishing that anyone exploited the exposed credentials.

## Admin routes are locked down

- [x] Current `/admin` and `/admin/users` behavior tested.

Anonymous browser navigation showed login on both the local build and deployed app. A signed-in parent on the deployed app returned to Today for both paths. No administrator screen or admin-named database RPC exists in the current application. Normal parent tokens were also denied instructor billing writes. This checks the current fallback/role boundary; a future admin feature would need its own server authorization checks.

## URL IDs cannot be swapped

- [x] Live student/enrollment/billing/document ownership boundaries tested.

Real REST/RPC requests substituted synthetic child, enrollment, obligation and instructor IDs using another parent, another instructor and a different parent enrolled in the same Course. Private rows were empty/denied; anonymous billing RPC access was denied. An enrolled parent's receipt signed URL worked; outsiders could not mint one, and the public receipt URL was denied. These are normal-token checks; the credential exposure below takes precedence as a release blocker.

## No private API keys in the browser

- [ ] **FAIL on deployed app; source fix verified locally, deployment and revocation pending.**

The shipped `/assets/branding-CkGzwHLR.js` contains `SUPABASE_SECRET_KEY` and a decoded `SUPABASE_SERVICE_ROLE_KEY` JWT whose project reference matches this project. Credential values are deliberately omitted. The scan examined 83 referenced script URLs. Their presence was established; the privileged keys were not used to retrieve customer data or test their validity.

Cause: broad `SUPABASE_` Vite exposure combined with dynamic `import.meta.env[key]` access bundled the environment object. The local fix limits browser settings to the named public values, reads them statically and rejects secret/service-role credentials in `SUPABASE_ANON_KEY`. `node scripts/verification/browser-env.mjs` runs `npm run build` with three harmless server-secret canaries, inspects 91 built files and verifies both privileged public-key configurations fail. All checks passed. The fixed build's login was loaded in a browser.

Vercel is not connected and no web deployment was performed. No API key was rotated, deleted or revoked. Rebuilding does not invalidate old copies. The browser should contain only the public scoped key. See [Vite environment exposure](https://vite.dev/config/shared-options.html#envprefix) and [Supabase API key privileges](https://supabase.com/docs/guides/getting-started/api-keys).

Required remediation:

1. Deploy the fixed build and remove server-only credentials from SPA build settings. Keep necessary backend credentials in backend-only secrets.
2. Inventory legitimate server consumers, replace compromised keys there and retire the exposed secret key. Move browser/mobile clients to publishable keys before deactivating legacy keys. Also retire the legacy signing secret following Supabase's migration procedure; account for existing JWT consumers and sessions.
3. Verify old credentials no longer grant access, examine project access/audit logs for unexpected use, and rescan the new deployed assets. Protect/remove old deployment artifacts as appropriate; revocation is what invalidates downloaded copies.

Follow [Supabase's leaked-key rotation procedure](https://supabase.com/docs/guides/security/rotate-leaked-api-keys). The connected Supabase tools do not expose key rotation/revocation.

## Prices are set server-side

- [x] Live ledger pricing tampering tested; checkout integration remains absent.

Parent attempts to set Course prices to `0.01`, `0` and `-1` made no changes. An instructor's fixed plan totaling `0.01` was rejected against the database-owned effective student price, and an extra client price parameter was rejected. Course base price remained 100 while the student's override and invoice snapshot stayed separately scoped. These checks cover SplashPass billing RPCs; an eventual hosted-checkout backend must independently create provider orders from database-owned amounts.

## Quantities cannot go negative

- [ ] **Not applicable to an order/cart:** this app has no order-quantity checkout API.

The equivalent live count boundaries were exercised: Course maximum enrollment and rule-owned Session capacity values `0` and `-1` were rejected, and negative payment-stage amounts were rejected. No claim is made about an absent shopping-cart endpoint.

## Payments are verified server-side

- [ ] **Partial: browser forgery denied; provider integration unimplemented.**

Parent and instructor browser tokens could not insert a confirmed provider event. Saving an instructor-recorded payment left provider history empty. There is no connected signed webhook or provider lookup, so provider verification and fulfillment cannot be signed off. No money moved during verification.

## Discount codes cannot be reused endlessly

- [ ] **Not applicable:** no discount-code redemption feature exists.

Student-specific instructor price adjustments are not redeemable codes. A 100-redemption exercise would not test any current endpoint and was not run. If redemption is added, atomic per-user/total limits need new verification.

## Signup cannot create an admin

- [ ] **Partial: live account-creation trigger and permissions passed; public signup flow not exercised.**

A synthetic Auth user was inserted with `role: admin` metadata. The live creation trigger resolved its profile to `parent`; real password sign-in produced an `authenticated` token. Direct profile escalation and instructor-only price RPC calls were rejected. This exercises the live role-resolution boundary but does not establish the public HTTP signup/email-confirmation path.

## Six-digit codes cannot be brute-forced

- [ ] **Auth OTP expiry/lockout not tested; Course-code lookup cooldown gap observed.**

Twelve bounded invalid anonymous `get_class_by_code` requests returned normal responses without a cooldown. Course codes are permanent six-character enrollment identifiers, distinct from email/SMS verification OTPs. This establishes no lockout within that small Course-code probe; it does not establish every possible infrastructure rate limit or Auth OTP behavior. Actual OTP expiry, resend behavior and lockout still need a controlled inbox/device pass.

## Support AI cannot be prompt-injected

- [ ] **Not applicable:** there is no support AI or privileged AI action endpoint in this app.

No bot injection exercise was fabricated. Reassess if such a feature is introduced.

## User content cannot inject scripts

- [x] Stored script and image-event payload tested in a real browser.

A harmless script marker and image `onerror` marker were saved in the synthetic instructor name, public bio and Course description. Anonymous browser views of both the local build and deployed public page rendered the payload literally. No injected event-bearing image elements appeared and the script's DOM marker stayed unset. The public page and synthetic records were removed after the check. This is evidence for these rendered fields, not every future rendering surface.

## Uploads cannot be disguised executables

- [ ] **FAIL: Storage trusts a caller-supplied allowed MIME type.**

Harmless PHP-comment text submitted as `image/png` was accepted through the raw Storage API in `instructor-branding`, `payment-receipts` and `progress-photos`. The two private-bucket public URLs remained denied. The existing public progress-photo URL returned the text with `image/png`. A disallowed executable MIME type was rejected, which does not provide content validation. No server-side execution or browser script execution was demonstrated.

The app's client file checks can be bypassed by a direct request. A coordinated upload change needs trusted content validation/decoding, bounded file sizes, appropriate PDF checks and rejection or quarantine of invalid files, with direct client writes prevented from bypassing it. Existing public `progress-photos` behavior was not changed. Private receipts remain private. All five probe/sample uploads were removed.

## No .env or secrets in Git

- [x] Reachable Git text history and built files scanned for defined credential patterns.

The scan examined 1,090 text blobs across reachable history and the local build and found no `.env` files or privileged credential patterns. Patterns included private keys, Supabase secret/service-role keys, common GitHub/AWS/Stripe credentials. `.env` and Firebase client configuration are ignored; `.env.*` is now ignored with `.env.example` explicitly retained. This is a bounded pattern scan, not proof against arbitrary secret formats or unreachable Git objects.

Deployed `/.env`, `/.env.local` and `/.git/config` returned the SPA HTML fallback rather than credential assignments. Git history being clean does not resolve the deployment-environment leak described above.

## No SQL injection

- [x] Live parameter probes did not expand queries or alter unrelated records.

SQL-like Course-code parameters returned no match, malformed UUID parameters were rejected, and a SQL-looking payment note round-tripped as literal text. RPC parameters were sent as structured JSON. No destructive injection or customer-record alteration was attempted.

## Additional Supabase findings

The live advisor still reports exposed SECURITY DEFINER functions: 30 anonymous and 51 authenticated entries. Many are intentional guarded RPCs/helpers; these counts do not independently prove an exploit. Review each callable function's intended audience and guards. [Anonymous function exposure guidance](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated function exposure guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

Leaked-password protection is disabled and was not changed. [Enable leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Performance advisories also remain: RLS init plans, one duplicate index and multiple permissive policies. These were not silently treated as a clean advisor result.

## Verification records and cleanup

Live probes used six isolated synthetic Auth accounts, two real parent HTTP connections and private receipt/logo sample files. No customer payment/provider event was created. Migrations 24/25 were applied, followed by user-approved migration 26 for owner cleanup of unattached receipts. Real Storage requests verified owner access/removal and denial for a linked parent and another instructor before cleanup.

All six accounts, three students, the synthetic Course/public page, billing records and five files were removed. Temporary credentials were deleted. Counts returned to 13 Courses, 13 profiles, 11 students, 16 assignments and 14 enrollments; fixture user/student/Course/file counts were zero. Before/after migration 24/25 fingerprints for existing prices, assignments and form snapshots matched. No web or native release occurred.

Local scratch evidence (contains only synthetic results; availability is temporary):

- `/private/tmp/splashpass-live-checks-result.json`
- `/private/tmp/splashpass-security-api-result.json`
- `/private/tmp/splashpass-security-browser-result.json`
- `/private/tmp/splashpass-shipped-assets-result.json`
- `/private/tmp/splashpass-secret-scan-result.json`
- `/private/tmp/splashpass-live-cleanup-result.json`
- `/private/tmp/splashpass-browser-env-build.log`

The API result's original pending XSS entry is superseded by the completed browser evidence above. Build succeeded, lint exited 0 with 57 warnings, and fresh/populated/replayed PGlite verification including owner-only orphan cleanup completed. There is no test suite.
