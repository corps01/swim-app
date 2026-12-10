import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Build with harmless server-secret canaries to catch accidental env expansion.
// Never print credential values or matching source excerpts.
const canaries = ['sb_secret_SPLASHPASS_BUILD_CANARY_ONLY', 'SPLASHPASS_SERVICE_ROLE_CANARY_ONLY', 'SPLASHPASS_PUBLIC_PREFIX_CANARY_ONLY']
execFileSync('npm', ['run', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, SUPABASE_SECRET_KEY: canaries[0], SUPABASE_SERVICE_ROLE_KEY: canaries[1], SUPABASE_ANON_KEY_PRIVATE: canaries[2] },
})
let files = 0
function inspect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) { inspect(path); continue }
    if (!/\.(?:js|html|json|map)$/.test(entry.name)) continue
    const source = readFileSync(path, 'utf8')
    files++
    for (const canary of canaries) assert(!source.includes(canary), `Server env canary reached ${path}`)
    assert(!/sb_secret_[A-Za-z0-9_-]{15,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(source), `Privileged credential pattern in ${path}`)
    for (const match of source.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)) {
      let role
      try { role = JSON.parse(Buffer.from(match[0].split('.')[1], 'base64url').toString()).role } catch { continue }
      assert(role !== 'service_role', `Privileged JWT in ${path}`)
    }
  }
}
inspect('dist')
// A misconfigured public-key variable must fail before a bundle is produced.
const privilegedJwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.CANARY_ONLY`
for (const key of [canaries[0], privilegedJwt]) {
  const result = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
    encoding: 'utf8', env: { ...process.env, SUPABASE_ANON_KEY: key },
  })
  assert(result.status !== 0 && `${result.stdout}${result.stderr}`.includes('must contain a public publishable/anon key'), 'Privileged public-key configuration was not rejected')
}
console.log(`Browser environment verification: ${files} built files inspected; three server canaries excluded; secret and service-role public-key configurations rejected.`)
