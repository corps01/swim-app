// Booking answers, cancelled courses, shorter seasons, booking dates and the inbox after migration 71, in the real
// client on a disposable database. Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { migrationSql } from './pg-lab.mjs'
import { demoWorld, plus } from './demo-world.mjs'
const eq = assert.deepEqual, shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const app = await appLab(), w = app.world, d = await demoWorld(w)
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; await w.db.query('rollback').catch(() => {}); console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 14).join('\n       ')}`) } }
const open = async (...args) => { const page = await app.open(...args); page.setDefaultTimeout(20000); return page }
const shot = async (page, name) => { await app.settle(page); const l = await app.layout(page); if (l.overflow > 0) throw new Error(name + ' is too wide'); if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) }
const ask = (user, child, course, day, start, price = 45) => w.rpc(user, 'request_course_booking', { p_course: course.id, p_rule: course.rules[day], p_time: start, p_student: child, p_expected_price: price, p_accepted: true })
const review = (id, action, note) => w.rpc(d.teacher, 'review_booking_request', { p_request_id: id, p_action: action, p_instructor_note: note ?? null })
const booking = id => w.one('select status,instructor_note as note from booking_requests where id=$1', [id])
const notices = (user, type) => w.rows('select title,body,metadata from notifications where user_id=$1 and type=$2 order by created_at,id', [user, type])
const dayName = n => ['', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][n]
const lily = await w.student(d.fresh, 'Lily', 'Chen', '2020-05-05'), day = d.others[1]

await check('the instructor sees every waiting request, and each opens on Requests', async () => {
  eq([await w.rpc(d.teacher, 'count_instructor_requests'), await w.rpc(d.newTeacher, 'count_instructor_requests')], [2, 0])
  for (const width of [390, 1280]) {
    const page = await open(d.teacher, '/notifications', { width })
    await page.getByText('2 requests to review').waitFor(); await shot(page, `instructor-inbox-${width}`)
    await page.getByText('2 requests to review').click(); await page.waitForURL(/\/instructor\/requests$/); await page.close()
  }
  const page = await open(d.teacher, '/notifications', { width: 390 })
  await page.getByRole('button', { name: /Booking request Zoe Patel/ }).first().click()
  await page.waitForURL(url => url.pathname === '/instructor/requests' && url.searchParams.get('request') === d.pending.id); await page.close()
})
await check('a declined booking says which one, and opens with the reason', async () => {
  const b = await ask(d.fresh, lily, d.starter, day, '11:00'); await review(b.id, 'decline', 'Lane is full that hour')
  const [notice] = await notices(d.fresh, 'closed')
  eq([notice.title, notice.body], ['Booking closed', `Lily Chen · Beginner Water Safety · ${dayName(day)} at 11:00 AM`])
  const page = await open(d.fresh, '/notifications', { width: 390 })
  await shot(page, 'closed-notice'); await page.getByText('Booking closed').first().click()
  await page.waitForURL(url => url.searchParams.get('booking') === b.id); await page.getByText('Lane is full that hour').first().waitFor(); await shot(page, 'closed-booking'); await page.close()
})
await check('approval says what is due, and leaving is not a refusal', async () => {
  const b = await ask(d.fresh, lily, d.starter, day, '11:00'); await review(b.id, 'approve')
  const [notice] = await notices(d.fresh, 'accepted'); eq([notice.title, notice.body], ['Booking approved: payment due', 'Lily Chen · Beginner Water Safety · $45.00 to pay'])
  const text = async () => (await w.one("select private.message_text(n,'push') v from notifications n where user_id=$1 and type='accepted' limit 1", [d.fresh])).v.body
  assert.match(await text(), /To pay: \$45\.00/)
  const page = await open(d.fresh, '/notifications', { width: 390 }); await page.getByText('Booking approved: payment due').click(); await page.waitForURL(url => url.searchParams.get('booking') === b.id); await page.close()
  const before = (await notices(d.fresh, 'closed')).length
  await w.rpc(d.fresh, 'parent_cancel_course_booking', { p_class_id: d.starter.id, p_child_id: lily })
  eq([await booking(b.id), (await notices(d.fresh, 'closed')).length], [{ status: 'declined', note: 'You left this course.' }, before])
  const again = await ask(d.fresh, lily, d.starter, day, '11:00'); await review(again.id, 'approve'); await w.rpc(d.teacher, 'retire_course_enrollment', { cid: d.starter.id, child: lily }).catch(() => w.db.query("update child_instructor_relationships set status='inactive' where child_id=$1", [lily]))
  eq(await booking(again.id), { status: 'declined', note: 'This enrollment ended.' })
})
await check('a family withdraws its own waiting request once, and nobody else can', async () => {
  const b = await ask(d.fresh, lily, d.starter, day, '11:00'), closed = (await notices(d.fresh, 'closed')).length, take = (id, user = d.fresh) => w.rpc(user, 'withdraw_booking_request', { p_id: id })
  await assert.rejects(take(b.id, d.sam), /not found/); await assert.rejects(take(b.id, d.teacher), /not found/); await assert.rejects(take(b.id, null), /permission denied/)
  await take(b.id); await take(b.id)
  eq([await booking(b.id), (await notices(d.fresh, 'closed')).length], [{ status: 'declined', note: 'Withdrawn by the family.' }, closed])
  await assert.rejects(take(d.paid.id, d.jordan), /already answered/)
  // The place it held goes back to the waitlist.
  const c = await w.course(d.teacher, { name: 'Held place', days: [2], capacity: 1, waitlist: true, start: '09:00', end: '09:30' }), held = await ask(d.fresh, lily, c, 2, '09:00', 40)
  await w.db.query("insert into course_waitlist_entries(class_id,child_id,parent_id,request_id,booking_id,status,offered_at,offer_expires_at) values($1,$2,$3,gen_random_uuid(),$4,'offered',now(),now()+interval '1 day')", [c.id, lily, d.fresh, held.id])
  await w.db.query("insert into course_waitlist_entries(class_id,child_id,parent_id,request_id,status,position) values($1,$2,$3,gen_random_uuid(),'waiting',1)", [c.id, d.ava, d.sam])
  await take(held.id); eq((await w.rows('select child_id,status from course_waitlist_entries where class_id=$1 order by status', [c.id])).map(e => [e.child_id === lily, e.status]), [[true, 'declined'], [false, 'offered']])
})
await check('booking dates apply to families, and requests sent in time can still be approved', async () => {
  const c = await w.course(d.teacher, { name: 'Window', days: [2], places: 4 }), first = await ask(d.fresh, lily, c, 2, '09:00', 40)
  const offer = async () => (await w.rpc(null, 'get_public_instructor_offerings', { p_instructor_id: d.teacher })).courses.find(x => x.id === c.id)
  assert.ok((await offer()).slots.length > 0)
  await w.db.query("update classes set booking_opens_at=now()-interval '9 days',booking_closes_at=now()-interval '1 day',age_min=3,age_max=6 where id=$1", [c.id])
  const shut = await offer(); eq(shut.slots, []); assert.ok(shut.booking_opens_at && shut.booking_closes_at)
  await assert.rejects(ask(d.sam, d.ava, c, 2, '09:30', 40)) // A new request is still refused.
  eq((await review(first.id, 'approve')).status, 'approved')
  const claim = id => w.db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]), enroll = async (user, child) => { await claim(user); try { await w.enroll(c.id, child) } finally { await claim('') } }
  await assert.rejects(enroll(d.sam, d.ava), /Booking for this course closed \w+ \d+, \d{4} at \d+:\d\d [AP]M\./)
  await enroll(d.teacher, d.ava)
  await assert.rejects(enroll(d.teacher, d.theo), /This course is for ages 3 to 6\./)
})
await check('a hidden location offers no public times, and the page has the business name', async () => {
  await w.db.query('update instructor_locations set is_public=false where id=$1', [d.club])
  const offer = (await w.rpc(null, 'get_public_instructor_offerings', { p_instructor_id: d.teacher })).courses
  eq([offer.find(c => c.id === d.refresher.id).slots.length, offer.find(c => c.id === d.starter.id).slots.length > 0], [0, true])
  const page = await w.rpc(null, 'get_public_instructor_page', { p_instructor_id: d.teacher })
  eq([page.business_name, page.courses.find(c => c.id === d.refresher.id).waitlist_enabled, page.courses.find(c => c.id === d.starter.id).waitlist_enabled], ['Blue Lane Swim', true, false])
})
await check('a credit with nothing paid or billed waits for the instructor', async () => {
  const state = async (child, on) => { const r = await w.rpc(d.sam, 'cancel_session_booking', { p_class_id: d.starter.id, p_child_id: child, p_date: on, p_start: '19:00' }); return [r.billing.state, r.billing.note] }
  eq(await state(d.ava, plus(d.today, 14)), ['needs_review', 'No payment found for this course.'])
  await w.db.query(`insert into billing_plans(enrollment_id,session_date,stages) select id,$3,'[{"name":"Session"}]' from child_instructor_relationships where class_id=$1 and child_id=$2`, [d.starter.id, d.ava, plus(d.today, 21)])
  eq(await state(d.ava, plus(d.today, 21)), ['recorded', null])
})
await check('a shorter season tells each family once', async () => {
  const count = async user => (await w.one("select count(*)::int n from notifications where user_id=$1 and type='course_changed' and metadata->>'class_id'=$2", [user, d.starter.id])).n
  const row = await w.one('select * from classes where id=$1', [d.starter.id]), days = Object.keys(d.starter.rules).map(Number)
  const save = until => w.rpc(d.teacher, 'update_class_with_schedule', { p_class_id: row.id, p_name: row.name, p_location: row.location, p_timezone: row.timezone, p_max_capacity: row.max_capacity,
    p_schedule: { days_of_week: days, start_time: '09:00', end_time: '20:00', slot_interval_minutes: 30, effective_from: plus(d.today, -28), effective_until: until, capacity_by_day: Object.fromEntries(days.map(x => [x, 2])) } })
  await save(plus(d.today, 70)); const was = [await count(d.jordan), await count(d.sam)]
  await save(plus(d.today, 40)); eq([await count(d.jordan), await count(d.sam)], was.map(n => n + 1))
  await save(plus(d.today, 80)); eq([await count(d.jordan), await count(d.sam)], was.map(n => n + 1))
})
await check('family notices name the student', async () => {
  for (const width of [390, 1280]) {
    const page = await open(d.jordan, '/notifications', { width }), text = await page.locator('main').innerText()
    for (const part of [/Attendance updated\s+Mia · Beginner Water Safety · .*\. Contact your instructor if this looks wrong\./, /Progress update\s+Mia · Beginner Water Safety/, /Signature required\s+(Mia|Theo) · Beginner Water Safety/]) assert.match(text, part)
    await shot(page, `family-inbox-${width}`); await page.close()
  }
})
await check('cancelling a course answers its requests, frees the weekly times and keeps the past', async () => {
  const past = async () => (await w.one('select count(*)::int n from private.student_sessions($1,$2,$3)', [d.starter.id, plus(d.today, -28), plus(d.today, -1)])).n, was = await past()
  const paid = await w.one("select count(*)::int n from booking_requests where course_id=$1 and status in ('approved','enrolled')", [d.starter.id])
  const next = (await w.one(`select min(s.starts_at) at from private.student_sessions($1,$2,$3,$4) s where s.starts_at>now() and not s.cancelled`, [d.starter.id, d.today, plus(d.today, 2), d.mia])).at
  assert.ok(was > 0 && paid.n > 0)
  await w.db.query("update classes set status='cancelled' where id=$1", [d.starter.id])
  eq([await booking(d.pending.id), await booking(d.paid.id)], [{ status: 'declined', note: 'This course was cancelled.' }, { status: 'declined', note: 'This course was cancelled.' }])
  eq(await w.one('select status,instructor_note as note from session_requests where id=$1', [d.single.id]), { status: 'declined', note: 'This course was cancelled.' })
  eq([(await w.one('select count(*)::int n from class_slot_assignments where class_id=$1', [d.starter.id])).n, await past()], [0, was])
  const [notice] = await notices(d.jordan, 'course_cancelled'); eq(new Date(notice.metadata.from.starts_at), next)
  eq((await notices(d.jordan, 'closed')).length, 0); assert.match((await notices(d.sam, 'closed')).at(-1).body, /Zoe Patel · Beginner Water Safety/); // Ava's Sessions just ended, so "your current Sessions stay" must not be sent.
  eq([(await notices(d.sam, 'schedule_declined')).length, (await notices(d.sam, 'course_cancelled')).length], [0, 1])
  const page = await open(d.teacher, '/notifications', { width: 390 }); await page.getByText('No requests to review').waitFor(); await page.close()
  const family = await open(d.sam, `/bookings?view=requests&request=${d.single.id}`, { width: 390 }); await family.getByText('This course was cancelled.').first().waitFor(); await shot(family, 'declined-request'); await family.close()
})
await check('the migration can run again, and clears courses cancelled before it', async () => {
  await w.db.query('alter table classes disable trigger z_close_cancelled_course')
  const c = await w.course(d.teacher, { name: 'Cancelled earlier', days: [6], places: 3, start: '06:00', end: '07:00' }), b = await ask(d.sam, d.ava, c, 6, '06:00', 40)
  await w.enroll(c.id, d.theo, { 6: '06:30' }); await w.db.query("update classes set status='cancelled' where id=$1", [c.id])
  eq((await booking(b.id)).status, 'pending_review')
  const sql = migrationSql('supabase/migrations/20261231000100_71_coherence.sql')
  await w.db.query('alter table classes enable trigger z_close_cancelled_course'); await w.db.query(sql); await w.db.query(sql)
  eq([await booking(b.id), (await w.one('select count(*)::int n from class_slot_assignments where class_id=$1', [c.id])).n], [{ status: 'declined', note: 'This course was cancelled.' }, 0])
})
await check('nothing failed in the background', async () => eq(app.errors, []))
await app.close()
console.log(failed ? `${failed} failed` : 'Coherence, database: all passed')
if (failed) process.exitCode = 1
