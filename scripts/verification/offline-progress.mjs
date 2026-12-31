// Offline progress notes in the real client on synthetic data. See app-lab.mjs for setup. Set SHOTS to a folder to keep screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
const shots = process.env.SHOTS, eq = assert.deepEqual
if (shots) mkdirSync(shots, { recursive: true })
const app = await appLab({ build: true }), w = app.world
let failed = 0, passed = 0
const teacher = await w.person('instructor', 'Tess Teacher'), rival = await w.person('instructor', 'Remy Rival'), parent = await w.person('parent', 'Pat Parent')
const course = await w.course(teacher, { name: 'Group course', places: 4 }), kids = {}
for (const name of ['Ana', 'Ben', 'Cal']) { kids[name] = await w.student(parent, name); await w.enroll(course.id, kids[name], { 1: '09:00' }) }
const log = (name = 'Ana', extra = '&from=student') => `/instructor/progress/log?childId=${kids[name]}&courseId=${course.id}${extra}`
const QUEUE = '/instructor/progress/queue'
const only = process.env.ONLY && new RegExp(process.env.ONLY)
const check = async (name, work) => {
  if (only && !only.test(name)) return
  await w.db.query('delete from progress_logs'); await w.db.query('delete from storage.objects')
  app.files.clear(); app.fail = null; app.offline = false
  try { await work(); passed++; console.log('  ok  ', name) } catch (error) { failed++; console.log('  FAIL', name, '\n      ', String(error.stack).split('\n').slice(0, 14).join('\n       ')) }
}
const shot = async (page, name) => { await page.waitForTimeout(150); if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) }
const clean = async page => { const l = await app.layout(page); assert.ok(l.overflow <= 0, `sideways scroll ${l.overflow}px`); eq(l.small, []) }
const logs = () => w.rows('select id,note,cardinality(photo_urls) photos,instructor_id owner,created_at from progress_logs order by note')
const until = async (test, what, ms = 12000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await test()) return; await new Promise(r => setTimeout(r, 100)) } assert.fail(`Timed out: ${what}`) }
const button = (page, name) => page.locator('main').getByRole('button', { name })
const main = page => page.locator('main').innerText()
const photo = async (page, color) => ({ name: `${color}.png`, mimeType: 'image/png', buffer: Buffer.from(await page.evaluate(c => { const x = document.createElement('canvas'); x.width = 1400; x.height = 900; const g = x.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 1400, 900); return x.toDataURL().split(',')[1] }, color), 'base64') })
const add = async (page, ...colors) => { await page.getByLabel('Choose photos').setInputFiles(await Promise.all(colors.map(c => photo(page, c)))); await page.getByRole('button', { name: 'Remove photo 1' }).waitFor() }
const write = (page, text) => page.getByLabel('Progress note').fill(text)
const consent = page => page.getByRole('checkbox').check()
const post = page => page.getByRole('button', { name: /^(Post update|Save to send later)$/ }).click()
const uploads = () => app.requests.filter(r => r.path.endsWith('validated-upload')).length

for (const width of [390, 1280]) await check(`airplane mode, restart and reconnect at ${width}px`, async () => {
  const page = await app.open(teacher, log(), { width }), ctx = page.context()
  await page.getByText('Ana Fixture').first().waitFor()
  await shot(page, `log-empty-${width}`); await clean(page)
  app.offline = true; await ctx.setOffline(true)
  await page.getByText('You’re offline.').waitFor()
  await write(page, 'Floated alone'); await add(page, 'teal', 'orange'); await consent(page)
  await page.getByText('Draft saved on this device').waitFor()
  await shot(page, `log-offline-${width}`); await clean(page)
  // The static files stand in for the ones bundled in the Android app; the server stays unreachable.
  await ctx.setOffline(false)
  await page.goto('about:blank'); await page.goto(app.url + log()); await page.getByText('Draft saved on this device').waitFor({ timeout: 15000 })
  eq(await page.getByLabel('Progress note').inputValue(), 'Floated alone')
  eq(await page.getByRole('button', { name: /Remove photo/ }).count(), 2)
  await ctx.setOffline(true)
  await post(page); await page.getByText('Saved on this device', { exact: true }).waitFor()
  await shot(page, `log-saved-${width}`)
  await ctx.setOffline(false); await page.goto(app.url + QUEUE); await page.getByText('Not sent').first().waitFor({ timeout: 15000 })
  await shot(page, `queue-waiting-${width}`); await clean(page)
  eq((await logs()).length, 0)
  await ctx.setOffline(true); app.offline = false; await ctx.setOffline(false)
  await page.getByText('Recently posted').waitFor({ timeout: 15000 })
  await shot(page, `queue-posted-${width}`); await clean(page)
  eq((await logs()).map(l => [l.note, l.photos, l.owner]), [['Floated alone', 2, teacher]])
  await ctx.close()
})
await check('an expired sign-in token still opens the saved notes offline', async () => {
  const page = await app.open(teacher, QUEUE), ctx = page.context()
  await page.getByText('No saved notes').waitFor(); await shot(page, 'queue-empty-390')
  await page.evaluate(() => { const k = 'sb-127-auth-token', s = JSON.parse(localStorage[k]); s.expires_at = 1; localStorage[k] = JSON.stringify(s) })
  app.offline = true
  await page.reload(); await page.getByText('No saved notes').waitFor({ timeout: 9000 })
  await page.getByText('Can’t connect right now.').waitFor({ timeout: 40000 })
  assert.ok(/No saved notes/.test(await main(page)))
  await ctx.close()
})
await check('a failure after one photo keeps that upload and posts once', async () => {
  const page = await app.open(teacher, log())
  let seen = 0
  app.fail = ({ path }) => path.endsWith('validated-upload') && ++seen === 2 ? 503 : null
  await write(page, 'Two photos'); await add(page, 'teal', 'orange'); await consent(page); await post(page)
  await page.getByText('Not sent', { exact: true }).waitFor()
  await shot(page, 'log-failed-390'); await clean(page)
  eq([await logs().then(l => l.length), app.files.size], [0, 1])
  await button(page, 'Try again').click(); await until(async () => (await logs()).length === 1, 'post')
  eq([(await logs())[0].photos, app.files.size, seen], [2, 2, 3])
  await page.context().close()
})
await check('a lost answer to the post does not publish it twice', async () => {
  const page = await app.open(teacher, log())
  const before = app.requests.length
  // The row is saved, then the connection drops before the reply.
  let dropped = false
  await page.route('**/rest/v1/progress_logs*', async route => { if (route.request().method() === 'POST' && !dropped) { dropped = true; await route.fetch(); await route.abort() } else await route.continue() })
  await write(page, 'Only once'); await post(page)
  await until(async () => (await logs()).length === 1, 'first post')
  await page.goto(app.url + QUEUE); await page.getByText('Recently posted').waitFor({ timeout: 15000 })
  assert.ok(app.requests.slice(before).filter(r => r.path.endsWith('/progress_logs') && r.method === 'POST').length >= 2)
  eq((await logs()).length, 1)
  eq((await w.rows("select 1 from notifications where dedupe like 'inbox:progress:%'||$1", [(await logs())[0].id])).length, 1)
  await page.context().close()
})
await check('two tabs and repeated syncs send each note once', async () => {
  const page = await app.open(teacher, log()), ctx = page.context()
  app.offline = true; await ctx.setOffline(true)
  await write(page, 'From one tab'); await add(page, 'purple'); await consent(page); await post(page)
  await page.getByText('Saved on this device', { exact: true }).waitFor()
  await ctx.setOffline(false)
  const two = await app.open(teacher, QUEUE, { context: ctx }); await two.getByText('From one tab').waitFor()
  await page.goto(app.url + QUEUE); await page.getByText('From one tab').waitFor()
  const before = uploads()
  app.offline = false
  await Promise.all([page, two].map(p => p.evaluate(() => { for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('online')) })))
  for (const p of [page, two]) await p.getByText('Recently posted').waitFor({ timeout: 15000 })
  eq([(await logs()).length, uploads() - before, app.files.size], [1, 1, 1])
  await ctx.close()
})
await check('without Web Locks two tabs still send a note once', async () => {
  const page = await app.open(teacher, log()), ctx = page.context()
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
  app.offline = true; await page.goto(app.url + log()); await page.getByText('Ana Fixture').first().waitFor({ timeout: 15000 })
  await write(page, 'Leased'); await add(page, 'purple'); await consent(page); await post(page); await page.getByText('Saved on this device', { exact: true }).waitFor({ timeout: 15000 })
  const two = await app.open(teacher, QUEUE, { context: ctx }); await two.getByText('Leased').waitFor({ timeout: 15000 })
  const before = uploads()
  app.offline = false
  await Promise.all([page, two].map(p => p.evaluate(() => window.dispatchEvent(new Event('online')))))
  await two.getByText('Recently posted').waitFor({ timeout: 15000 })
  eq([(await logs()).length, uploads() - before, app.files.size], [1, 1, 1])
  await ctx.close()
})
await check('discarding a note whose answer was lost checks the server first', async () => {
  const page = await app.open(teacher, log())
  await page.route('**/rest/v1/progress_logs*', async route => { if (route.request().method() === 'POST') { await route.fetch(); await route.abort() } else await route.continue() })
  app.fail = ({ path, method }) => path.endsWith('/progress_logs') && method === 'GET' ? 503 : null
  await write(page, 'Arrived'); await post(page); await until(async () => (await logs()).length === 1, 'first post')
  await page.goto(app.url + QUEUE); await button(page, 'Discard').click(); await page.getByRole('dialog').getByRole('button', { name: 'Discard note' }).click()
  await page.getByText(/may already be posted. Connect to check/).waitFor(); eq(await button(page, 'Edit').count(), 0)
  await shot(page, 'queue-unsure-390')
  app.fail = null
  await button(page, 'Discard').click(); await page.getByRole('dialog').getByRole('button', { name: 'Discard note' }).click()
  await page.getByText('Recently posted').waitFor({ timeout: 15000 }); eq((await logs()).length, 1)
  await page.context().close()
})
await check('families see that bookings need a connection', async () => {
  const page = await app.open(parent, '/bookings'), ctx = page.context()
  await ctx.setOffline(true); await page.getByText(/Bookings, payments and gate codes need a connection/).waitFor(); await shot(page, 'parent-offline-390'); await clean(page)
  await ctx.close()
})
await check('another account on this device neither sees nor sends the note', async () => {
  await w.enroll((await w.course(rival, { name: 'Rival course' })).id, kids.Ana)
  const page = await app.open(teacher, log()), ctx = page.context()
  app.offline = true
  await write(page, 'Private to Tess'); await post(page); await page.getByText('Saved on this device', { exact: true }).waitFor({ timeout: 15000 })
  const email = await w.one('select email from auth.users where id=$1', [rival])
  const switchTo = async (id, address) => {
    await page.evaluate(() => localStorage.clear()); app.offline = false
    const other = await ctx.browser().newContext(); await app.signIn(other, id); const p = await other.newPage(); await p.goto(app.url); const value = await p.evaluate(() => localStorage.getItem('sb-127-auth-token')); await other.close()
    assert.ok(value.includes(address)); await page.evaluate(v => localStorage.setItem('sb-127-auth-token', v), value)
    await page.goto(app.url + QUEUE); await app.settle(page)
  }
  await switchTo(rival, email.email)
  await page.getByText('No saved notes').waitFor(); await page.waitForTimeout(1500)
  assert.ok(!/Private to Tess/.test(await page.locator('body').innerText()))
  eq((await logs()).length, 0)
  await switchTo(teacher, (await w.one('select email from auth.users where id=$1', [teacher])).email)
  await page.getByText('Recently posted').waitFor({ timeout: 15000 })
  eq((await logs()).map(l => [l.note, l.owner]), [['Private to Tess', teacher]])
  await ctx.close()
})
await check('switching account during an upload publishes nothing under either name', async () => {
  const page = await app.open(teacher, log()), ctx = page.context()
  const other = await ctx.browser().newContext(); await app.signIn(other, rival); const p = await other.newPage(); await p.goto(app.url)
  const token = await p.evaluate(() => localStorage.getItem('sb-127-auth-token')); await other.close()
  await page.route('**/validated-upload', async route => { const response = await route.fetch(); await page.evaluate(v => localStorage.setItem('sb-127-auth-token', v), token); await route.fulfill({ response }) })
  await write(page, 'Mid switch'); await add(page, 'teal'); await consent(page); await post(page)
  await page.waitForTimeout(2000); eq((await logs()).length, 0)
  const refused = await w.as(rival, q => q('insert into progress_logs(child_id,instructor_id,note) values($1,$2,$3)', [kids.Ana, teacher, 'Forged'])).then(() => null, error => error.code)
  eq(refused, '42501')
  await ctx.close()
})
await check('sign-out while offline stays signed out, and the note waits', async () => {
  const page = await app.open(teacher, log('Ben')), ctx = page.context()
  await write(page, 'Kept draft'); await page.getByText('Draft saved on this device').waitFor()
  await page.goto(app.url + '/instructor/account'); await app.settle(page)
  // The sign-in page is a separate file, bundled on Android, so only the browser's own flag is turned off here.
  app.offline = true; await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }))
  await page.getByRole('button', { name: /Sign out/i }).first().click()
  await page.getByLabel(/Email/).first().waitFor()
  eq(await page.evaluate(() => [localStorage.getItem('sb-127-auth-token'), localStorage.getItem('deepgoal:identity')]), [null, null])
  await page.goto(app.url + QUEUE); await page.getByLabel(/Email/).first().waitFor()
  assert.ok(!/Kept draft/.test(await page.locator('body').innerText()))
  await ctx.close()
})
await check('lost access keeps the note, explains why, and discard removes its upload', async () => {
  const page = await app.open(teacher, log('Cal'))
  let seen = 0
  app.fail = ({ path }) => path.endsWith('validated-upload') && ++seen === 2 ? 503 : null
  await write(page, 'After leaving'); await add(page, 'teal', 'orange'); await consent(page); await post(page)
  await page.getByText('Not sent', { exact: true }).waitFor()
  await w.db.query("update child_instructor_relationships set status='inactive' where child_id=$1", [kids.Cal])
  await page.goto(app.url + QUEUE); await page.getByText(/no longer have access to post for Cal/).waitFor({ timeout: 15000 })
  await shot(page, 'queue-refused-390'); await clean(page)
  const tries = uploads(); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await page.waitForTimeout(800); eq(uploads(), tries)
  eq([await logs().then(l => l.length), app.files.size], [0, 1])
  await button(page, 'Discard').click(); await shot(page, 'queue-discard-390')
  await page.getByRole('dialog').getByRole('button', { name: 'Discard note' }).click()
  await page.getByText('No saved notes').waitFor(); await until(() => app.files.size === 0, 'photo removal')
  await w.db.query("update child_instructor_relationships set status='active' where child_id=$1", [kids.Cal])
  await page.context().close()
})
await check('a full device keeps the draft on screen and can still post', async () => {
  const page = await app.open(teacher, log())
  await page.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v) { if (v.note !== undefined) throw new DOMException('Full', 'QuotaExceededError'); return put.apply(this, arguments) } })
  await write(page, 'No room'); await page.getByText(/out of storage/).waitFor()
  await shot(page, 'log-full-390')
  app.offline = true; await post(page); await page.getByText(/Reconnect to post this note/).waitFor({ timeout: 20000 })
  eq(await page.getByLabel('Progress note').inputValue(), 'No room')
  app.offline = false; await post(page); await until(async () => (await logs()).length === 1, 'direct post')
  await page.context().close()
})
await check('photos append up to five and a refused photo can be edited out', async () => {
  const page = await app.open(teacher, log())
  await add(page, 'red', 'blue'); await page.getByLabel('Choose photos').setInputFiles(await Promise.all(['green', 'teal', 'gold', 'pink'].map(c => photo(page, c))))
  await page.getByText(/Only 5 photos fit/).waitFor(); eq(await page.getByRole('button', { name: /Remove photo/ }).count(), 5)
  await shot(page, 'log-five-390'); await clean(page)
  app.fail = ({ path }) => path.endsWith('validated-upload') ? 422 : null
  await consent(page); await post(page); await page.getByText(/A photo wasn’t accepted/).waitFor()
  await button(page, 'Edit').click(); await page.waitForTimeout(500)
  await page.goto(app.url + QUEUE); await button(page, 'Open draft').click()
  await page.getByRole('button', { name: 'Remove photo 5' }).click(); app.fail = null
  await consent(page); await post(page); await until(async () => (await logs())[0]?.photos === 4, 'four photos')
  await page.context().close()
})
await check('leaving and switching students keeps each draft', async () => {
  const page = await app.open(teacher, log('Ana', ''), { width: 1280 })
  await write(page, 'Draft for Ana'); await page.getByRole('button', { name: /^AF?.*Ben/s }).or(page.locator('main button', { hasText: 'Ben F.' })).first().click()
  await page.waitForTimeout(600); eq(await page.getByLabel('Progress note').inputValue(), '')
  await page.locator('main button', { hasText: 'Ana F.' }).click(); await page.waitForTimeout(600)
  eq(await page.getByLabel('Progress note').inputValue(), 'Draft for Ana')
  await page.context().close()
})
const noise = app.errors.filter(e => !/Injected|23505|42501|Fetch|fetch|Backend access/.test(e))
if (noise.length) console.log('  app errors:\n   ', [...new Set(noise)].slice(0, 12).join('\n    '))
await app.close()
console.log(`Offline progress: ${passed} passed, ${failed} failed`)
if (failed) process.exitCode = 1
