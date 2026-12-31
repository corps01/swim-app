// What a family sees must agree on every screen: requests, declines, waitlist offers, prices, times and the public page.
// Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { demoWorld } from './demo-world.mjs'
const shots = process.env.SHOTS, migration = 'supabase/migrations/20261231000100_71_coherence.sql'
if (shots) mkdirSync(shots, { recursive: true })
// Safe to replay, so this works whether or not the running server already has it.
if (existsSync(migration)) process.env.EXTRA_SQL ??= migration
const app = await appLab({ build: process.env.BUILD !== '0' }), w = app.world
const d = await demoWorld(w), sql = (text, args) => w.db.query(text, args)
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 12).join('\n       ')}`) } }
const wide = Number(process.env.WIDTH) || 390
const page = async (user, path) => { const p = await app.open(user, path, { width: wide }); p.setDefaultTimeout(20000); return p }
/** The settled text of one screen, with an optional screenshot. */
const read = async (user, path, name) => {
  const p = await page(user, path); await app.settle(p)
  const l = await app.layout(p); if (l.overflow > 0) throw new Error(path + ' is too wide')
  if (shots && name) await p.screenshot({ path: `${shots}/${name}-${wide}.png`, fullPage: true })
  const text = await p.locator('body').innerText(); await p.close(); return text
}
const has = (text, ...wanted) => { for (const want of wanted) assert.ok(want instanceof RegExp ? want.test(text) : text.includes(want), `missing ${want} in:\n${text.slice(0, 1500)}`) }
const lacks = (text, ...no) => { for (const bad of no) assert.ok(!(bad instanceof RegExp ? bad.test(text) : text.includes(bad)), `should not say ${bad}:\n${text.slice(0, 1500)}`) }

const riley = d.fresh, lily = await w.student(riley, 'Lily', 'Chen', '2020-05-05')
const ask = (user, kind, items) => w.rpc(user, 'submit_schedule_change', { p_key: crypto.randomUUID(), p_kind: kind, p_items: JSON.stringify(items), p_accepted: true })
const book = (user, child, course, day, time, price) => w.rpc(user, 'request_course_booking', { p_course: course.id, p_rule: course.rules[day], p_time: time, p_student: child, p_expected_price: price, p_accepted: true })
const day = d.others[1]

await check('a new family sees prices and formats the same way', async () => {
  const list = await read(riley, '/enroll', 'directory'); has(list, '$45.00 once for the weekly time', 'Group', 'Private'); lacks(list, 'per booking', 'Semi-Private')
  const p = await page(riley, `/enroll?instructor=${d.teacher}&offering=${d.starter.id}&childId=${lily}`); await app.settle(p)
  has(await p.locator('main').innerText(), '$45.00 once for the weekly time', 'Group'); await p.close()
})
let request
await check('a one-time request is on Today, Courses, Students and Requests, with its price', async () => {
  const date = await w.nextDate(d.others[3], 1), pick = [lily, d.starter.id, date, '12:00'].join('~')
  const p = await page(riley, `/bookings/schedule?kind=one_time&childId=${lily}&courseId=${d.starter.id}&pick=${pick}&step=review`)
  await p.getByText('$45.00 per Session. Your instructor will tell you how to pay.').waitFor()
  if (shots) await p.screenshot({ path: `${shots}/review-dated-${wide}.png`, fullPage: true })
  await p.close()
  request = await ask(riley, 'one_time', [{ child: lily, class: d.starter.id, date, start: '12:00' }])
  const today = await read(riley, '/', 'today-waiting'); has(today, 'Waiting for approval', 'Nothing scheduled today'); lacks(today, 'Find a course for Lily')
  const courses = await read(riley, '/courses', 'courses-waiting'); has(courses, 'Waiting for approval'); lacks(courses, 'No courses yet')
  has(await read(riley, '/swimmers'), 'Waiting for approval'); has(await read(riley, `/swimmers/${lily}?tab=courses`), 'Waiting for approval')
  const mine = await read(riley, '/bookings?view=requests'); has(mine, 'Waiting for approval', 'Withdraw request')
})
await check('an approved single Session never waits for a weekly time', async () => {
  await w.rpc(d.teacher, 'review_schedule_request', { p_id: request.id, p_action: 'approve' })
  for (const path of ['/courses', `/swimmers/${lily}?tab=courses`, `/swimmers/${lily}/edit`, '/bookings?view=courses', `/swimmers/${lily}/courses/${d.starter.id}`]) {
    const text = await read(riley, path, path.endsWith('edit') ? 'edit-student' : undefined); has(text, 'Single Sessions'); lacks(text, 'Time not assigned', 'will assign a session time', 'contact your instructor')
  }
})
await check('a weekly booking can be withdrawn, and says so', async () => {
  const booking = await book(riley, lily, d.starter, day, '10:30', 45)
  has(await read(riley, '/'), 'Waiting for approval')
  const p = await page(riley, '/bookings?view=requests'); const asks = p.getByRole('button', { name: 'Withdraw request' })
  await asks.click(); await p.getByRole('button', { name: 'Keep request' }).waitFor(); await asks.click()
  await p.getByText('You withdrew this request.').waitFor(); await app.settle(p)
  if (shots) await p.screenshot({ path: `${shots}/requests-withdrawn-${wide}.png`, fullPage: true })
  const text = await p.locator('main').innerText(); has(text, 'Withdrawn'); lacks(text, 'Instructor’s note', 'Not approved'); await p.close()
  assert.equal((await w.one('select status from booking_requests where id=$1', [booking.id])).status, 'declined')
  lacks(await read(riley, '/'), 'Waiting for approval')
})
await check('a declined booking keeps its reason in Requests and opens its details', async () => {
  const booking = await book(riley, lily, d.starter, day, '11:30', 45)
  await w.rpc(d.teacher, 'review_booking_request', { p_request_id: booking.id, p_action: 'decline', p_instructor_note: 'Mornings are for beginners.' })
  const text = await read(riley, '/bookings?view=requests', 'requests-declined'); has(text, 'Not approved', 'Instructor’s note: Mornings are for beginners.')
  const p = await page(riley, '/bookings?view=requests'); await p.getByRole('button', { name: 'View details' }).first().click(); await p.waitForURL(/booking=/)
  await p.getByText('Mornings are for beginners.').first().waitFor(); await p.close()
  lacks(await read(riley, '/'), 'Waiting for approval', 'payment due')
})
await check('an approved booking is due on Today and shows its one price on the course', async () => {
  const booking = await book(riley, lily, d.starter, day, '12:30', 45)
  await w.rpc(d.teacher, 'review_booking_request', { p_request_id: booking.id, p_action: 'approve' })
  has(await read(riley, '/'), 'Approved: payment due'); has(await read(riley, '/bookings?view=requests'), 'Payment due')
  const course = await read(riley, `/swimmers/${lily}/courses/${d.starter.id}`, 'course-booking-price'); has(course, 'Booking price', '$45.00 once for the weekly time'); lacks(course, 'Price per Session')
})
await check('leaving a course ends the booking without blaming the instructor', async () => {
  await w.rpc(riley, 'parent_cancel_course_booking', { p_class_id: d.starter.id, p_child_id: lily })
  const text = await read(riley, '/bookings?view=requests', 'requests-left'); has(text, 'Ended', 'You left this course.'); lacks(text, 'Instructor’s note: You left')
  lacks(await read(riley, '/'), 'payment due')
})
await check('a special price is the price on the course page', async () => {
  const enrollment = (await w.one('select id from child_instructor_relationships where class_id=$1 and child_id=$2', [d.starter.id, d.ava])).id
  await w.rpc(d.teacher, 'save_student_price', { eid: enrollment, price: 30, curr: 'USD', reason: '', expected_revision: 0 })
  const text = await read(d.sam, `/swimmers/${d.ava}/courses/${d.starter.id}`, 'course-own-price'); has(text, '$30.00'); lacks(text, '$45.00\n')
})
await check('a course everyone attends together shows its time', async () => {
  for (const path of ['/courses', `/swimmers/${d.theo}?tab=courses`, `/swimmers/${d.theo}/edit`, `/swimmers/${d.theo}/courses/${d.clinic.id}`]) { const text = await read(d.jordan, path); has(text, /10:00.AM/); lacks(text, 'Time not assigned') }
})
await check('a full course offers the waitlist instead of times that are refused', async () => {
  const p = await page(riley, `/bookings/schedule?kind=weekly&childId=${lily}&courseId=${d.refresher.id}`)
  await p.getByText('This course is full for weekly times').waitFor(); await app.settle(p)
  if (shots) await p.screenshot({ path: `${shots}/weekly-full-${wide}.png`, fullPage: true })
  await p.getByRole('button', { name: 'Join waitlist' }).click(); await p.waitForURL(/\/enroll/); await p.getByRole('heading', { name: 'Private Refresher' }).last().waitFor(); await p.getByText('Join waitlist', { exact: true }).first().waitFor(); await p.close()
})
await check('a held place is on Today, Courses and Requests until it is answered', async () => {
  await sql("insert into course_waitlist_entries(class_id,child_id,parent_id,request_id,status,offered_at,offer_expires_at) values($1,$2,$3,gen_random_uuid(),'offered',now(),now()+interval '1 day')", [d.refresher.id, lily, riley])
  const today = await read(riley, '/', 'today-offer'); has(today, 'A place is held for Lily Chen until'); lacks(today, 'Find a course for Lily')
  has(await read(riley, '/courses'), 'A place is held for Lily'); has(await read(riley, '/bookings?view=requests'), 'A place is held for Lily')
})
await check('the invite shows ages, and an enrolled student is not enrolled twice', async () => {
  await sql('update classes set age_min=3,age_max=8 where id=$1', [d.starter.id])
  const code = (await w.one('select class_code from classes where id=$1', [d.starter.id])).class_code
  const p = await page(d.jordan, `/enroll?invite=${code}&childId=${d.mia}`)
  await p.getByText('Mia Lee is already enrolled.').waitFor(); await p.getByText('For ages 3 to 8').waitFor(); await app.settle(p)
  if (shots) await p.screenshot({ path: `${shots}/invite-enrolled-${wide}.png`, fullPage: true })
  assert.equal(await p.getByRole('button', { name: /^Enroll/ }).count(), 0)
  await p.getByRole('button', { name: 'Open course' }).click(); await p.waitForURL(new RegExp(`${d.mia}/courses/${d.starter.id}`)); await p.close()
  const other = await page(riley, `/enroll?invite=${code}&childId=${lily}`); await other.getByRole('button', { name: /^Enroll Lily/ }).waitFor(); await other.close()
})
await check('the public page says how each course can be joined', async () => {
  const text = await read(null, `/learn/${d.teacher}`, 'public'); has(text, 'Blue Lane Swim', 'Join with a code', 'Ask your instructor for the course code to join.', 'Join waitlist', '$45.00 once for the weekly time', '$30.00 per Session')
  await sql("update classes set booking_closes_at=now()-interval '1 day' where id=$1", [d.starter.id]); has(await read(null, `/learn/${d.teacher}`), 'Bookings closed')
  await sql("update classes set booking_closes_at=null,booking_opens_at=now()+interval '9 days' where id=$1", [d.starter.id]); has(await read(null, `/learn/${d.teacher}`), /Opens on \w/)
  await sql('update classes set booking_opens_at=null where id=$1', [d.starter.id])
})
console.log(app.errors.length ? 'App errors\n  ' + app.errors.map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n  ') : 'No app errors')
await app.close()
if (failed) process.exitCode = 1
