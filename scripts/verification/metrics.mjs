// Synthetic checks for migration 68. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual, plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)

/** A group course, a second course at another place, plans in three currencies and bookings in every payment state. Reused by browser checks. */
export const business = async w => {
  const f = await family(w), rival = await w.person('instructor', 'Rival'), rivalParent = await w.person('parent', 'Rival family')
  const place = async (owner, name) => (await w.one('insert into instructor_locations(instructor_id,name,is_public) values($1,$2,true) returning id', [owner, name])).id
  const north = await place(f.teacher, 'North'), south = await place(f.teacher, 'South')
  const today = (await w.one("select to_char((now() at time zone 'America/New_York')::date,'YYYY-MM-DD') d")).d
  const first = plus(today, 2), dow = new Date(first + 'T12:00Z').getUTCDay() || 7
  // One Session a week with 3 places, plus a one-to-one course somewhere else.
  const group = await w.course(f.teacher, { name: 'Group', places: 3, days: [dow], start: '09:00', end: '09:30', facility: north, waitlist: true, capacity: 3, price: 100 })
  const solo = await w.course(f.teacher, { name: 'Solo', places: 1, days: [dow], start: '12:00', end: '12:30', facility: south })
  const rivalCourse = await w.course(rival, { name: 'Rival course', days: [dow] })
  const ana = await w.enroll(group.id, f.ana, { [dow]: '09:00' }), ben = await w.enroll(group.id, f.ben, { [dow]: '09:00' })
  const cal = await w.enroll(solo.id, f.cal, { [dow]: '12:00' })
  const due = async (enrollment, session, position, amount, currency, date, name = 'Deposit') => {
    const plan = (await w.one(`insert into billing_plans(enrollment_id,session_date,stages,currency) values($1,$2,'[]',$3) on conflict(enrollment_id,session_date) do update set currency=excluded.currency returning id`, [enrollment, session, currency])).id
    return (await w.one('insert into payment_obligations(plan_id,position,name,amount,currency,due_date,revision) values($1,$2,$3,$4,$5,$6,1) returning id', [plan, position, name, amount, currency, date])).id
  }
  const event = (id, status, amount, currency, n) => w.db.query(`insert into payment_provider_events(obligation_id,provider,reference,status,amount,currency,verified_at,created_at)
    values($1,'paypal',$2,$3,$4,$5,now(),now()+make_interval(secs=>$6))`, [id, crypto.randomUUID(), status, amount, currency, n ?? 0])
  const usd = await due(ana, first, 1, 40, 'USD', plus(today, -40)), eur = await due(ben, first, 1, 70, 'EUR', today), gbp = await due(cal, first, 1, 25, 'GBP', today)
  await event(eur, 'confirmed', 70, 'EUR')
  await event(gbp, 'confirmed', 25, 'GBP'); await event(gbp, 'refunded', 25, 'GBP', 5)
  const cash = await due(ana, first, 2, 10, 'USD', plus(today, 1), 'Balance')
  await w.rpc(f.teacher, 'record_payment', { oid: cash, request_id: crypto.randomUUID(), record_status: 'recorded', record_note: '' })
  const declined = await due(ana, first, 3, 5, 'USD', plus(today, 1)); await event(declined, 'declined', 5, 'USD')
  await due(ana, first, 4, 999, 'USD', plus(today, 60), 'Later')
  // Bookings are inserted as the payment functions leave them.
  const booking = async (course, child, parent, price, state) => {
    const teacher = course === rivalCourse ? rival : f.teacher
    await w.db.query('alter table booking_requests disable trigger user')
    const id = (await w.one(`insert into booking_requests(instructor_id,parent_user_id,parent_name,parent_email,sms_opt_in,booking_permission_granted,swimmer_id,swimmer_name,course_id,slot_id,slot_start_time,day_of_week,waivers_acknowledged,status,payment_status,approved_at,details)
      values($1,$2,'P','p@example.invalid',false,true,$3,'S',$4,$5,'09:00',$6,'{}',$7,$8,now(),$9) returning id`,
    [teacher, parent, child, course.id, course.rules[dow], dow, state === 'review' ? 'pending_review' : 'approved', { paid: 'paid', partly: 'paid', refunded: 'refunded', pending: 'pending_paypal', failed: 'failed' }[state] ?? 'unpaid', { price }])).id
    await w.db.query('alter table booking_requests enable trigger user')
    if (state === 'review' || state === 'unpaid') return id
    const taken = ['paid', 'partly', 'refunded'].includes(state)
    await w.db.query(`insert into payments(booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,refunded_amount,paypal_fee,net_amount,status,receipt_number,paid_at,snapshot)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'{}')`, [id, course.id, course.rules[dow], teacher, parent, child, price, state === 'partly' ? 30 : state === 'refunded' ? price : 0, taken ? 4 : null, taken ? price - 4 : null,
      taken ? (state === 'refunded' ? 'refunded' : 'completed') : state, taken ? 'R-' + id.slice(0, 8) : null, taken ? new Date() : null])
    return id
  }
  const get = (user = f.teacher, extra = {}) => w.rpc(user, 'get_owner_metrics', { p_from: plus(today, -5), p_through: plus(today, 6), ...extra })
  const rows = (figure, extra = {}, user = f.teacher) => w.rpc(user, 'get_owner_metric_rows', { p_figure: figure, p_from: plus(today, -5), p_through: plus(today, 6), ...extra })
  return { ...f, rival, rivalParent, north, south, today, first, dow, group, solo, rivalCourse, due, event, booking, get, rows, usd }
}

if (process.argv[1]?.endsWith('metrics.mjs')) await suite('Owner figures', async w => {
  const b = await business(w), dee = await w.student(b.parent, 'Dee')
  await w.check('a group Session counts booked and open places, and a waitlist offer is neither', async () => {
    eq((await b.get()).workload, { sessions: 2, with_students: 2, booked: 3, open: 1, held: 0, unlimited: 0, through: null })
    eq((await b.get()).enrollment, { students: 3, places: 3, one_time: 0 })
    const booking = await b.booking(b.group, dee, b.parent, 100, 'review')
    await w.db.query("insert into course_waitlist_entries(class_id,parent_id,child_id,request_id,status,offered_at,offer_expires_at,booking_id) values($1,$2,$3,gen_random_uuid(),'offered',now(),now()+interval '1 day',$4)", [b.group.id, b.parent, dee, booking])
    const m = await b.get()
    eq([m.workload.booked, m.workload.open, m.workload.held, m.enrollment.places], [3, 0, 1, 3])
    eq(m.outstanding.filter(x => x.line === 'booking_due'), [])
  })
  await w.check('outstanding matches the report definition in each currency, overdue included, later dues left out', async () => {
    const lines = (await b.get()).outstanding.map(x => [x.line, x.currency, x.amount, x.recorded, x.overdue])
    eq(lines, [['session_due', 'GBP', 25, 0, 0], ['session_due', 'USD', 55, 10, 40]])
    // The same totals the client computes from get_billing_workspace.
    const all = (await w.rpc(b.teacher, 'get_billing_workspace')).flatMap(r => r.plans.flatMap(p => p.obligations)).filter(o => o.due_date <= plus(b.today, 6))
    const open = {}
    for (const o of all) { const last = o.events.filter(e => Number(e.amount) === Number(o.amount) && e.currency === o.currency).at(-1); if (last?.status !== 'confirmed') open[o.currency] = (open[o.currency] ?? 0) + Number(o.amount) }
    eq(open, { USD: 55, GBP: 25 })
  })
  await w.check('revenue is net of refunds and leaves out pending and failed payments', async () => {
    await b.booking(b.group, b.ana, b.parent, 100, 'paid'); await b.booking(b.group, b.ben, b.parent, 100, 'partly')
    await b.booking(b.solo, b.cal, b.other, 60, 'refunded')
    await b.booking(b.solo, dee, b.parent, 60, 'pending'); await b.booking(b.solo, b.ana, b.parent, 60, 'failed'); await b.booking(b.solo, b.ben, b.parent, 60, 'unpaid')
    const m = await b.get()
    eq(m.revenue.map(x => [x.line, x.currency, x.collected, x.refunded, x.net, x.fees]), [
      ['booking_paid', 'USD', 260, 90, 170, 12], ['session_paid', 'EUR', 70, 0, 70, null], ['session_paid', 'GBP', 25, 25, 0, null], ['session_recorded', 'USD', 10, 0, 10, null]])
    eq(m.outstanding.filter(x => x.line === 'booking_due').map(x => [x.currency, x.count, x.amount]), [['USD', 3, 180]])
    eq((await b.get(b.teacher, { p_from: plus(b.today, 1) })).revenue, [])
  })
  await w.check('the records behind each figure add up to it, with and without filters', async () => {
    for (const extra of [{}, { p_location: b.north }, { p_location: b.south }, { p_class_id: b.solo.id }, { p_location: 'none' }]) {
      const m = await b.get(b.teacher, extra)
      for (const figure of ['outstanding', 'revenue']) {
        const sum = {}; for (const r of (await b.rows(figure, extra)).rows) sum[r.line + r.currency] = (sum[r.line + r.currency] ?? 0) + r.amount - r.refunded
        eq(sum, Object.fromEntries(m[figure].map(x => [x.line + x.currency, x.net ?? x.amount])))
      }
      eq([(await b.rows('workload', extra)).total, (await b.rows('enrollment', extra)).total], [m.workload.sessions, m.enrollment.places + m.enrollment.one_time])
    }
    const north = await b.get(b.teacher, { p_location: b.north })
    eq([north.enrollment.places, north.workload.booked, north.revenue.find(x => x.line === 'booking_paid').net], [2, 2, 170])
  })
  await w.check('a Session moved to the other place counts there, while its money stays with the course', async () => {
    await w.rpc(b.teacher, 'move_session', { p_class_id: b.group.id, p_date: b.first, p_start: '09:00', p_new_date: b.first, p_new_start: '10:00', p_location_id: b.south, p_preview: false })
    const [north, south] = [await b.get(b.teacher, { p_location: b.north }), await b.get(b.teacher, { p_location: b.south })]
    eq([north.workload.sessions, south.workload.sessions, south.workload.booked, north.enrollment.places], [0, 2, 3, 2])
  })
  await w.check('cancelled places and Sessions leave the workload; a recorded credit is its own line', async () => {
    await w.rpc(b.teacher, 'set_course_policy', { p_class_id: b.solo.id, p_cutoff_hours: 1, p_on_time: 'credit', p_on_time_amount: 20, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null })
    await w.db.query('alter table child_instructor_relationships disable trigger pin_policy'); await w.db.query('update child_instructor_relationships set policy_id=private.current_policy(class_id) where class_id=$1', [b.solo.id]); await w.db.query('alter table child_instructor_relationships enable trigger pin_policy')
    await w.db.query(`update billing_plans set stages='[{"name":"Session"}]' where enrollment_id in (select id from child_instructor_relationships where class_id=$1)`, [b.solo.id]) // A credit needs something billed.
    await w.rpc(b.teacher, 'cancel_session_booking', { p_class_id: b.solo.id, p_child_id: b.cal, p_date: b.first, p_start: '12:00' })
    const m = await b.get()
    eq([m.workload.booked, m.workload.sessions, m.workload.with_students], [2, 2, 1])
    eq(m.outstanding.filter(x => x.line === 'credit').map(x => [x.currency, x.amount]), [['USD', 20]])
    await w.db.query('insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)', [b.solo.id, b.first])
    eq((await b.get()).workload.sessions, 1)
  })
  await w.check('another instructor sees only their own figures, and parents none', async () => {
    const m = await b.get(b.rival)
    eq([m.enrollment.places, m.outstanding, m.revenue, m.workload.booked, m.courses.map(c => c.name), m.locations], [0, [], [], 0, ['Rival course'], []])
    await assert.rejects(b.get(b.rival, { p_class_id: b.group.id }), /Course not found/)
    await assert.rejects(b.rows('revenue', { p_location: b.north }, b.rival), /Location not found/)
    await assert.rejects(b.rows('workload', { p_class_id: b.group.id }, b.rival), /Course not found/)
    await assert.rejects(b.get(b.parent), /instructor account/)
    await assert.rejects(b.get(b.teacher, { p_through: plus(b.today, -20) }), /end date/)
    await assert.rejects(w.rpc(null, 'get_owner_metrics', { p_from: b.today, p_through: b.today }), /permission denied/)
  })
  await w.check('a long period says where the schedule count stops', async () => eq((await b.get(b.teacher, { p_through: plus(b.today, 200) })).workload.through !== null, true))
})
