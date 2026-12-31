// Setting up a business: from an empty account to a course families can book, and the edits that follow.
// Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { demoWorld, plus } from './demo-world.mjs'
const eq = assert.deepEqual, shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const app = await appLab({ build: true }), w = app.world
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 9).join('\n       ')}`) } }
const open = async (...args) => { const page = await app.open(...args); page.setDefaultTimeout(20000); return page }
const shot = async (page, name) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 }); await app.settle(page)
    const l = await app.layout(page)
    if (shots) await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true })
    if (l.overflow > 0) throw new Error(`${name} is too wide at ${width}`)
    if (width === 390 && l.small.length) console.log(`       small targets on ${name}: ${l.small.join(', ')}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const course = (id, tail = '') => `/instructor/courses/${id}${tail}`

const latest = new URL('../../supabase/migrations/20261231000100_71_coherence.sql', import.meta.url)
try {
  if (existsSync(latest)) await w.db.query(readFileSync(latest, 'utf8'))
  const d = await demoWorld(w), row = (id, fields) => w.one(`select ${fields} from classes where id=$1`, [id])
  let made

  await check('a new instructor gets from nothing to a bookable course', async () => {
    const page = await open(d.newTeacher, '/instructor/courses', { width: 390 })
    await button(page, 'Create course').first().click()
    await page.getByLabel('Course name').fill('Minnows')
    await button(page, 'Mon').click()
    await page.getByText('First Session starts').waitFor(); await page.getByText('Last Session ends by').waitFor()
    await page.getByLabel('Season start (optional)').fill(plus(d.today, 1)); await page.getByLabel('Season end (optional)').fill(plus(d.today, 60))
    await page.locator('#price').fill('1200')
    await button(page, 'Manage types').click()
    await page.getByLabel('Course type name').fill('Starter'); await page.getByLabel(/Default Session length/).selectOption('15'); await button(page, 'Add Course type').click()
    await page.waitForFunction(() => document.querySelector('#course-type')?.selectedOptions[0]?.text === 'Starter')
    eq(await page.locator('#slot-interval').inputValue(), '15')
    await button(page, 'Add new location').click()
    await page.getByLabel('Location name').fill('Hill Pool'); await button(page, 'Add location').click()
    await page.waitForFunction(() => document.querySelector('#course-location')?.selectedOptions[0]?.text === 'Hill Pool')
    eq([await page.getByLabel('Course name').inputValue(), await page.locator('#course-type').evaluate(e => e.selectedOptions[0].text)], ['Minnows', 'Starter'])
    await shot(page, 'create')
    await button(page, 'Create course & share').click(); await page.getByText('Invite parents').waitFor()
    made = (await w.one("select id from classes where name='Minnows'")).id
    eq((await row(made, 'payment_schedule')).payment_schedule, null)

    await page.goBack(); await page.waitForURL(/\/instructor\/courses$/)
    eq((await w.one("select count(*)::int n from classes where name='Minnows'")).n, 1)

    await page.getByText('Minnows').first().click()
    await button(page, 'Public booking · Off').click(); await page.getByText('Publish your public page with this course on it first.').waitFor(); await shot(page, 'booking-blocked')
    await button(page, 'Open public page').click()
    await page.getByLabel('Minnows').check(); await page.getByText('Hidden until you turn on Public booking.').waitFor()
    await page.getByLabel('Make my page publicly accessible').check(); await button(page, 'Save public page').click()
    await page.getByText(/families can’t see Minnows yet/).waitFor(); await shot(page, 'public-page-hidden')
    await button(page, 'Open Minnows').click()
    await button(page, 'Public booking · Off').click(); await button(page, 'Open to public booking').click()
    await page.getByText('Families can find this course').waitFor(); await shot(page, 'booking-on')
    const found = await w.rpc(d.fresh, 'discover_booking_courses', {})
    assert.ok([found].flat(2).some(c => (c.discover_booking_courses ?? c).name === 'Minnows'), 'families find it')
    eq((await w.one('select c.facility_id is not null linked,l.is_public from classes c join instructor_locations l on l.id=c.facility_id where c.id=$1', [made])), { linked: true, is_public: true })
    await page.close()
  })

  await check('a hidden location warns first, and the course then says why it is not visible', async () => {
    const page = await open(d.newTeacher, '/instructor/account/locations', { width: 390 })
    await button(page, 'Edit Hill Pool').click()
    await page.getByLabel('Show this location on my public pages').uncheck()
    await page.getByText('Families will not be able to find or book Minnows while this is off.').waitFor(); await shot(page, 'location-warning')
    await button(page, 'Save location').click(); await page.getByText('Hill Pool saved.').waitFor()
    await page.goto(app.url + course(made)); await button(page, 'Public booking · Not visible').click()
    await page.getByText('Hill Pool is hidden from your public pages.').waitFor(); await shot(page, 'booking-not-visible')
    await button(page, 'Show this location').click(); await page.getByText('Families can find this course').waitFor()
    await page.close()
  })

  await check('an unrelated edit keeps the Session length and adds no payment schedule', async () => {
    const page = await open(d.teacher, course(d.starter.id, '/edit'), { width: 390 })
    await page.getByLabel('Course name').fill('Water Safety'); await page.locator('#course-type').selectOption({ label: 'Refresher' })
    await button(page, 'Save').click(); await page.getByText('Course saved.').waitFor()
    eq(await row(d.starter.id, 'name,slot_interval_minutes::int n,payment_schedule p,course_type_name t'), { name: 'Water Safety', n: 30, p: null, t: 'Refresher' })
    await page.getByRole('tab', { name: 'Payment', exact: true }).click()
    await page.locator('#payment-split-type').selectOption('fixed'); await page.locator('#payment-count').selectOption('3')
    eq(await page.locator('#payment-split-type').inputValue(), 'fixed'); assert.ok(Math.abs(Number(await page.locator('#installment-value-0').inputValue()) * 3 - (await page.locator('#payment-count').evaluate(() => Number(document.body.innerText.match(/Estimated Course total\s*\$([\d,.]+)/)[1].replaceAll(',', ''))))) < 0.05, 'the first amount follows'); await shot(page, 'payment-amounts')
    await button(page, 'Save').click(); await page.getByText('Course saved.').waitFor()
    const { p } = await row(d.starter.id, 'payment_schedule p')
    eq([p.kind, p.stages.length, Math.round(p.stages.reduce((n, s) => n + s.value, 0) * 100)], ['fixed', 3, Math.round(p.totalAmount * 100)])
    await page.close()
  })

  await check('a schedule nobody set up stays hidden from families', async () => {
    await w.db.query('update classes set payment_schedule=$2 where id=$1', [d.clinic.id, JSON.stringify({ kind: 'percent', totalAmount: 1935, estimatedSessionCount: 1, stages: [{ name: 'Payment 1', value: 100, dueRule: 'enrollment', daysBefore: 0 }] })])
    const { class_code } = await row(d.clinic.id, 'class_code')
    await w.student(d.fresh, 'Kai', 'Chen', '2020-01-01')
    const page = await open(d.fresh, `/enroll?invite=${class_code}`, { width: 390 })
    await page.getByText('Stroke Clinic').first().waitFor(); await app.settle(page)
    assert.ok(!/Due now|Payment schedule/.test(await page.locator('main').innerText())); await page.close()
  })

  await check('a shorter season asks before booked Sessions go', async () => {
    const page = await open(d.teacher, course(d.starter.id, '/edit?tab=schedule'), { width: 390 })
    await page.getByLabel('Season end (optional)').fill(plus(d.today, 10)); await app.settle(page)
    await button(page, 'Save').click(); await page.getByText(/Sessions after .* will be removed for \d swimmers\. Families will be told\./).waitFor(); await shot(page, 'season-warning')
    await button(page, 'Keep editing').click()
    eq((await w.one("select max(effective_until)::text d from class_schedule_rules where class_id=$1", [d.starter.id])).d, plus(d.today, 70))
    await page.getByRole('tab', { name: 'Payment', exact: true }).click(); await page.locator('#payment-split-type').selectOption('percent')
    await button(page, 'Save').click(); await button(page, 'Save shorter season').click(); await page.getByText('Course saved.').waitFor()
    eq((await w.one("select max(effective_until)::text d from class_schedule_rules where class_id=$1", [d.starter.id])).d, plus(d.today, 10))
    await page.close()
  })

  await check('booking rules explain a problem, confirm a save and keep the policy deadline', async () => {
    const page = await open(d.teacher, course(d.starter.id, '/waitlist'), { width: 390 })
    await page.getByLabel('Minimum swimmer age').fill('9'); await page.getByLabel('Maximum swimmer age').fill('4')
    eq(await page.getByText(/cutoff/i).count(), 0)
    await button(page, 'Save booking rules').click(); await page.getByText('Minimum age can’t be above maximum age.').waitFor()
    await page.getByLabel('Maximum swimmer age').fill('12'); await page.getByLabel('Bookings open').fill('2027-05-02T09:00'); await page.getByLabel('Bookings close').fill('2027-05-01T09:00')
    await button(page, 'Save booking rules').click(); await page.getByText('Bookings must open before they close.').waitFor()
    await page.getByLabel('Bookings open').fill(''); await page.getByLabel('Bookings close').fill('')
    await button(page, 'Save booking rules').click(); await page.getByText('Booking rules saved.').waitFor()
    eq(await row(d.starter.id, 'age_min::int a,age_max::int b,cancellation_cutoff_hours::int h'), { a: 9, b: 12, h: 24 })
    await page.getByRole('button', { name: /^Cancel course/ }).click(); await page.getByText('All swimmers and their weekly times are removed.').waitFor(); await shot(page, 'booking-rules')
    await page.close()
  })

  await check('branding and the public page ask before losing changes', async () => {
    for (const [path, field] of [['/instructor/account/branding', 'Business name'], ['/instructor/account/public-page', 'Headline']]) {
      const page = await open(d.teacher, path, { width: 390 }), courses = () => page.getByRole('navigation').getByText('Courses', { exact: true }).first().click()
      await page.getByLabel(field).fill('Changed'); await courses()
      await page.getByText('Discard unsaved changes?').waitFor(); if (field === 'Headline') await shot(page, 'public-page-discard')
      await button(page, 'Keep editing').click(); eq(await page.getByLabel(field).inputValue(), 'Changed')
      await courses(); await button(page, 'Discard changes').click(); await page.waitForURL(/\/instructor\/courses$/); await page.close()
    }
  })

  await check('editing a course type far down the list shows the form', async () => {
    for (let i = 0; i < 10; i++) await w.db.query('insert into course_types(instructor_id,name) values($1,$2)', [d.teacher, `Type ${i}`])
    const page = await open(d.teacher, '/instructor/account/course-types', { width: 390 })
    await page.getByRole('button', { name: 'Edit', exact: true }).last().click()
    await page.waitForFunction(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return e.id === 'course-type-name' && r.top > 60 && r.bottom < innerHeight })
    await page.waitForTimeout(600); if (shots) await page.screenshot({ path: `${shots}/type-edit.png` }); await page.close()
  })

  await check('the form builder says what signing does', async () => {
    const page = await open(d.teacher, `/instructor/forms/${d.waiver}/edit`, { width: 390 })
    await page.getByText('Must be signed').first().waitFor(); await shot(page, 'form-builder'); await page.close()
  })
  console.log(app.errors.length ? 'App errors\n  ' + app.errors.map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n  ') : 'No app errors')
} finally { await app.close() }
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)
