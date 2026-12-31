// Upgrades a business that already has bookings, payments and cancelled courses from migration 61 to 71, as the release will.
// Needs the same pg-lab server as release-preflight.mjs (through 61, without 54).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { suite } from './pg-lab.mjs'
import { preflight, releaseFiles } from './release-preflight.mjs'
const plus = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)

await suite('Release rehearsal, 61 to 71', async ({ check, ...w }) => {
  const sql = (q, a) => w.db.query(q, a), count = async t => (await w.one(`select count(*)::int n from ${t}`)).n
  const stops = async () => (await w.rows(readFileSync(preflight, 'utf8'))).filter(r => r.result === 'STOP' && r.item !== 'pg_cron') // the disposable server has a stand-in for it
  const today = (await w.one("select to_char((now() at time zone 'America/New_York')::date,'YYYY-MM-DD') d")).d
  const teacher = await w.person('instructor', 'Teacher'), other = await w.person('instructor', 'Other teacher')
  const parents = [], kids = []
  for (const n of ['One', 'Two', 'Three', 'Four', 'Five', 'Six']) { parents.push(await w.person('parent', 'Parent ' + n)); kids.push(await w.student(parents.at(-1), n)) }
  const place = (who, name) => w.one("insert into instructor_locations(instructor_id,name,address,city,lat,lng,is_public,notes,access_notes) values($1,$2,'1 Main St','Austin',30.2,-97.7,true,'Ring the bell','Gate 4471') returning id", [who, name])
  const pool = (await place(teacher, 'Pool')).id, foreign = (await place(other, 'Elsewhere')).id
  const opts = { from: plus(today, -40), until: plus(today, 60), places: 3, capacity: 12, facility: pool }
  const main = await w.course(teacher, { ...opts, name: 'Main' }), stopped = await w.course(teacher, { ...opts, name: 'Cancelled later' })
  const strayed = await w.course(other, { ...opts, name: 'Strayed', facility: foreign })
  const book = (course, i, day, time) => w.rpc(parents[i], 'request_course_booking', { p_course: course.id, p_rule: course.rules[day], p_time: time, p_student: kids[i], p_expected_price: 40, p_accepted: true })
  const answer = (b, action) => w.rpc(teacher, 'review_booking_request', { p_request_id: b.id, p_action: action })
  const paid = await book(main, 0, 1, '09:00'), refunded = await book(main, 1, 2, '09:00'), approved = await book(main, 2, 3, '09:00'), declined = await book(main, 3, 4, '09:00'), orphan = await book(stopped, 5, 1, '09:00')
  await book(main, 4, 5, '09:00') // still waiting
  for (const b of [paid, refunded, approved]) await answer(b, 'approve')
  await answer(declined, 'decline')
  for (const [b, i, day, status] of [[paid, 0, 1, 'completed'], [refunded, 1, 2, 'refunded']]) {
    await sql(`insert into payments(booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,refunded_amount,status,paypal_order_id,paypal_capture_id,receipt_number,paid_at,snapshot)
      values($1,$2,$3,$4,$5,$6,40,$7,$8,$9,$10,$11,now()-interval '5 days',(select details||'{"notes":"Ring the bell","course":"Main"}' from booking_requests where id=$1))`,
    [b.id, main.id, main.rules[day], teacher, parents[i], kids[i], status === 'refunded' ? 40 : 0, status, 'O' + i, 'C' + i, 'DG-' + i])
    await sql('update booking_requests set payment_status=$2 where id=$1', [b.id, status === 'refunded' ? 'refunded' : 'paid'])
  }
  await sql(`update booking_requests set details=details||'{"access_notes":"Gate 4471"}'`)
  await sql("update classes set status='cancelled' where id=$1", [stopped.id])
  await sql('update booking_requests set status=$2 where id=$1', [orphan.id, 'pending_review']).catch(() => {})
  await sql("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)", [main.id, plus(today, 8)])
  await sql("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled,override_start_time,override_end_time) values($1,$2,false,'10:00','12:00')", [main.id, plus(today, 9)])
  await sql('update classes set facility_id=$2 where id=$1', [strayed.id, pool]) // the wrong instructor's location
  const tables = ['classes', 'class_schedule_rules', 'child_instructor_relationships', 'booking_requests', 'payments', 'children', 'class_schedule_exceptions', 'parent_child_relationships', 'notifications']
  const before = Object.fromEntries(await Promise.all(tables.map(async t => [t, await count(t)])))
  const states = () => w.rows('select id,status,payment_status from booking_requests order by id'), was = await states()
  const money = () => w.rows('select id,status,gross_amount,refunded_amount,paypal_capture_id from payments order by id'), moneyWas = await money()
  const seats = await w.rows('select class_id,child_id,day_of_week,slot_start_time from class_slot_assignments where class_id=$1 order by 2,3', [main.id])

  await check('the preflight finds nothing to stop for, and flags the location and notes', async () => {
    assert.deepEqual(await stops(), [])
    const all = (await w.rows(readFileSync(preflight, 'utf8'))).map(r => r.item)
    for (const item of ['other instructor\'s location', 'public location notes', 'size']) assert(all.includes(item), item)
  })
  await check('the preflight stops for a changed function and a missing column', async () => {
    await sql('begin')
    await sql(`do $$ begin execute replace(pg_get_functiondef('public.reserve_booking()'::regprocedure),'Booking closed','Closed'); end $$; alter table instructor_locations drop column directions`).catch(async () => { await sql('rollback'); await sql('begin'); await sql(`do $$ begin execute replace(pg_get_functiondef('public.reserve_booking()'::regprocedure),'Booking closed','Closed'); end $$; alter table payments drop column payer_name cascade`) })
    const found = (await stops()).map(r => r.detail).join('\n')
    await sql('rollback')
    assert.match(found, /reserve_booking\(\) has a different body/); assert.match(found, /is missing or has another type/)
  })
  const upgrade = async () => { for (const file of releaseFiles) { const began = performance.now(); try { await w.db.query(readFileSync(file, 'utf8')) } catch (e) { throw new Error(`${file}: ${e.message} ${e.where ?? ''}`) } console.log(`       ${file.split('/').pop()} ${Math.round(performance.now() - began)}ms`) } }
  await check('62 to 71 apply in order', upgrade)
  await check('people, courses, enrollments and payments are all still there', async () => {
    for (const t of tables.slice(0, -1)) assert.equal(await count(t), before[t], t)
    assert.deepEqual(await money(), moneyWas)
    assert.deepEqual(await w.rows('select class_id,child_id,day_of_week,slot_start_time from class_slot_assignments where class_id=$1 order by 2,3', [main.id]), seats)
    const changed = (await states()).filter((r, i) => JSON.stringify(r) !== JSON.stringify(was[i]))
    assert(changed.every(r => r.id === orphan.id), JSON.stringify(changed))
    console.log(`       notices ${before.notifications} before, ${await count('notifications')} after`)
  })
  await check('entry notes are private, and a foreign location link is gone', async () => {
    assert.equal((await w.one("select count(*)::int n from instructor_locations where notes is not null or access_notes is not null")).n, 0)
    assert.equal((await w.one("select count(*)::int n from booking_requests where details ?| array['notes','access_notes']")).n + (await w.one("select count(*)::int n from payments where snapshot ?| array['notes','access_notes']")).n, 0)
    assert.match((await w.one('select entry_instructions v from private.location_access where location_id=$1', [pool])).v, /4471/)
    assert.equal((await w.one('select facility_id v from classes where id=$1', [strayed.id])).v, null)
  })
  await check('families and the instructor read the upgraded schedule', async () => {
    const mine = await w.rpc(parents[0], 'get_family_sessions', { p_from: today, p_to: plus(today, 14) })
    const all = await w.rpc(teacher, 'get_instructor_sessions', { p_from: today, p_to: plus(today, 14) })
    assert(mine.length >= 1, 'family'); assert(all.length >= 14, String(all.length))
  })
  await check('running 62 to 71 again changes nothing', async () => {
    const after = [await states(), await money(), await count('notifications'), await count('course_policies')]
    await upgrade()
    assert.deepEqual([await states(), await money(), await count('notifications'), await count('course_policies')], after)
  })
  await check('the preflight says the files already ran', async () => assert((await stops()).some(r => r.item === 'already applied')))
})
