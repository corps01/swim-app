// Roster timing, check-ins by date, the account name and phone, Settings search and the instructor menu, in the real client.
// Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { demoWorld, plus, weekday } from './demo-world.mjs'
const eq = assert.deepEqual, shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const app = await appLab(), w = app.world
const extra = new URL('../../supabase/migrations/20261231000100_71_coherence.sql', import.meta.url)
if (existsSync(extra)) await w.db.query(readFileSync(extra, 'utf8')).catch(error => console.log('migration 71:', error.message))
const d = await demoWorld(w)
// app-lab answers a saved row with every column, while the real API returns only the ones asked for. Update rights stay as they are.
await w.db.query('grant select on profiles to authenticated')
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 8).join('\n       ')}`) } }
const open = async (...args) => { const page = await app.open(...args); page.setDefaultTimeout(20000); return page }
const shot = async (page, name) => { await app.settle(page); const l = await app.layout(page); if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); if (l.overflow > 0) throw new Error(name + ' is too wide') }
/** Both widths from one page, so each check opens the app once. */
const both = async (page, name) => { await page.setViewportSize({ width: 390, height: 844 }); await shot(page, name + '-390'); await page.setViewportSize({ width: 1280, height: 900 }); await shot(page, name + '-1280'); await page.setViewportSize({ width: 390, height: 844 }) }
const button = (page, name) => page.getByRole('button', { name, exact: true }), text = (page, value) => page.getByText(value, { exact: false }).first()
const { dow, others, today } = d

await check('attendance waits for the day of the Session, and an early mark can be cleared', async () => {
  const day = await d.next(others[3]), count = async () => (await w.one('select count(*)::int n from attendance_logs where session_date=$1', [day])).n
  await w.db.query("insert into attendance_logs(child_id,class_id,session_date,mark,marked_by) values($1,$2,$3,'present',$4)", [d.theo, d.starter.id, day, d.teacher])
  const page = await open(d.teacher, `/instructor/deck/${d.starter.id}?date=${day}`)
  await text(page, 'Attendance opens on').waitFor()
  for (const name of ['Present', 'Absent']) for (const item of await page.getByRole('group', { name: /^Attendance for/ }).getByRole('button', { name }).all()) eq(await item.isDisabled(), true)
  await both(page, 'future-roster')
  await page.getByRole('button', { name: 'Clear attendance for Theo Lee' }).click(); await text(page, 'No attendance recorded.').waitFor()
  eq(await count(), 0); await page.close()
})
await check('a past roster says no check-in was submitted, not that one is due', async () => {
  const page = await open(d.teacher, `/instructor/deck/${d.starter.id}?date=${plus(today, -7)}`)
  await text(page, 'No check-in was submitted for this Session.').waitFor()
  eq(await page.getByText('check-in is due').count(), 0); eq(await page.getByText('Attendance opens on').count(), 0); await both(page, 'past-roster'); await page.close()
})
await check('course check-ins list only the students booked that day', async () => {
  const page = await open(d.teacher, `/instructor/courses/${d.starter.id}?tab=forms&date=${today}`), list = page.getByRole('region', { name: 'Daily check-in' })
  await list.getByText('Ava Patel').waitFor(); await list.getByText('Mia Lee').waitFor(); eq(await list.getByText('Theo Lee').count(), 0); await both(page, 'course-forms')
  const guest = await d.next(others[3])
  await list.getByLabel('Check-in date').fill(guest); await list.getByText('Theo Lee').waitFor(); eq(await list.getByText('Mia Lee').count(), 0)
  const empty = plus(today, [1, 2, 3, 4, 5, 6].find(n => ![dow, others[1], others[3]].includes(weekday(plus(today, n)))))
  await list.getByLabel('Check-in date').fill(empty); await list.getByText('No Sessions on this date').waitFor(); await page.close()
})
await check('a corrected name reaches the header, Account and families', async () => {
  const page = await open(d.teacher, '/instructor/account', { width: 1280 })
  await text(page, 'Not shown to families in the app.').waitFor(); await text(page, 'can’t be changed here yet').waitFor()
  await button(page, 'Edit name').click(); await page.getByLabel('Name', { exact: true }).fill('   '); await button(page, 'Save name').click(); await text(page, 'Enter your name.').waitFor()
  await page.getByLabel('Name', { exact: true }).fill('  Maya  Torres-Reed '); await button(page, 'Save name').click()
  await page.getByRole('heading', { name: 'Maya Torres-Reed' }).waitFor(); await page.locator('aside').getByText('Maya Torres-Reed').waitFor()
  eq((await w.one('select full_name from profiles where id=$1', [d.teacher])).full_name, 'Maya Torres-Reed'); await both(page, 'account'); await page.close()
  const family = await open(null, `/learn/${d.teacher}`); await text(family, 'Maya Torres-Reed').waitFor(); await family.close()
})
await check('a phone number has to look like one, and texts can start from it', async () => {
  const page = await open(d.sam, '/account?edit=phone')
  await page.getByLabel('Phone number').fill('not a number'); await button(page, 'Save phone').click(); await text(page, 'Enter a phone number with 7 to 15 digits.').waitFor()
  await page.getByLabel('Phone number').fill('+1 (555) 010-7788 ext. 4'); await button(page, 'Save phone').click(); await button(page, 'Edit phone number').waitFor(); await both(page, 'parent-account')
  eq((await w.one('select phone from profiles where id=$1', [d.sam])).phone, '+1 (555) 010-7788 ext. 4')
  await w.db.query("update profiles set phone='+1 555 010 7788' where id=$1", [d.sam])
  await page.goto(app.url + '/settings?tab=notifications'); await button(page, 'Add a phone number').click(); await text(page, 'Your Account number does not change.').waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('input[type=tel]')].some(item => item.value === '+1 555 010 7788'))
  await page.getByRole('switch', { name: 'Use quiet hours' }).waitFor()
  const quiet = page.getByRole('region', { name: 'Quiet hours' }), title = await quiet.getByRole('heading').boundingBox(), knob = await quiet.locator('label:has([role=switch])').boundingBox()
  assert(Math.abs(title.y + title.height / 2 - knob.y - knob.height / 2) < 6, 'the switch sits beside its heading'); if (shots) { await quiet.getByRole('heading').evaluate(item => item.scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${shots}/quiet-hours.png` }) } await both(page, 'notification-settings'); await page.close()
})
await check('Settings search finds receipts, policies, gate codes, waitlists and prices', async () => {
  const page = await open(d.teacher, '/settings'); await both(page, 'settings')
  for (const [query, row] of [['receipt', 'Invoices & receipts'], ['invoice', 'Invoices & receipts'], ['policy', 'Course rules and prices'], ['cancellation', 'Course rules and prices'], ['waitlist', 'Course rules and prices'], ['price', 'Course rules and prices'], ['gate code', 'Locations']]) {
    await page.getByLabel('Search settings').fill(query); await page.getByRole('button', { name: row }).waitFor()
  }
  await page.close()
})
await check('the student page asks before a text and names what Edit course changes', async () => {
  const page = await open(d.teacher, `/instructor/swimmers/${d.mia}/activity`)
  const edit = page.getByRole('button', { name: /^Edit course: / }); await edit.waitFor(); assert.match(await edit.innerText(), /Edit course$/); eq(await page.getByRole('checkbox').count(), 0); await both(page, 'student')
  await button(page, 'Text parent').click(); const link = page.getByRole('link', { name: 'Yes, open messages' }); await link.waitFor(); await shot(page, 'student-text')
  eq(await link.getAttribute('href'), 'sms:+15550102233'); await page.close()
})
await check('the menu says Calendar, and message tabs fit a small phone', async () => {
  const page = await open(d.teacher, '/instructor'); await page.getByRole('navigation').getByRole('button', { name: 'Calendar' }).waitFor(); await both(page, 'calendar')
  await page.goto(app.url + '/instructor/messages')
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 }); await page.getByRole('tab', { name: 'Reminders' }).waitFor()
    const tight = await page.getByRole('tab').evaluateAll(tabs => tabs.filter(tab => { const range = document.createRange(); range.selectNodeContents(tab); const inner = range.getBoundingClientRect(), box = tab.getBoundingClientRect(); return inner.left < box.left + 3 || inner.right > box.right - 3 }).map(tab => tab.textContent))
    eq(tight, []); await shot(page, `messages-${width}`)
  }
  await page.setViewportSize({ width: 1280, height: 900 }); await shot(page, 'messages-1280')
  await page.goto(app.url + '/instructor/progress/queue'); await app.settle(page); eq(await page.getByRole('navigation', { name: /breadcrumb/i }).getByText('Log progress').count(), 0); await page.close()
})
await check('a new instructor is told to share the course code', async () => {
  const c = await w.course(d.newTeacher, { name: 'First course' }), page = await open(d.newTeacher, `/instructor/courses/${c.id}`)
  await button(page, 'Add student').click(); await text(page, 'You have no students yet.').waitFor(); await both(page, 'first-course'); await page.close()
})
await check('the family view dims actions that do nothing', async () => {
  const page = await open(d.teacher, `/instructor/families/${d.jordan}/preview`), move = page.getByRole('button', { name: /^Reschedule/ }).first()
  await move.waitFor(); eq(await move.evaluate(item => getComputedStyle(item).opacity), '0.5'); await both(page, 'family-view'); await page.close()
})
console.log(app.errors.length ? 'App errors\n  ' + app.errors.map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n  ') : 'No app errors')
await app.close()
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)
