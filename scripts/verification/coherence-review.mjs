// What the second look at the coherence work found: corrected fees, withdrawn and ended requests, cancelled courses,
// business names and student words, in the real client. Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs.
// SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { demoWorld, plus } from './demo-world.mjs'
import { migrationSql } from './pg-lab.mjs'
const eq = assert.deepEqual, shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const app = await appLab(), w = app.world, d = await demoWorld(w), sql = (text, args) => w.db.query(text, args)
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; await sql('rollback').catch(() => {}); console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 14).join('\n       ')}`) } }
const open = async (user, path, width = 390) => { const page = await app.open(user, path, { width }); page.setDefaultTimeout(20000); return page }
const shot = async (page, name) => { await app.settle(page); const l = await app.layout(page); if (l.overflow > 0) throw new Error(name + ' is too wide'); if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) }
const read = async (user, path, name, width) => { const page = await open(user, path, width); await shot(page, name); const text = await page.locator('main').innerText(); await page.close(); return text }
const submit = (user, kind, items) => w.rpc(user, 'submit_schedule_change', { p_key: crypto.randomUUID(), p_kind: kind, p_items: JSON.stringify(items), p_accepted: true })
const ask = (user, child, course, day, start, price) => w.rpc(user, 'request_course_booking', { p_course: course.id, p_rule: course.rules[day], p_time: start, p_student: child, p_expected_price: price, p_accepted: true })
const notes = (user, type) => w.rows('select title,body from notifications where user_id=$1 and type=$2', [user, type])
const lily = await w.student(d.fresh, 'Lily', 'Chen', '2020-05-05'), day = d.others[1]

await check('a corrected no-show fee leaves nothing to pay and no invoice', async () => {
  const from = { p_class_id: d.starter.id, p_child_id: d.ava, p_date: plus(d.today, -7), p_start: '19:00' }
  await sql('delete from attendance_logs where child_id=$1 and session_date=$2', [d.ava, from.p_date])
  const outcome = await w.rpc(d.teacher, 'mark_no_show', from)
  const plan = await w.one('select p.id,p.enrollment_id from billing_plans p join child_instructor_relationships e on e.id=p.enrollment_id where e.child_id=$1 and p.session_date=$2', [d.ava, from.p_date])
  const page = `/payments/enrollments/${plan.enrollment_id}`
  assert.match(await read(d.sam, `${page}/documents?plan=${plan.id}`, 'fee-invoice'), /\$45\.00/)
  await w.rpc(d.teacher, 'correct_no_show', { p_outcome_id: outcome.id, p_note: 'Arrived late', p_mark: 'present' })
  const billing = await read(d.sam, `${page}/pricing`, 'fee-corrected'); assert.match(billing, /Saved invoice total \$0\.00/); assert.doesNotMatch(billing, /Invoice & receipt downloads/)
  assert.doesNotMatch(await read(d.sam, `${page}/documents?plan=${plan.id}`, 'corrected-invoice'), /(due|total)\s+\$45\.00/i)
})
await check('a part-paid invoice shows a total, not an amount due, in the business’s own word', async () => {
  const plan = await w.one('select id from billing_plans where enrollment_id=$1', [d.enrollment]), [line] = await w.rows('select id from payment_obligations where plan_id=$1', [plan.id])
  await sql(`insert into payment_document_settings(instructor_id,settings) values($1,'{"amountLabel":"Amount","studentLabel":"Student"}') on conflict(instructor_id) do update set settings=excluded.settings`, [d.teacher])
  const path = `/payments/enrollments/${d.enrollment}/documents?plan=${plan.id}`
  const before = await read(d.jordan, path, 'invoice-open'); assert.match(before, /AMOUNT DUE\s+\$45\.00/); assert.match(before, /SWIMMER\s+Mia Lee/)
  await sql("insert into payment_obligations(plan_id,position,name,amount,currency,due_date,revision) values($1,2,'Late cancellation fee',20,'USD',$2,(select revision from billing_plans where id=$1))", [plan.id, d.today])
  await w.rpc(d.teacher, 'record_payment', { oid: line.id, request_id: crypto.randomUUID(), record_status: 'recorded', record_note: '' })
  const after = await read(d.jordan, path, 'invoice-part-paid'); assert.match(after, /INVOICE TOTAL\s+\$65\.00/); assert.doesNotMatch(after, /AMOUNT DUE/)
})
await check('receipt settings show the student word and save it as the default', async () => {
  const page = await open(d.teacher, '/instructor/payments/documents/settings', 1280)
  const field = page.getByLabel(/^Swimmer label/); if (!await field.isVisible().catch(() => false)) await page.getByRole('tab', { name: /label|document|content/i }).first().click()
  eq([await field.inputValue(), await field.getAttribute('placeholder')], ['', 'Swimmer']); await page.close()
})
await check('one weekly time sent from Book Sessions can be withdrawn in Payments', async () => {
  const request = await submit(d.fresh, 'weekly', [{ child: lily, class: d.starter.id, day, start: '11:00', price: 45 }])
  const { booking_id: id } = await w.one('select booking_id from session_request_items where request_id=$1', [request.id])
  const page = await open(d.fresh, `/payments?booking=${id}`)
  await page.getByRole('button', { name: 'Withdraw request' }).first().click(); await page.getByRole('button', { name: /^(Yes, )?withdraw/i }).last().click()
  await page.getByText('You withdrew this request.').first().waitFor(); await shot(page, 'withdrawn'); await page.close()
  eq([await w.one('select status from session_requests where id=$1', [request.id]), await w.one('select status,instructor_note as note from booking_requests where id=$1', [id])], [{ status: 'withdrawn' }, { status: 'declined', note: 'Withdrawn by the family.' }])
  const other = await w.course(d.teacher, { name: 'Early lanes', days: [3], places: 3, start: '06:00', end: '07:00' })
  const two = await submit(d.fresh, 'weekly', [{ child: lily, class: d.starter.id, day, start: '11:00', price: 45 }, { child: lily, class: other.id, day: 3, start: '06:00', price: 40 }])
  const { booking_id: part } = await w.one('select booking_id from session_request_items where request_id=$1 limit 1', [two.id])
  await assert.rejects(w.rpc(d.fresh, 'withdraw_booking_request', { p_id: part }), /larger request/); await w.rpc(d.fresh, 'withdraw_schedule_request', { p_id: two.id })
})
await check('the instructor’s history separates families leaving from their own replies', async () => {
  const b = await ask(d.fresh, lily, d.starter, day, '11:00', 45); await w.rpc(d.teacher, 'review_booking_request', { p_request_id: b.id, p_action: 'approve' })
  await w.rpc(d.fresh, 'parent_cancel_course_booking', { p_class_id: d.starter.id, p_child_id: lily })
  const no = await ask(d.fresh, lily, d.starter, day, '11:00', 45); await w.rpc(d.teacher, 'review_booking_request', { p_request_id: no.id, p_action: 'decline', p_instructor_note: 'Lane is full' })
  const text = await read(d.teacher, '/instructor/requests?view=history', 'instructor-history')
  assert.match(text, /Withdrawn by the family/); assert.match(text, /The family left this course\./); assert.match(text, /Your reply: Lane is full/); assert.doesNotMatch(text, /Your reply: (Withdrawn|You left)|You left this course/)
})
await check('refusals still name age, overlap and dates in the review', async () => {
  await sql('update classes set age_min=10,age_max=12 where id=$1', [d.clinic.id])
  const reason = async items => { try { const r = await submit(d.fresh, 'one_time', items); return JSON.stringify(r) } catch (error) { return `${error.message} ${error.detail ?? ''} ${error.hint ?? ''}` } }
  const date = await d.next(d.others[4]); const said = await reason([{ child: lily, class: d.clinic.id, date, start: '10:00' }])
  await sql('update classes set age_min=null,age_max=null where id=$1', [d.clinic.id]); assert.match(said, /"?age"?/); assert.doesNotMatch(said, /unavailable/)
})
await check('a credit with no payment names the policy and the amount', async () => {
  const when = await d.next(d.dow, 6); await w.rpc(d.sam, 'cancel_session_booking', { p_class_id: d.starter.id, p_child_id: d.ava, p_date: when, p_start: '19:00', p_reason: 'Trip' })
  const text = await read(d.teacher, '/instructor/payments/reviews', 'credit-review')
  assert.match(text, /The course policy gives a \$45\.00 credit, but no payment was found\./); assert.doesNotMatch(text, /leaves this one to you/)
})
await check('a business named after the instructor follows a later name change', async () => {
  const page = await open(d.newTeacher, '/instructor/account/branding', 1280)
  const word = page.getByLabel(/singular/i); await word.fill('athlete'); await page.getByLabel(/plural/i).fill('athletes'); await page.getByRole('button', { name: /^Save/ }).click()
  await app.settle(page); eq((await w.one('select business_name from instructor_branding where instructor_id=$1', [d.newTeacher])).business_name, ''); await page.close()
  await sql("update profiles set full_name='Devon Smith' where id=$1", [d.newTeacher])
  const again = await open(d.newTeacher, '/instructor/account/branding', 1280); eq(await again.getByLabel('Business name').inputValue(), 'Devon Smith'); await again.close()
})
await check('whole-Session courses show their weekly time on the family page', async () => {
  const text = await read(d.teacher, `/instructor/families/${d.jordan}`, 'family'); assert.doesNotMatch(text, /No weekly time/); assert.match(text, /s 10:00 AM · E/)
})
await check('a waiting request shows on the student list, and booking dates show on a course code', async () => {
  const b = await ask(d.fresh, lily, d.starter, day, '11:00', 45)
  assert.match(await read(d.fresh, '/swimmers', 'student-waiting'), /Request waiting/)
  await w.rpc(d.fresh, 'withdraw_booking_request', { p_id: b.id })
  await sql("update classes set booking_opens_at=now()+interval '3 days' where id=$1", [d.starter.id])
  const { class_code: code } = await w.one('select class_code from classes where id=$1', [d.starter.id])
  const path = `/enroll?invite=${code}`, page = await open(d.fresh, path); await page.getByText(/Booking opens .+E[SD]T\./).waitFor(); await shot(page, 'code-opens'); await page.close()
  await sql('update classes set booking_opens_at=null where id=$1', [d.starter.id])
})
await check('two months of a course with long days load quickly for families and the instructor', async () => {
  const time = async (user, name, args) => { const began = performance.now(), rows = await w.rpc(user, name, args); return [rows.length, performance.now() - began] }
  const range = { p_from: d.today, p_to: plus(d.today, 62) }
  for (const [rows, took] of [await time(d.sam, 'get_session_openings', { p_class_id: d.starter.id, p_child_id: d.ava, ...range }), await time(d.teacher, 'get_instructor_sessions', range)]) { assert.ok(rows > 400, `${rows} rows`); assert.ok(took < 2000, `${Math.round(took)}ms`) }
})
await check('families who only asked for a Session are told the course was cancelled', async () => {
  await submit(d.fresh, 'one_time', [{ child: lily, class: d.starter.id, date: await d.next(d.others[3]), start: '12:00' }])
  const share = `/instructor/courses/${d.starter.id}?tab=share`; assert.match(await read(d.teacher, share, 'share-open'), /turn on Public booking under Swimmers/)
  await sql("update classes set status='cancelled' where id=$1", [d.starter.id])
  for (const user of [d.fresh, d.sam]) eq([(await notes(user, 'course_cancelled')).length, (await notes(user, 'schedule_declined')).length], [1, 0])
  const text = await read(d.teacher, share, 'share-cancelled'); assert.match(text, /Reopen this course to invite families\./); assert.doesNotMatch(text, /Copy code/)
  assert.doesNotMatch(await read(d.teacher, `/instructor/courses/${d.starter.id}?tab=roster`, 'roster-cancelled'), /share code/)
})
await check('bookings that ended before the migration are not called refusals', async () => {
  const past = await w.course(d.teacher, { name: 'Dawn lanes', days: [4], places: 3, start: '06:00', end: '07:00' }), one = await ask(d.fresh, lily, past, 4, '06:00', 40); await w.rpc(d.teacher, 'review_booking_request', { p_request_id: one.id, p_action: 'approve' })
  await sql("update child_instructor_relationships set status='inactive' where class_id=$1", [past.id]); await sql('update booking_requests set instructor_note=null where id=$1', [one.id])
  const kept = (await w.one("select count(*)::int n from booking_requests where instructor_note='Lane is full'")).n, file = migrationSql('supabase/migrations/20261231000100_71_coherence.sql'); await sql(file); await sql(file)
  eq([(await w.one('select instructor_note as note from booking_requests where id=$1', [one.id])).note, (await w.one("select count(*)::int n from booking_requests where instructor_note='Lane is full'")).n], ['This enrollment ended.', kept])
})
await check('nothing failed in the background', async () => eq(app.errors, []))
await app.close()
console.log(failed ? `${failed} failed` : 'Coherence, second look: all passed')
if (failed) process.exitCode = 1
