import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Fail the production build without logging matched credentials.
let files = 0
function inspect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) { inspect(path); continue }
    assert(!/^\.env(?:\.|$)/.test(entry.name), 'Environment file in browser build')
    if (!/\.(?:[cm]?js|html?|json|map|css|svg|xml|webmanifest|txt|env|ya?ml)$/.test(entry.name)) continue
    const source = readFileSync(path, 'utf8')
    files++
    assert(!source.includes("SPLASHPASS_SERVICE_ROLE_CANARY_ONLY") && !source.includes("SPLASHPASS_PUBLIC_PREFIX_CANARY_ONLY"), "Server env canary reached browser build")
    assert(!/sb_secret_[A-Za-z0-9_-]{15,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(source), `Privileged credential pattern in ${path}`)
    for (const match of source.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)) {
      let role
      try { role = JSON.parse(Buffer.from(match[0].split('.')[1], 'base64url').toString()).role } catch { continue }
      assert(role !== 'service_role', `Privileged JWT in ${path}`)
    }
  }
}
inspect('dist')
console.log(`Checked ${files} browser files for privileged credentials.`)
