import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version
const revision = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() + (execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim() ? '-dirty' : '')
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const browserEnvNames = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'ONESIGNAL_APP_ID', 'PUBLIC_APP_URL', 'PUBLIC_ANDROID_APP_URL', 'PUBLIC_IOS_APP_URL']

function rejectPrivilegedBrowserKey(value: string | undefined) {
  value = value?.trim()
  if (!value) return
  let role = ''
  try {
    role = JSON.parse(Buffer.from(value.split('.')[1] ?? '', 'base64url').toString()).role
  } catch { /* Publishable keys are not JWTs. */ }
  if (value.startsWith('sb_secret_') || role === 'service_role') {
    throw new Error('SUPABASE_ANON_KEY must contain a public publishable/anon key, never a privileged credential.')
  }
}

/** Vite injects CSS after the module script; load styles before JS runs to avoid FOUC. */
function stylesheetBeforeScript(): Plugin {
  return {
    name: 'stylesheet-before-script',
    enforce: 'post',
    transformIndexHtml(html) {
      const sheets: string[] = []
      const withoutSheets = html.replace(
        /<link rel="stylesheet"[^>]*>\s*/g,
        (tag) => {
          sheets.push(tag.trim())
          return ''
        },
      )
      if (sheets.length === 0) return html
      const block = sheets.join('\n    ')
      return withoutSheets.replace(
        /(<script type="module")/,
        `${block}\n    $1`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  rejectPrivilegedBrowserKey(loadEnv(mode, process.cwd(), 'SUPABASE_ANON_KEY').SUPABASE_ANON_KEY)
  return {
    define: { __APP_VERSION__: JSON.stringify(version), __BUILD_REVISION__: JSON.stringify(revision) },
    plugins: [react(), stylesheetBeforeScript()],
    // Broad SUPABASE_ exposure also bundles server secret/service-role credentials.
    envPrefix: browserEnvNames,
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
  }
})
