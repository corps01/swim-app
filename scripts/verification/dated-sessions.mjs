// Synthetic checks for migrations 62 and 63: requests, siblings, moves, races and private entry details.
// Start the server first: node scripts/verification/pg-lab.mjs start (see that file for NODE_PATH and DEEPGOAL_LAB).
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
const eq = assert.deepEqual, key = () => crypto.randomUUID()

export const family = async w => {
  const teacher = await w.person('instructor', 'Coach'), parent = await w.person('parent', 'Family A'), other = await w.person('parent', 'Family B')
  const ana = await w.student(parent, 'Ana'), ben = await w.student(parent, 'Ben'), cal = await w.student(other, 'Cal')
  const submit = (user, kind, items, k = key(), c) => w.rpc(user, 'submit_schedule_change', { p_key: k, p_kind: kind, p_items: JSON.stringify(items), p_accepted: true }, c)
  const preview = (user, kind, items) => w.rpc(user, 'preview_schedule_change', { p_kind: kind, p_items: JSON.stringify(items) })
  const review = (id, action = 'approve', c) => w.rpc(teacher, 'review_schedule_request', { p_id: id, p_action: action }, c)
  const seen = async (user, from, to) => (await w.rpc(user, 'get_family_sessions', { p_from: from, p_to: to })).map(s => `${s.student} ${s.date} ${s.start}`)
  return { teacher, parent, other, ana, ben, cal, submit, preview, review, seen }
}
const reasons = r => r.problems.map(p => p.reason)
const plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)

if (process.argv[1]?.endsWith('dated-sessions.mjs')) await Promise.all([
  suite('One-time bookings', async w => {
    const f = await family(w), c = await w.course(f.teacher, { places: 1 }), d = await w.nextDate(2, 3)
    const item = child => [{ child, class: c.id, date: d, start: '09:00' }]
    await w.check('a listed course accepts a one-time request, and nothing is held until approval', async () => {
      const a = await f.submit(f.parent, 'one_time', item(f.ana)), b = await f.submit(f.other, 'one_time', item(f.cal))
      eq([a.status, b.status], ['pending', 'pending'])
      eq(await f.seen(f.parent, d, d), [])
      eq((await f.review(a.id)).status, 'approved')
      eq(await f.seen(f.parent, d, d), [`Ana ${d} 09:00`])
      const lost = await f.review(b.id)
      eq([lost.status, reasons(lost)], ['conflict', ['full']])
      eq((await w.rpc(f.other, 'get_my_schedule_requests'))[0].status, 'pending')
      eq((await f.review(b.id, 'decline')).status, 'declined')
      eq((await f.review(b.id, 'decline')).status, 'declined')
    })
    await w.check('the same key returns the same request, and a second key is refused', async () => {
      const k = key(), items = [{ child: f.ben, class: c.id, date: d, start: '09:30' }]
      const a = await f.submit(f.parent, 'one_time', items, k), again = await f.submit(f.parent, 'one_time', items, k)
      eq(a, again)
      eq(reasons(await f.submit(f.parent, 'one_time', items)), ['already_requested'])
      eq((await w.one('select count(*)::int n from session_requests where requested_by=$1', [f.parent])).n, 2)
      eq((await w.rpc(f.parent, 'withdraw_schedule_request', { p_id: a.id })).status, 'withdrawn')
      await assert.rejects(f.review(a.id), /no longer pending/)
    })
    await w.check('a guest does not use a weekly course place and is not listed on other days', async () => {
      eq((await w.one('select dated_only from child_instructor_relationships where child_id=$1', [f.ana])).dated_only, true)
      eq((await w.rpc(f.teacher, 'get_instructor_agenda', { p_date: plus(d, 1) })).sessions[0].swimmers, [])
      const day = await w.rpc(f.teacher, 'get_instructor_agenda', { p_date: d })
      eq(day.sessions[0].swimmers.map(s => [s.first_name, s.slot_start_time, s.one_time]), [['Ana', '09:00:00', true]])
    })
    await w.check('a weekly place is not sold over a single booking', async () => {
      eq((await w.one("select booking_places($1,2,'09:00') n", [c.id])).n, 0)
      eq((await w.one("select booking_places($1,2,'09:30') n", [c.id])).n, 1)
    })
    await w.check('parents cannot write enrollments directly and strangers cannot read or book', async () => {
      await assert.rejects(w.as(f.parent, q => q("insert into child_instructor_relationships(class_id,child_id,instructor_id,status) values($1,$2,$3,'active')", [c.id, f.ben, f.teacher])), /row-level security/)
      await w.as(f.parent, q => q("update child_instructor_relationships set status='inactive'"))
      eq((await w.one('select status from child_instructor_relationships where child_id=$1', [f.ana])).status, 'active')
      await assert.rejects(f.submit(f.other, 'one_time', item(f.ana)), /not available/)
      await assert.rejects(f.submit(null, 'one_time', item(f.ana)), /permission denied/)
      for (const t of ['session_requests', 'session_places', 'session_moves', 'session_history']) await assert.rejects(w.as(f.parent, q => q(`select * from ${t}`)), /permission denied/)
    })
    await w.check('two families race for the final place', async () => {
      const at = [{ class: c.id, date: d, start: '10:00' }]
      const a = await f.submit(f.parent, 'one_time', at.map(x => ({ ...x, child: f.ben }))), b = await f.submit(f.other, 'one_time', at.map(x => ({ ...x, child: f.cal })))
      const r = await w.race(q => f.review(a.id, 'approve', q), q => f.review(b.id, 'approve', q))
      eq([r.blocked, r.winner.status, r.other.value?.status, reasons(r.other.value)], [true, 'approved', 'conflict', ['full']])
    })
    await w.check('repeated submission from two tabs creates one request', async () => {
      const k = key(), items = [{ child: f.ben, class: c.id, date: d, start: '10:30' }].map(x => ({ ...x, date: plus(d, 1) }))
      const r = await w.race(q => f.submit(f.parent, 'one_time', items, k, q), q => f.submit(f.parent, 'one_time', items, k, q))
      eq(r.other.value.id, r.winner.id)
    })
    await w.check('a live waitlist offer keeps its place', async () => {
      const waiting = await w.course(f.teacher, { places: 1, waitlist: true }), holder = await w.student(f.other, 'Dee')
      await w.enroll(waiting.id, holder, { 3: '09:00' })
      const rule = waiting.rules[3], ask = await w.rpc(f.other, 'request_course_booking', { p_course: waiting.id, p_rule: rule, p_time: '09:00', p_student: f.cal, p_expected_price: 40, p_accepted: true })
      eq(ask.status, 'waitlisted')
      await w.as(f.teacher, q => q('select assign_class_slot($1,$2,3,null)', [waiting.id, holder]))
      const p = await f.preview(f.parent, 'one_time', [{ child: f.ben, class: waiting.id, date: await w.nextDate(3, 3), start: '09:00' }])
      eq(reasons(p), ['reserved'])
    })
  }),

  suite('Recurring blocks, siblings and weekly changes', async w => {
    const f = await family(w), c = await w.course(f.teacher, { places: 1 }), d = await w.nextDate(4, 3)
    await w.check('a block names its unavailable date, and skipping it books the rest', async () => {
      await w.db.query("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)", [c.id, plus(d, 7)])
      const block = { child: f.ana, class: c.id, day: 4, start: '09:00', from: d, until: plus(d, 21) }
      const p = await f.preview(f.parent, 'block', [block])
      eq([p.items.length, p.problems], [4, [{ item: 1, reason: 'cancelled' }]])
      const refused = await f.submit(f.parent, 'block', [block])
      eq([refused.status, (await w.one('select count(*)::int n from session_requests')).n], ['conflict', 0])
      const ok = await f.submit(f.parent, 'block', [{ ...block, skip: [plus(d, 7)] }])
      eq((await f.review(ok.id)).status, 'approved')
      eq(await f.seen(f.parent, d, plus(d, 30)), [d, plus(d, 14), plus(d, 21)].map(x => `Ana ${x} 09:00`))
    })
    await w.check('siblings are booked together or not at all', async () => {
      const pair = [{ child: f.ana, class: c.id, date: plus(d, 1), start: '09:00' }, { child: f.ben, class: c.id, date: plus(d, 1), start: '09:30' }]
      const r = await f.submit(f.parent, 'one_time', pair)
      const cal = await f.submit(f.other, 'one_time', [{ child: f.cal, class: c.id, date: plus(d, 1), start: '09:30' }])
      await f.review(cal.id)
      const lost = await f.review(r.id)
      eq([lost.status, lost.problems], ['conflict', [{ item: 1, reason: 'full' }]])
      eq(await f.seen(f.parent, plus(d, 1), plus(d, 1)), [])
      eq(reasons(await f.preview(f.parent, 'one_time', [{ ...pair[0], start: '10:00' }, { ...pair[1], start: '10:00' }])), ['full'])
      eq(reasons(await f.preview(f.parent, 'one_time', [{ ...pair[0], start: '10:00' }, { ...pair[1], start: '10:30' }])), [])
    })
    const weekly = await w.course(f.teacher, { places: 1, days: [1, 3] })
    await w.check('siblings take weekly places in one review with normal checkout bookings', async () => {
      const r = await f.submit(f.parent, 'weekly', [{ child: f.ana, class: weekly.id, day: 1, start: '09:00', price: 40 }, { child: f.ben, class: weekly.id, day: 1, start: '09:30', price: 40 }])
      eq(r.status, 'pending')
      const bookings = await w.rows('select id from booking_requests where course_id=$1', [weekly.id])
      eq(bookings.length, 2)
      await assert.rejects(w.rpc(f.teacher, 'review_booking_request', { p_request_id: bookings[0].id, p_action: 'approve' }), /whole request together/)
      eq((await f.review(r.id)).status, 'approved')
      eq((await w.rows('select status from booking_requests where course_id=$1', [weekly.id])).map(b => b.status), ['approved', 'approved'])
      eq((await w.one('select count(*)::int n from class_slot_assignments where class_id=$1', [weekly.id])).n, 2)
    })
    await w.check('an approved weekly move keeps checkout on the new time', async () => {
      const r = await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: weekly.id, day: 3, start: '10:00', from_class: weekly.id, from_day: 1, from_start: '09:00' }])
      eq((await w.rows("select day_of_week d,slot_start_time t from class_slot_assignments where child_id=$1 and class_id=$2", [f.ana, weekly.id])), [{ d: 1, t: '09:00:00' }])
      eq((await f.review(r.id)).status, 'approved')
      eq((await w.rows("select day_of_week d,slot_start_time t from class_slot_assignments where child_id=$1 and class_id=$2", [f.ana, weekly.id])), [{ d: 3, t: '10:00:00' }])
      const b = await w.one("select id,day_of_week d,slot_start_time t from booking_requests where swimmer_id=$1 and course_id=$2", [f.ana, weekly.id])
      eq([b.d, b.t], [3, '10:00:00'])
      await w.service(q => q('select prepare_paypal($1,$2)', [f.parent, b.id]))
    })
    await w.check('a full group leaves every sibling as they were', async () => {
      const tight = await w.course(f.teacher, { places: 1, days: [6], end: '10:00' })
      const r = await f.submit(f.parent, 'weekly', [{ child: f.ana, class: tight.id, day: 6, start: '09:00', price: 40 }, { child: f.ben, class: tight.id, day: 6, start: '09:30', price: 40 }])
      await w.enroll(tight.id, f.cal, { 6: '09:30' })
      const lost = await f.review(r.id)
      eq([lost.status, lost.problems[0].item], ['conflict', 1])
      eq((await w.one('select count(*)::int n from child_instructor_relationships where class_id=$1', [tight.id])).n, 1)
      eq((await w.rows('select status from booking_requests where course_id=$1', [tight.id])).map(b => b.status), ['pending_review', 'pending_review'])
      await w.rpc(f.parent, 'withdraw_schedule_request', { p_id: r.id })
      eq((await w.rows('select distinct status from booking_requests where course_id=$1', [tight.id])).map(b => b.status), ['declined'])
    })
  }),

  suite('Rescheduling', async w => {
    const f = await family(w), c = await w.course(f.teacher, { places: 1 }), d = await w.nextDate(1, 4)
    await w.enroll(c.id, f.ana, { 1: '09:00' }); await w.enroll(c.id, f.cal, { 1: '10:00' })
    const move = (date, start) => [{ child: f.ana, class: c.id, date, start, from_class: c.id, from_date: d, from_start: '09:00' }]
    await w.check('the original stays through review and after a decline', async () => {
      const r = await f.submit(f.parent, 'reschedule', move(plus(d, 1), '09:00'))
      const [s] = await w.rpc(f.parent, 'get_family_sessions', { p_from: d, p_to: d })
      eq([s.start, s.pending_request], ['09:00', r.id])
      await f.review(r.id, 'decline')
      eq(await f.seen(f.parent, d, plus(d, 6)), [`Ana ${d} 09:00`])
    })
    await w.check('approval swaps the date once and opens only that date', async () => {
      const r = await f.submit(f.parent, 'reschedule', move(plus(d, 1), '09:00'))
      eq((await f.review(r.id)).status, 'approved')
      eq((await f.review(r.id)).status, 'approved')
      eq(await f.seen(f.parent, d, plus(d, 7)), [`Ana ${plus(d, 1)} 09:00`, `Ana ${plus(d, 7)} 09:00`])
      eq((await w.one("select private.session_open_places($1,$2,'09:00') a, private.session_open_places($1,$3,'09:00') b", [c.id, d, plus(d, 7)])), { a: 1, b: 0 })
      eq((await w.one("select booking_places($1,1,'09:00') n", [c.id])).n, 0)
    })
    await w.check('a full target is refused, and the original is untouched', async () => {
      const from = plus(d, 7), p = await f.preview(f.parent, 'reschedule', [{ child: f.ana, class: c.id, date: from, start: '10:00', from_class: c.id, from_date: from, from_start: '09:00' }])
      eq(reasons(p), ['full'])
      eq(await f.seen(f.parent, from, from), [`Ana ${from} 09:00`])
    })
    await w.check('the family deadline applies, and overlaps in another time zone are found', async () => {
      const west = await w.course(f.teacher, { places: 2, timezone: 'America/Los_Angeles', start: '06:00', end: '08:00' }), day = plus(d, 7)
      eq(reasons(await f.preview(f.parent, 'one_time', [{ child: f.ana, class: west.id, date: day, start: '06:00' }])), ['overlap'])
      eq(reasons(await f.preview(f.parent, 'one_time', [{ child: f.ana, class: west.id, date: day, start: '06:30' }])), [])
      const strict = await w.course(f.teacher, { places: 1, start: '15:00', end: '17:00' })
      await w.db.query('update classes set cancellation_cutoff_hours=8000 where id=$1', [strict.id])
      await w.enroll(strict.id, f.ana, { 1: '15:00' })
      eq(reasons(await f.preview(f.parent, 'reschedule', [{ child: f.ana, class: strict.id, date: plus(day, 1), start: '15:00', from_class: strict.id, from_date: day, from_start: '15:00' }])), ['deadline'])
    })
  }),

  suite('Instructor scheduling', async w => {
    const f = await family(w), here = (await w.one("insert into instructor_locations(instructor_id,name,is_public) values($1,'North',true) returning id", [f.teacher])).id
    const there = (await w.one("insert into instructor_locations(instructor_id,name,address,is_public,parking,booked_only) values($1,'South','1 Pool St',false,'Lot B','{parking}') returning id", [f.teacher])).id
    const c = await w.course(f.teacher, { places: 2, facility: here }), d = await w.nextDate(1, 4)
    for (const s of [f.ana, f.ben]) await w.enroll(c.id, s, { 1: '09:00' })
    await w.enroll(c.id, f.cal, { 1: '10:00' })
    const move = (o, preview) => w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: d, p_start: '09:00', p_new_date: d, p_new_start: '09:00', ...o, p_preview: preview })
    await w.check('preview names the students and changes nothing', async () => {
      const p = await move({ p_new_start: '09:30' }, true)
      eq([p.status, p.students.map(s => s.name), p.before.start, p.after.start], ['preview', ['Ana Fixture', 'Ben Fixture'], '09:00', '09:30'])
      eq((await w.one('select count(*)::int n from session_moves')).n, 0)
    })
    await w.check('a move onto another group is refused and leaves the original', async () => {
      const p = await move({ p_new_start: '10:00' }, false)
      eq([p.status, reasons(p)], ['conflict', ['occupied']])
      eq(await f.seen(f.parent, d, d), [`Ana ${d} 09:00`, `Ben ${d} 09:00`])
    })
    await w.check('one occurrence moves to a new place and time; other weeks stay', async () => {
      eq((await move({ p_new_date: plus(d, 1), p_new_start: '11:15', p_location_id: there }, false)).status, 'moved')
      eq(await f.seen(f.parent, d, plus(d, 7)), [`Ana ${plus(d, 1)} 11:15`, `Ben ${plus(d, 1)} 11:15`, `Ana ${plus(d, 7)} 09:00`, `Ben ${plus(d, 7)} 09:00`])
      const [s] = await w.rpc(f.parent, 'get_family_sessions', { p_from: plus(d, 1), p_to: plus(d, 1) })
      eq([s.place, s.location.parking, s.moved], ['South', 'Lot B', true])
      const [open] = (await w.rpc(f.teacher, 'get_instructor_sessions', { p_from: d, p_to: d })).filter(x => x.base_start === '09:00')
      eq(open, undefined)
      const agenda = await w.rpc(f.teacher, 'get_instructor_agenda', { p_date: plus(d, 1) })
      eq(agenda.sessions.filter(x => x.moved).map(x => [x.location, x.start_time, x.swimmers.length]), [['South', '11:15:00', 2]])
      eq((await w.one("select count(*)::int n from notifications where type='session_moved' and user_id=$1", [f.parent])).n, 2)
      eq((await w.one("select count(*)::int n from notifications where type='session_moved' and user_id=$1", [f.other])).n, 0)
    })
    await w.check('capacity is shared by dated and weekly students, and one student can move', async () => {
      const day = plus(d, 7), item = { child: f.cal, class: c.id, date: day, start: '09:00', from_class: c.id, from_date: day, from_start: '10:00' }
      eq(reasons(await f.preview(f.teacher, 'reschedule', [item])), ['full'])
      eq((await f.submit(f.teacher, 'reschedule', [{ ...item, start: '10:30' }])).status, 'approved')
      eq(await f.seen(f.other, day, day), [`Cal ${day} 10:30`])
      eq((await f.submit(f.teacher, 'reschedule', [{ child: f.ana, class: c.id, date: day, start: '10:00', from_class: c.id, from_date: day, from_start: '09:00' }])).status, 'approved')
    })
    await w.check('two students trade places in one change', async () => {
      const solo = await w.course(f.teacher, { places: 1, days: [2] }), day = await w.nextDate(2, 4)
      await w.enroll(solo.id, f.ana, { 2: '09:00' }); await w.enroll(solo.id, f.cal, { 2: '10:00' })
      const swap = (child, a, b) => ({ child, class: solo.id, date: day, start: b, from_class: solo.id, from_date: day, from_start: a })
      eq((await f.submit(f.teacher, 'reschedule', [swap(f.ana, '09:00', '10:00'), swap(f.cal, '10:00', '09:00')])).status, 'approved')
      eq((await f.seen(f.parent, day, day)).filter(x => x.startsWith('Ana') && !x.endsWith('11:15')), [`Ana ${day} 10:00`])
    })
    await w.check('another instructor cannot schedule here, and schedule edits cannot strand a booking', async () => {
      const rival = await w.person('instructor', 'Rival')
      await assert.rejects(w.rpc(rival, 'move_session', { p_class_id: c.id, p_date: d, p_start: '09:00', p_new_date: d, p_new_start: '10:30' }), /not found/)
      await assert.rejects(f.submit(rival, 'one_time', [{ child: f.ana, class: c.id, date: plus(d, 2), start: '09:00' }]), /not available/)
      eq(await w.rpc(rival, 'get_instructor_sessions', { p_from: d, p_to: plus(d, 7) }), [])
      await w.db.query("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled,override_start_time,override_end_time) values($1,$2,false,'09:00','10:00')", [c.id, plus(d, 7)]).then(() => assert.fail('allowed'), e => assert.match(e.message, /partial|no longer fits/))
    })
    await w.check('editing a course keeps its rule, visibility and location', async () => {
      const edit = await w.course(f.teacher, { places: 2, days: [1, 2], facility: here })
      await w.rpc(f.teacher, 'update_class_with_pricing', { p_class_id: edit.id, p_name: 'Renamed', p_timezone: 'America/New_York', p_max_capacity: 6, p_price: 40,
        p_schedule: { days_of_week: [1, 3], start_time: '09:00', end_time: '11:00', slot_interval_minutes: 30, effective_from: plus(d, -20), effective_until: plus(d, 60), capacity_by_day: { 1: 2, 3: 2 } } })
      const rules = await w.rows('select id,day_of_week d,is_public,facility_id from class_schedule_rules where class_id=$1 order by 2', [edit.id])
      eq(rules.map(r => [r.d, r.is_public, r.facility_id]), [[1, true, here], [3, true, here]])
      eq(rules[0].id, edit.rules[1])
    })
  }),

  suite('Daylight saving and entry details', async w => {
    const f = await family(w), teacher = f.teacher
    const place = (await w.one("insert into instructor_locations(instructor_id,name,address,city,notes,is_public,booked_only) values($1,'Gate','9 Pool Rd','Austin',null,true,'{address}') returning id", [teacher])).id
    await w.rpc(teacher, 'save_location_access', { p_location_id: place, p_gate_code: '4417#', p_entry_instructions: 'Side door', p_release_hours: 24 })
    await w.check('course-local times hold across a clock change', async () => {
      const c = await w.course(teacher, { start: '09:00', end: '09:30', days: [7], from: '2027-03-01', until: '2027-03-31' })
      const r = await w.rows("select session_date::text d,start_time::text t,(starts_at at time zone 'UTC')::text u from private.course_sessions($1,'2027-03-07','2027-03-14') order by 1", [c.id])
      eq(r.map(x => [x.d, x.t, x.u.slice(11, 16)]), [['2027-03-07', '09:00:00', '14:00'], ['2027-03-14', '09:00:00', '13:00']])
    })
    const around = async (zone, minutes) => { // a course whose Session starts `minutes` from now, in its own zone
      const t = await w.one("select extract(isodow from l)::int dow,to_char(l,'YYYY-MM-DD') d,to_char(l,'HH24:MI') s from (select date_bin('10 minutes',now()+make_interval(mins=>$2),timestamptz '2000-01-01') at time zone $1 l) x", [zone, minutes])
      return t
    }
    for (const zone of ['America/New_York', 'Asia/Tokyo']) await w.check(`entry details open only inside the window (${zone})`, async () => {
      const ask = (c, t, user = f.parent, child = f.ana) => w.rpc(user, 'get_session_access', { p_class_id: c, p_child_id: child, p_date: t.d, p_start: t.s })
      const soon = async (minutes, extra = {}) => {
        const t = await around(zone, minutes)
        if (t.s > '23:20') t.s = '23:20'
        const c = await w.course(teacher, { timezone: zone, days: [t.dow], start: t.s, end: t.s.slice(0, 3) + '59', minutes: null, facility: place, ...extra })
        await w.enroll(c.id, f.ana); return [c.id, t]
      }
      const [inside, t1] = await soon(120), [later, t2] = await soon(60 * 50)
      eq((await ask(inside, t1)).gate_code, '4417#')
      eq(Object.keys(await ask(later, t2)).sort(), ['opens_at', 'status'])
      await assert.rejects(ask(inside, t1, f.other), /not found/)
      eq((await ask(inside, t1, f.other, f.cal)).status, 'unavailable')
      await assert.rejects(w.rpc(f.other, 'get_location_access', { p_location_id: place }), /not found/)
      // Moving the Session closes the window again; cancelling removes access.
      await w.rpc(teacher, 'move_session', { p_class_id: inside, p_date: t1.d, p_start: t1.s, p_new_date: plus(t1.d, 4), p_new_start: '10:00', p_preview: false })
      eq((await ask(inside, t1)).status, 'locked')
      await w.db.query('insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)', [later, t2.d])
      eq((await ask(later, t2)).status, 'unavailable')
      await w.db.query("update child_instructor_relationships set status='inactive' where child_id=$1", [f.ana])
      eq((await ask(inside, t1)).status, 'unavailable')
    })
    await w.check('codes and booked-only fields never reach public or discovery output', async () => {
      const c = await w.course(teacher, { facility: place })
      const out = JSON.stringify([await w.rpc(null, 'get_public_instructor_offerings', { p_instructor_id: teacher }), await w.rpc(null, 'get_public_instructor_page', { p_instructor_id: teacher }),
        await w.as(f.parent, q => q('select discover_booking_courses() v'))])
      assert.match(out, /Gate/)
      for (const secret of ['4417', 'Side door', '9 Pool Rd']) assert.ok(!out.includes(secret), secret)
      const b = await w.rpc(f.parent, 'request_course_booking', { p_course: c.id, p_rule: c.rules[2], p_time: '09:00', p_student: f.ben, p_expected_price: 40, p_accepted: true })
      assert.ok(!JSON.stringify(await w.one('select details from booking_requests where id=$1', [b.id])).includes('4417'))
    })
  }),
])
