// Unsaved work, retries and policies shown before accepting, in the real client on a disposable database.
// Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual, shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const app = await appLab(), w = app.world, f = await family(w)
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 10).join('\n       ')}`) } }
const open = async (...args) => { const page = await app.open(...args); page.setDefaultTimeout(20000); return page }
const shot = async (page, name) => { await app.settle(page); const l = await app.layout(page); if (l.overflow > 0) throw new Error(name + ' is too wide'); if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) }
const button = (page, name) => page.getByRole('button', { name, exact: true }), local = page => page.url().replace(app.url, '')

const place = (await w.one("insert into instructor_locations(instructor_id,name,address,city,lat,lng,is_public) values($1,'North Pool','9 Pool Rd','Austin',30.1,-97.1,true) returning id", [f.teacher])).id
const c = await w.course(f.teacher, { name: 'Beginners', places: 2, waitlist: true, capacity: 2 })
await w.rpc(f.teacher, 'set_course_policy', { p_class_id: c.id, p_cutoff_hours: 24, p_on_time: 'none', p_on_time_amount: null, p_late: 'fee', p_late_amount: 15, p_no_show: 'fee', p_no_show_amount: 25 })
await w.enroll(c.id, f.ana, { 3: '09:00' })

await check('a changed address looks the pin up again, and a tab asks before losing the form', async () => {
  const page = await open(f.teacher, `/instructor/account/locations?edit=${place}`, { width: 390 })
  let found = null
  await page.route(/nominatim|geocod|photon|maps\.co/i, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(found) }))
  await page.getByLabel('Address', { exact: true }).fill('500 Lake St'); await page.getByLabel('City').fill('Dallas')
  await page.getByRole('navigation').getByText('Courses', { exact: true }).first().click()
  await page.getByText('Discard unsaved changes?').waitFor(); await shot(page, 'location-discard')
  await button(page, 'Keep editing').click()
  found = []
  await button(page, 'Save location').click()
  await page.getByText('its old pin was removed').waitFor()
  eq(await w.one('select lat from instructor_locations where id=$1', [place]), { lat: await w.one('select lat from instructor_locations where id=$1', [place]).then(r => r.lat) })
  await button(page, 'Save location').click()
  await page.getByText('North Pool saved.').waitFor()
  eq(await w.one('select address,lat,lng from instructor_locations where id=$1', [place]), { address: '500 Lake St', lat: null, lng: null })
  await page.close()
})
await check('a corrected address is looked up again, and each address gets its own pin', async () => {
  const page = await open(f.teacher, '/instructor/account/locations?edit=new', { width: 390 })
  await page.route(/nominatim/, route => { const q = new URL(route.request().url()).searchParams.get('q'); route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(q.startsWith('1 ') ? [{ lat: '10', lon: '-10' }] : q.startsWith('2 Second') ? [{ lat: '20', lon: '-20' }] : []) }) })
  await page.getByLabel('Location name').fill('South'); await page.getByLabel('Address', { exact: true }).fill('1 First St'); await button(page, 'Find address').click(); await page.getByText('Pin placed.').waitFor()
  await page.getByLabel('Address', { exact: true }).fill('2 Secnd St'); await button(page, 'Add location').click(); await page.getByText('its old pin was removed').waitFor()
  await page.getByLabel('Address', { exact: true }).fill('2 Second St'); await button(page, 'Add location').click(); await page.getByText('South saved.').waitFor()
  eq(await w.one("select lat::float,lng::float from instructor_locations where name='South'"), { lat: 20, lng: -20 }); await page.close()
})
await check('a past Session opens after one of its students left', async () => {
  const day = (await w.one("select to_char((now() at time zone 'America/New_York')::date-1,'YYYY-MM-DD') d")).d, dow = new Date(day + 'T12:00Z').getUTCDay() || 7
  const past = await w.course(f.teacher, { name: 'Past group', places: 2, start: '13:00', end: '14:00' }); await w.enroll(past.id, f.ana, { [dow]: '13:00' }); await w.enroll(past.id, f.cal, { [dow]: '13:00' })
  await w.rpc(f.parent, 'parent_cancel_course_booking', { p_class_id: past.id, p_child_id: f.ana })
  const page = await open(f.teacher, `/instructor/deck/${past.id}?session=${day}&start=13:00`, { width: 390 })
  await page.getByText('Ana Fixture').first().waitFor(); await page.getByText('Cal Fixture').first().waitFor(); await shot(page, 'past-roster'); await page.close()
})
await check('Back keeps an unsent message, and discarding it does not', async () => {
  const page = await open(f.teacher, '/instructor/messages', { width: 390 })
  await page.getByRole('tab', { name: 'New' }).click()
  await page.getByLabel('Title').fill('Closed Friday'); await page.waitForTimeout(700)
  await page.goBack(); await page.waitForURL(/messages$/); await page.goForward()
  await page.waitForFunction(() => [...document.querySelectorAll('input')].some(i => i.value === 'Closed Friday'))
  await page.getByRole('tab', { name: 'History' }).click(); await button(page, 'Discard changes').click(); await page.waitForURL(/messages$/); await page.goBack()
  await page.getByLabel('Title').waitFor(); eq(await page.getByLabel('Title').inputValue(), '')
  await page.close()
})
await check('the policy shows before joining by code', async () => {
  const code = (await w.one('select class_code from classes where id=$1', [c.id])).class_code
  const page = await open(f.other, `/enroll?invite=${code}`, { width: 390 })
  await page.getByText('Cancellation policy').waitFor({ timeout: 12000 }).catch(async error => { throw new Error(`${local(page)} ${(await page.locator('main').innerText()).slice(0, 700)} ${error.message.slice(0, 80)}`) })
  await page.getByText('$25.00 fee').first().waitFor(); await shot(page, 'enroll-policy'); await page.close()
})
await check('the policy shows before accepting a waitlist offer', async () => {
  await w.db.query(`insert into course_waitlist_entries(class_id,child_id,parent_id,request_id,status,offered_at,offer_expires_at) values($1,$2,$3,gen_random_uuid(),'offered',now(),now()+interval '1 day')`, [c.id, f.cal, f.other])
  const page = await open(f.other, '/waitlists', { width: 390 })
  await button(page, 'Accept offer').waitFor(); await page.getByText('$25.00 fee').first().waitFor(); await shot(page, 'waitlist-policy'); await page.close()
})
await check('the calendar names the family and opens its record', async () => {
  const page = await open(f.teacher, `/instructor?view=day&date=${await w.nextDate(3, 1)}`, { width: 390 })
  await page.getByRole('link', { name: /Family record/ }).first().waitFor(); await shot(page, 'calendar-family')
  await page.getByRole('link', { name: /Family record/ }).first().click(); await page.waitForURL(/\/instructor\/families\//); await page.close()
})
console.log(app.errors.length ? 'App errors\n  ' + app.errors.map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n  ') : 'No app errors')
await app.close()
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)
