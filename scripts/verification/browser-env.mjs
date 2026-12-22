import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'

// Build with harmless server-secret canaries to catch accidental env expansion.
// Never print credential values or matching source excerpts.
const canaries = ['sb_secret_SPLASHPASS_BUILD_CANARY_ONLY', 'SPLASHPASS_SERVICE_ROLE_CANARY_ONLY', 'SPLASHPASS_PUBLIC_PREFIX_CANARY_ONLY']
execFileSync('npm', ['run', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, SUPABASE_SECRET_KEY: canaries[0], SUPABASE_SERVICE_ROLE_KEY: canaries[1], SUPABASE_ANON_KEY_PRIVATE: canaries[2] },
})
// A misconfigured public-key variable must fail before a bundle is produced.
const privilegedJwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.CANARY_ONLY`
for (const key of [canaries[0], privilegedJwt]) {
  const result = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
    encoding: 'utf8', env: { ...process.env, SUPABASE_ANON_KEY: key },
  })
  assert(result.status !== 0 && `${result.stdout}${result.stderr}`.includes('must contain a public publishable/anon key'), 'Privileged public-key configuration was not rejected')
}
console.log(`Browser environment verification: three server canaries excluded; secret and service-role public-key configurations rejected.`)
