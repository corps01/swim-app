// The real client on top of the disposable database from pg-lab.mjs, for synthetic browser checks only.
// Emulates the REST, Auth, Storage and Edge Function calls this app makes. Row security is PostgreSQL's own.
// Also needs `playwright-core` on NODE_PATH and Google Chrome.
//   import { appLab } from './app-lab.mjs'
//   const app = await appLab()                       // app.world has every pg-lab helper
//   const page = await app.open(userId, '/bookings', { width: 390 })
//   app.functions['payment-refund'] = async ({ body, userId }) => ({ status: 200, body: {} })
//   app.fail = ({ path, method }) => path.includes('/storage/') ? 503 : null    // injected failures
//   app.errors, app.requests, await app.close()
//   app.slow                                         // database functions that took over 1.5 seconds
// Several browser suites at once: build once with `node scripts/verification/app-lab.mjs <folder>`, then set APP_DIST to
// that folder. Each suite serves it with its own address, instead of running a dev server. Rebuild after changing src/.
import http from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { lab } from './pg-lab.mjs'
const { chromium } = createRequire(import.meta.url)('playwright-core')

const quote = name => '"' + name.replaceAll('"', '') + '"'
/** Split on top-level commas, respecting brackets and quotes. */
function split(text) {
  const parts = []
  let depth = 0, part = '', quoted = false
  for (const ch of text) {
    if (ch === '"') quoted = !quoted
    if (!quoted) {
      if (ch === '(') depth++
      if (ch === ')') depth--
      if (ch === ',' && !depth) { parts.push(part.trim()); part = ''; continue }
    }
    part += ch
  }
  return part ? [...parts, part.trim()] : parts
}
const standIn = 'http://deepgoal-fixture.invalid'
const settings = url => ({ SUPABASE_URL: url, SUPABASE_ANON_KEY: 'sb_publishable_fixture', ONESIGNAL_APP_ID: '', PUBLIC_APP_URL: '', PUBLIC_ANDROID_APP_URL: '', PUBLIC_IOS_APP_URL: '' })
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', json: 'application/json' }
/** Serves a shared build, with this fixture's address in place of the stand-in. */
function serveBuild(folder, api) {
  const cache = new Map()
  const server = http.createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = join(folder, /\.\w+$/.test(path) && !path.includes('..') ? path : 'index.html')
    if (!existsSync(file)) return res.writeHead(404).end()
    if (!cache.has(file)) cache.set(file, /\.(js|html)$/.test(file) ? readFileSync(file, 'utf8').replaceAll(standIn, api) : readFileSync(file))
    res.writeHead(200, { 'Content-Type': mime[file.split('.').pop()] ?? 'application/octet-stream' }).end(cache.get(file))
  })
  return new Promise(done => server.listen(0, '127.0.0.1', () => done({ httpServer: server, close: () => new Promise(end => { server.closeAllConnections(); server.close(end) }) })))
}
const problem = (code, message) => Object.assign(new Error(message), { code })

/** `dev` is for suites that import or replace source files. */
export async function appLab({ build = false, dev = false } = {}) {
  const world = await lab(), { rows } = world
  const connection = await world.connect()
  const errors = [], requests = [], files = new Map()
  const app = { world, errors, requests, files, functions: {}, fail: null, offline: false, slow: [] }

  const columns = {}, procedures = {}
  for (const c of await rows(`select c.relname t,a.attname c,format_type(a.atttypid,a.atttypmod) type from pg_attribute a join pg_class c on c.oid=a.attrelid
    where c.relnamespace='public'::regnamespace and a.attnum>0 and not a.attisdropped and c.relkind in ('r','v')`)) (columns[c.t] ??= {})[c.c] = c.type
  const keys = await rows(`select t.relname t,f.relname f,a.attname c,b.attname r,k.conname n from pg_constraint k join pg_class t on t.oid=k.conrelid join pg_class f on f.oid=k.confrelid
    join pg_attribute a on a.attrelid=k.conrelid and a.attnum=k.conkey[1] join pg_attribute b on b.attrelid=k.confrelid and b.attnum=k.confkey[1]
    where k.contype='f' and array_length(k.conkey,1)=1 and k.connamespace='public'::regnamespace`)
  for (const p of await rows(`select p.proname n,p.proretset s,t.typtype k,t.typname tn,coalesce(p.proargnames,'{}') a,p.pronargs c,p.pronargdefaults d,
    array(select format_type(x,null) from unnest(p.proargtypes) x) types from pg_proc p join pg_type t on t.oid=p.prorettype where p.pronamespace='public'::regnamespace`)) (procedures[p.n] ??= []).push(p)

  let aliases = 0
  const select = (table, alias, list) => split(list || '*').map(field => {
    const embed = field.match(/^(?:(\w+):)?([\w-]+)(?:!(\w+))?(?:!(\w+))?\((.*)\)$/s)
    if (embed) {
      const [, name, target, hint, , inner] = embed, inside = 'e' + ++aliases
      const matches = k => !hint || hint === 'inner' || hint === 'left' || k.n === hint || k.c === hint
      const one = keys.find(k => k.t === table && (k.f === target || k.c === target) && matches(k))
      const many = keys.find(k => k.t === target && k.f === table && matches(k))
      if (one) return `(select to_json(x) from (select ${select(one.f, inside, inner)} from ${quote(one.f)} ${inside} where ${inside}.${quote(one.r)}=${alias}.${quote(one.c)}) x) as ${quote(name || target)}`
      if (many) return `(select coalesce(json_agg(x),'[]') from (select ${select(target, inside, inner)} from ${quote(target)} ${inside} where ${inside}.${quote(many.c)}=${alias}.${quote(many.r)}) x) as ${quote(name || target)}`
      throw problem('PGRST200', `No relationship between ${table} and ${target}`)
    }
    if (field === '*') return alias + '.*'
    const [as, column] = field.includes(':') ? field.split(':') : [field, field]
    if (!columns[table]?.[column]) throw problem('42703', `column ${table}.${column} does not exist`)
    return `${alias}.${quote(column)} as ${quote(as)}`
  }).join(',')
  const condition = (table, alias, column, value, args) => {
    let not = ''
    if (value.startsWith('not.')) { not = 'not '; value = value.slice(4) }
    const dot = value.indexOf('.'), op = value.slice(0, dot), raw = value.slice(dot + 1), type = columns[table]?.[column]
    if (!type) throw problem('42703', `column ${table}.${column} does not exist`)
    const left = `${alias}.${quote(column)}`, bind = v => { args.push(v); return `$${args.length}::text::${type}` }
    if (op === 'is') return `${not}(${left} is ${/^(null|true|false)$/.test(raw) ? raw : 'null'})`
    if (op === 'in') {
      const list = split(raw.slice(1, -1)).filter(Boolean).map(v => v.replace(/^"|"$/g, ''))
      return list.length ? `${not}(${left} in (${list.map(bind)}))` : not ? 'true' : 'false'
    }
    if (op === 'cs') { args.push(raw); return `${not}(${left} @> $${args.length}::text::${type})` }
    const sign = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }[op]
    if (!sign) throw problem('PGRST100', `Unsupported filter ${op}`)
    return `${not}(${left} ${sign} ${bind(op.endsWith('like') ? raw.replaceAll('*', '%') : raw)})`
  }
  const where = (table, alias, url, args) => {
    const parts = []
    for (const [key, value] of url.searchParams) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(key)) continue
      if (key === 'or' || key === 'and') parts.push('(' + split(value.slice(1, -1)).map(p => condition(table, alias, p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1), args)).join(` ${key} `) + ')')
      else if (key.includes('.')) throw problem('PGRST100', `Unsupported filter on ${key}`)
      else parts.push(condition(table, alias, key, value, args))
    }
    return parts.length ? ' where ' + parts.join(' and ') : ''
  }

  // One connection, one request at a time, each in its own transaction like PostgREST.
  let queue = Promise.resolve()
  const as = (user, work) => {
    const next = queue.then(async () => {
      await world.login(connection, user)
      try {
        await connection.query('begin')
        const result = await work(async (sql, args) => (await connection.query(sql, args)).rows)
        await connection.query('commit')
        return result
      } catch (error) { await connection.query('rollback'); throw error }
    })
    queue = next.catch(() => {})
    return next
  }
  const account = async id => {
    const u = id && await world.one('select id,email,raw_user_meta_data meta from auth.users where id=$1', [id])
    return u ? { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', user_metadata: u.meta, app_metadata: { provider: 'email' }, identities: [{ id: u.id }],
      created_at: '2026-01-01T00:00:00Z', email_confirmed_at: '2026-01-01T00:00:00Z' } : null
  }
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const session = (user, seconds = 86400) => {
    const exp = Math.floor(Date.now() / 1000) + seconds
    return { access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp, aud: 'authenticated', role: 'authenticated' })}.fixture`,
      refresh_token: user.id, token_type: 'bearer', expires_in: seconds, expires_at: exp, user }
  }

  async function handle(req, res, url, raw) {
    const path = decodeURIComponent(url.pathname), method = req.method
    const reply = (status, body, headers = {}) => {
      res.writeHead(status, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*',
        ...(Buffer.isBuffer(body) ? { 'Content-Type': 'image/jpeg' } : { 'Content-Type': 'application/json' }), ...headers })
      res.end(body === undefined ? '' : Buffer.isBuffer(body) ? body : JSON.stringify(body))
    }
    if (method === 'OPTIONS') return reply(200)
    let userId = null, body
    try { userId = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub ?? null } catch { /* a visitor */ }
    try { body = raw.length ? JSON.parse(raw) : undefined } catch { /* multipart */ }
    requests.push({ method, path, search: url.search, userId, body })
    if (app.offline) return req.socket.destroy()
    const injected = app.fail?.({ method, path, url, body, userId })
    if (injected === 'drop') return req.socket.destroy()
    if (injected) return reply(injected, { message: 'Injected failure' })
    try {
      if (path.startsWith('/auth/v1/')) {
        const action = path.slice(9)
        if (action === 'logout') return reply(204)
        const user = await account(action === 'token' ? body?.refresh_token ?? (await world.one('select id from auth.users where email=$1', [body?.email]))?.id : userId)
        if (!user) return reply(401, { code: 'bad_jwt', msg: 'No user' })
        return reply(200, action === 'token' ? session(user) : user)
      }
      if (path.startsWith('/functions/v1/')) {
        const name = path.slice(14)
        if (app.functions[name]) { const r = await app.functions[name]({ body, raw, userId, headers: req.headers }); return reply(r.status ?? 200, r.body) }
        if (name === 'discovery-photos') return reply(200, { photos: [] })
        if (name === 'validated-upload') {
          const text = raw.toString('latin1'), field = key => text.match(new RegExp(`name="${key}"\\r\\n\\r\\n([^\\r]*)`))?.[1]
          const bucket = field('bucket'), target = field('path')
          const allowed = await as(userId, async q => (await q('select public.can_upload_file($1,$2) v', [bucket, target]))[0].v)
          if (allowed !== true) return reply(403, { ok: false })
          const start = text.indexOf('\r\n\r\n', text.indexOf('filename=')) + 4, bytes = Buffer.from(text.slice(start, text.indexOf('\r\n--', start)), 'latin1')
          const saved = bucket === 'progress-photos' ? `${target.split('/')[0]}/${crypto.randomUUID()}.jpg` : target
          files.set(`${bucket}/${saved}`, bytes)
          await world.db.query('insert into storage.objects(bucket_id,name,owner_id,owner) values($1,$2,$3,$4)', [bucket, saved, userId, userId])
          return reply(200, { ok: true, path: saved })
        }
        return reply(503, { error: 'Not available in this fixture' })
      }
      if (path.startsWith('/storage/v1/')) {
        const rest = path.slice(12)
        const visible = key => as(userId, async q => (await q('select 1 from storage.objects where bucket_id=$1 and name=$2', [key.split('/')[0], key.slice(key.indexOf('/') + 1)])).length > 0)
        if (rest.startsWith('object/sign/')) {
          const key = rest.slice(12)
          if (method === 'GET') return files.has(key) ? reply(200, files.get(key)) : reply(404, { message: 'Object not found' })
          if (body?.paths) return reply(200, await Promise.all(body.paths.map(async p => await visible(`${key}/${p}`) ? { path: p, signedURL: `/object/sign/${key}/${p}?token=x`, error: null } : { path: p, signedURL: null, error: 'Object not found' })))
          return await visible(key) ? reply(200, { signedURL: `/object/sign/${key}?token=x` }) : reply(404, { message: 'Object not found' })
        }
        const key = rest.replace(/^object\/(authenticated\/|public\/)?/, '')
        if (method === 'GET') return files.has(key) && await visible(key) ? reply(200, files.get(key)) : reply(404, { message: 'Object not found' })
        if (method === 'DELETE') {
          const gone = await as(userId, q => q('delete from storage.objects where bucket_id=$1 and name=any($2::text[]) returning name', [key, body?.prefixes ?? []]))
          for (const file of gone) files.delete(`${key}/${file.name}`)
          return reply(200, gone)
        }
        return reply(200, [])
      }
      if (path.startsWith('/rest/v1/rpc/')) {
        const name = path.slice(13), args = body ?? {}, given = Object.keys(args)
        const fn = (procedures[name] ?? []).find(p => given.every(k => p.a.slice(0, p.c).includes(k)) && given.length >= p.c - p.d)
        if (!fn) throw problem('PGRST202', `Could not find the function public.${name}(${given})`)
        const table = given.length ? `with a as materialized (select * from json_to_record($1::json) as _(${given.map(k => `${quote(k)} ${fn.types[fn.a.indexOf(k)]}`)})) ` : ''
        const call = `public.${quote(name)}(${given.map(k => `${quote(k)}=>(select ${quote(k)} from a)`)})`, values = given.length ? [JSON.stringify(args)] : []
        const record = fn.k === 'c' || fn.tn === 'record'
        let value = await as(userId, async q => (await q(table + (fn.tn === 'void' ? `select ${call} is null v`
          : fn.s ? `select coalesce(json_agg(${record ? 'to_json(r)' : 'r.v'}),'[]') v from (select ${record ? '*' : 'x v'} from ${call} ${record ? '' : 'x'}) r`
            : record ? `select to_json(r) v from ${call} r` : `select to_json(${call}) v`), values))[0]?.v)
        if (fn.tn === 'void') return reply(204)
        if (fn.s && (req.headers.accept ?? '').includes('pgrst.object')) value = value[0] ?? null
        return reply(200, value ?? null)
      }
      if (path.startsWith('/rest/v1/')) {
        const table = path.slice(9), prefer = req.headers.prefer ?? '', back = prefer.includes('return=representation'), args = []
        if (!columns[table]) throw problem('PGRST205', `Could not find the table 'public.${table}'`)
        const reading = method === 'GET' || method === 'HEAD', t = quote(table)
        let base, filter = ''
        if (reading) { base = t; filter = where(table, 'b', url, args) } else if (method === 'POST') {
          const list = [].concat(body), names = [...new Set(list.flatMap(Object.keys))]
          args.push(JSON.stringify(list))
          const conflict = url.searchParams.get('on_conflict') || (prefer.includes('resolution=') ? 'id' : null)
          base = `insert into ${t}(${names.map(quote)}) select ${names.map(quote)} from json_populate_recordset(null::${t},$1::json)${conflict
            ? ` on conflict (${conflict}) do ${prefer.includes('ignore') ? 'nothing' : 'update set ' + names.map(k => `${quote(k)}=excluded.${quote(k)}`)}` : ''}${back ? ' returning *' : ''}`
        } else if (method === 'PATCH') {
          args.push(JSON.stringify(body))
          base = `update ${t} set ${Object.keys(body).map(k => `${quote(k)}=(select ${quote(k)} from json_populate_record(null::${t},$1::json))`)}${where(table, t, url, args)}${back ? ' returning *' : ''}`
        } else base = `delete from ${t}${where(table, t, url, args)}${back ? ' returning *' : ''}`
        if (!reading && !back) { await as(userId, q => q(base, args)); return reply(method === 'POST' ? 201 : 204) }
        const order = url.searchParams.get('order'), limit = url.searchParams.get('limit'), offset = url.searchParams.get('offset')
        const sorted = order ? ' order by ' + split(order).map(o => { const [c, ...m] = o.split('.'); return `b.${quote(c)} ${m.includes('desc') ? 'desc' : 'asc'}${m.includes('nullsfirst') ? ' nulls first' : m.includes('nullslast') ? ' nulls last' : ''}` }) : ''
        const fields = select(table, 'b', url.searchParams.get('select'))
        const page = `${limit != null ? ` limit ${Number(limit)}` : ''}${offset ? ` offset ${Number(offset)}` : ''}`
        const [found, count] = await as(userId, async q => [
          (await q(reading ? `select coalesce(json_agg(r),'[]') v from (select ${fields} from ${base} b${filter}${sorted}${page}) r` : `with b as (${base}) select coalesce(json_agg(r),'[]') v from (select ${fields} from b) r`, args))[0].v,
          reading && prefer.includes('count=') ? (await q(`select count(*)::int c from ${base} b${filter}`, args))[0].c : '*'])
        const headers = { 'Content-Range': `0-${found.length}/${count}` }
        if (method === 'HEAD') return reply(200, undefined, headers)
        if ((req.headers.accept ?? '').includes('pgrst.object')) return found.length === 1 ? reply(200, found[0], headers)
          : reply(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${found.length} rows` })
        return reply(method === 'POST' ? 201 : 200, found, headers)
      }
      reply(404, { message: 'Unknown path' })
    } catch (error) {
      errors.push(`${method} ${path}${url.search.slice(0, 200)} ${error.code ?? ''} ${error.message}`)
      reply(error.code === '42501' ? 403 : error.code === '23505' ? 409 : 400, { code: error.code, message: error.message, details: error.detail ?? null, hint: error.hint ?? null })
    }
  }
  const api = http.createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const began = performance.now()
    res.once('finish', () => { const took = Math.round(performance.now() - began); if (took > 1500 && req.url.includes('/rpc/')) app.slow.push(`${req.url.split('/rpc/')[1].split('?')[0]} ${took}ms`) })
    await handle(req, res, new URL(req.url, 'http://fixture'), Buffer.concat(chunks)).catch(error => { errors.push(`fixture ${error.stack}`); res.destroy() })
  })
  await new Promise(done => api.listen(0, '127.0.0.1', done))
  app.api = `http://127.0.0.1:${api.address().port}`

  // The working copy of the client, pointed at this fixture. Nothing here reads the real project settings.
  Object.assign(process.env, settings(app.api))
  const vite = await import('vite'), cacheDir = mkdtempSync(join(process.env.DEEPGOAL_LAB, 'vite-'))
  let site
  if (process.env.APP_DIST && !dev) site = await serveBuild(process.env.APP_DIST, app.api)
  else if (build) {
    await vite.build({ logLevel: 'error', cacheDir, build: { outDir: join(cacheDir, 'dist'), emptyOutDir: true } })
    site = await vite.preview({ logLevel: 'error', build: { outDir: join(cacheDir, 'dist') }, preview: { host: '127.0.0.1', port: 0, strictPort: false } })
  } else site = await (await vite.createServer({ logLevel: 'error', cacheDir, server: { host: '127.0.0.1', port: 0, hmr: false, ws: false, watch: null } })).listen()
  app.url = `http://127.0.0.1:${site.httpServer.address().port}`

  const browser = await chromium.launch({ executablePath: process.env.SPLASHPASS_BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  app.context = ({ width = 390, height = 844, touch = width < 768 } = {}) => browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' })
  /** Open a signed-in page (null for a visitor). Page errors are added to app.errors. */
  app.open = async (userId, path, { width = 390, height = 844, touch = width < 768, context } = {}) => {
    const ctx = context ?? await app.context({ width, height, touch })
    if (!context) {
      await ctx.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname) && !/^(data|blob):/.test(url.protocol), route => route.abort())
      if (userId) await app.signIn(ctx, userId)
    }
    const page = await ctx.newPage()
    page.on('pageerror', error => errors.push(`page ${page.url().replace(app.url, '')} ${error.message.slice(0, 300)} ${(error.stack ?? '').split('\n').slice(1, 3).join(' ').slice(0, 300)}`))
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|WebSocket|websocket|Vite server/.test(m.text())) errors.push(`console ${m.text().slice(0, 300)}`) })
    await page.goto(app.url + path)
    await app.settle(page)
    return page
  }
  /** Put a session in the browser before the app starts. `seconds` can be negative for an expired token. */
  app.signIn = async (ctx, userId, seconds) => {
    const value = JSON.stringify(session(await account(userId), seconds))
    await ctx.addInitScript(({ value }) => { if (!sessionStorage.getItem('fixture-signed-in')) { localStorage.setItem('sb-127-auth-token', value); sessionStorage.setItem('fixture-signed-in', '1') } }, { value })
  }
  // A busy computer can still show the loading screen when the network is quiet, so wait for that to go too.
  app.settle = async page => {
    await page.waitForLoadState('networkidle').catch(() => {})
    await page.waitForFunction(() => !document.querySelector('.loading-brand, main [aria-busy="true"]'), null, { timeout: 12000 }).catch(() => {})
    await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(250)
  }
  /** Layout problems worth failing on: sideways scrolling and small touch targets. */
  app.layout = page => page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll('main button, main a, main input:not([type=hidden]), main select')].filter(e => {
      const r = (e.closest('label') ?? e).getBoundingClientRect()
      return r.width && r.height && r.height < 43.5 && getComputedStyle(e).display !== 'inline' && !e.closest('.leaflet-container')
    }).map(e => `${e.tagName} ${(e.textContent || e.getAttribute('aria-label') || e.name || '').trim().slice(0, 40)} ${Math.round(e.getBoundingClientRect().height)}px`),
  }))
  app.close = async () => {
    await browser.close(); await (site.close?.() ?? new Promise(done => site.httpServer.close(done)))
    api.closeAllConnections(); api.close()
    await world.close()
    rmSync(cacheDir, { recursive: true, force: true })
  }
  return app
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  Object.assign(process.env, settings(standIn))
  await (await import('vite')).build({ logLevel: 'error', build: { outDir: process.argv[2], emptyOutDir: true } })
  console.log(`Built into ${process.argv[2]}`)
}
