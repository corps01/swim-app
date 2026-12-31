// Synthetic checks for migration 64. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual
const setup = async w => {
  const f = await family(w)
  const policy = (course, p) => w.rpc(f.teacher, 'set_course_policy', { p_class_id: course, p_cutoff_hours: 24, p_on_time: 'none', p_on_time_amount: null, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null, ...p })
  const cancel = (user, course, child, date, start = '09:00', extra = {}, c) => w.rpc(user, 'cancel_session_booking', { p_class_id: course, p_child_id: child, p_date: date, p_start: start, ...extra }, c)
  const outcomes = user => w.rpc(user, 'get_session_outcomes')
  /** A daily Session that has already ended today or yesterday. */
  const past = async () => (await w.one("select to_char((now() at time zone 'America/New_York')::date-1,'YYYY-MM-DD') d")).d
  const dow = d => new Date(d + 'T12:00Z').getUTCDay() || 7
  return { ...f, policy, cancel, outcomes, past, dow }
}
await Promise.all([
  suite('Cancellation policy and billing', async w => {
    const f = await setup(w), c = await w.course(f.teacher, { places: 2 }), d = await w.nextDate(2, 5)
    await w.enroll(c.id, f.ana, { 2: '09:00' }); await w.enroll(c.id, f.ben, { 2: '09:00' })
    await w.check('a course without settings adds no obligation, and repeat clicks keep one record', async () => {
      const a = await f.cancel(f.parent, c.id, f.ana, d), b = await f.cancel(f.parent, c.id, f.ana, d)
      eq([a.id, a.timing, a.outcome, a.billing], [b.id, 'on_time', 'none', null])
      eq(await f.seen(f.parent, d, d), [`Ben ${d} 09:00`])
      eq((await w.one("select private.session_open_places($1,$2,'09:00') n", [c.id, d])).n, 1)
      eq((await w.one('select count(*)::int n from billing_plans')).n, 0)
      eq((await f.seen(f.parent, d, new Date(Date.parse(d) + 7 * 864e5).toISOString().slice(0, 10))).length, 3)
    })
    await w.check('a student can take the same Session back and cancel again', async () => {
      const r = await f.submit(f.parent, 'one_time', [{ child: f.ana, class: c.id, date: d, start: '09:00' }]); await f.review(r.id)
      eq((await f.seen(f.parent, d, d)).length, 2)
      await f.cancel(f.parent, c.id, f.ana, d)
      eq([await f.seen(f.parent, d, d), (await f.outcomes(f.parent)).length], [[`Ben ${d} 09:00`], 2])
    })
    await w.check('a booking keeps the version it was made with; new bookings use the new one', async () => {
      const p = await f.policy(c.id, { p_cutoff_hours: 4000, p_late: 'fee', p_late_amount: 15 })
      eq(p.version, 2)
      eq((await f.policy(c.id, { p_cutoff_hours: 4000, p_late: 'fee', p_late_amount: 15 })).version, 2)
      const old = await f.cancel(f.parent, c.id, f.ben, d, '09:00', { p_preview: true })
      eq([old.timing, old.outcome, old.policy.version], ['on_time', 'none', 1])
      const day = await w.nextDate(3, 5), r = await f.submit(f.other, 'one_time', [{ child: f.cal, class: c.id, date: day, start: '09:00', policy: p.id }])
      await f.policy(c.id, { p_cutoff_hours: 4000, p_late: 'fee', p_late_amount: 99 })
      await assert.rejects(f.submit(f.other, 'one_time', [{ child: f.cal, class: c.id, date: day, start: '09:30', policy: p.id }]), /policy changed/)
      await f.review(r.id)
      const late = await f.cancel(f.other, c.id, f.cal, day)
      eq([late.timing, late.outcome, late.amount, late.billing.state], ['late', 'fee', 15, 'recorded'])
      const [bill] = await w.rpc(f.other, 'get_billing_workspace')
      eq(bill.plans[0].obligations.map(o => [o.name, o.amount, o.currency]), [['Late cancellation fee', 15, 'USD']])
      eq((await w.one("select count(*)::int n from payments")).n, 0)
    })
    await w.check('cancel and reschedule approval at the same time leave one result', async () => {
      const n = await w.course(f.teacher, { places: 1 }), day = await w.nextDate(4, 5), next = await w.nextDate(5, 5)
      await w.enroll(n.id, f.ana, { 4: '10:00' })
      const r = await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: n.id, date: next, start: '10:00', from_class: n.id, from_date: day, from_start: '10:00' }])
      const out = await w.race(q => f.cancel(f.parent, n.id, f.ana, day, '10:00', {}, q), q => f.review(r.id, 'approve', q))
      eq(out.blocked, true); assert.match(out.other.error.message, /no longer pending/)
      eq((await f.seen(f.parent, day, next)).filter(x => x.includes('10:00')), [])
      const day2 = await w.nextDate(4, 12), next2 = await w.nextDate(5, 12)
      const r2 = await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: n.id, date: next2, start: '10:00', from_class: n.id, from_date: day2, from_start: '10:00' }])
      const back = await w.race(q => f.review(r2.id, 'approve', q), q => f.cancel(f.parent, n.id, f.ana, day2, '10:00', {}, q))
      assert.match(back.other.error.message, /changed/)
      eq((await f.seen(f.parent, day2, next2)).filter(x => x.includes('10:00')), [`Ana ${next2} 10:00`])
    })
    await w.check('two taps at once make one outcome', async () => {
      const n = await w.course(f.teacher, { places: 1 }), day = await w.nextDate(6, 5)
      await f.policy(n.id, { p_on_time: 'credit', p_on_time_amount: 20 })
      await w.enroll(n.id, f.ben, { 6: '09:00' })
      const r = await w.race(q => f.cancel(f.parent, n.id, f.ben, day, '09:00', {}, q), q => f.cancel(f.parent, n.id, f.ben, day, '09:00', {}, q))
      eq([r.blocked, r.winner.id, r.winner.billing.kind], [true, r.other.value.id, 'credit'])
      eq((await w.one('select count(*)::int n from billing_adjustments where instructor_id=$1 and kind=$2', [f.teacher, 'credit'])).n, 1)
    })
    await w.check('unrelated accounts and direct table access are refused', async () => {
      await assert.rejects(f.cancel(f.other, c.id, f.ben, d), /not found/)
      await assert.rejects(f.policy(c.id, {}).then(() => w.rpc(f.parent, 'set_course_policy', { p_class_id: c.id, p_cutoff_hours: 1, p_on_time: 'none', p_on_time_amount: null, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null })), /not found/)
      eq((await f.outcomes(f.other)).every(o => o.child_id === f.cal), true)
      for (const t of ['session_outcomes', 'billing_adjustments', 'course_policies']) await assert.rejects(w.as(f.parent, q => q(`select * from ${t}`)), /permission denied/)
      await assert.rejects(w.rpc(f.teacher, 'claim_session_refund', { p_user: f.teacher, p_id: c.id }), /permission denied/)
    })
    await w.check('leaving a paid course ends dated places and asks the instructor about the payment', async () => {
      const n = await w.course(f.teacher, { places: 2, price: 100, start: '15:00', end: '17:00' }), extra = await w.nextDate(3, 8)
      const b = await w.rpc(f.parent, 'request_course_booking', { p_course: n.id, p_rule: n.rules[1], p_time: '15:00', p_student: f.ben, p_expected_price: 100, p_accepted: true })
      await w.rpc(f.teacher, 'review_booking_request', { p_request_id: b.id, p_action: 'approve' })
      await w.db.query(`insert into payments(booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,status,paypal_order_id,paypal_capture_id,receipt_number,paid_at,snapshot)
        values($1,$2,$3,$4,$5,$6,100,'completed','o9','c9','R9',now(),'{}')`, [b.id, n.id, n.rules[1], f.teacher, f.parent, f.ben])
      await f.review((await f.submit(f.parent, 'one_time', [{ child: f.ben, class: n.id, date: extra, start: '15:30' }])).id)
      await w.rpc(f.parent, 'parent_cancel_course_booking', { p_class_id: n.id, p_child_id: f.ben })
      const left = (await f.outcomes(f.teacher)).filter(o => o.class_id === n.id)
      eq(left.map(o => [o.reason, o.outcome, o.billing.state]), [['Left the course', 'review', 'needs_review']])
      eq((await w.one('select count(*)::int n from session_places where class_id=$1 and ended_at is null', [n.id])).n, 0)
    })
    await w.check('a hosted payment makes a refund ready once, and cash needs review', async () => {
      const n = await w.course(f.teacher, { places: 2, price: 100 }), day = await w.nextDate(1, 5)
      await f.policy(n.id, { p_on_time: 'refund', p_on_time_amount: 60 })
      const b = await w.rpc(f.parent, 'request_course_booking', { p_course: n.id, p_rule: n.rules[1], p_time: '09:00', p_student: f.ana, p_expected_price: 100, p_accepted: true })
      await w.rpc(f.teacher, 'review_booking_request', { p_request_id: b.id, p_action: 'approve' })
      await w.db.query(`insert into payments(booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,status,paypal_order_id,paypal_capture_id,receipt_number,paid_at,snapshot)
        values($1,$2,$3,$4,$5,$6,100,'completed','o1','c1','R1',now(),'{}')`, [b.id, n.id, n.rules[1], f.teacher, f.parent, f.ana])
      const one = await f.cancel(f.parent, n.id, f.ana, day), two = await f.cancel(f.parent, n.id, f.ana, await w.nextDate(1, 12))
      eq([one.billing.state, two.billing.state], ['ready', 'needs_review'])
      const claim = () => w.service(async () => (await w.one('select claim_session_refund($1,$2) v', [f.teacher, one.billing.id])).v)
      eq([(await claim()).state, (await claim()).state], ['sending', 'sending'])
      await assert.rejects(w.rpc(f.teacher, 'settle_billing_review', { p_id: one.billing.id, p_note: 'x' }), /sent to the provider/)
      await w.service(() => w.one("select finish_session_refund($1,'refunded','r1')", [one.billing.id]))
      eq((await claim()).state, 'refunded')
      eq((await w.rpc(f.teacher, 'settle_billing_review', { p_id: two.billing.id, p_note: 'Paid back in cash' })).billing.state, 'settled')
    })
  }),
  suite('No-shows and corrections', async w => {
    const f = await setup(w), day = await f.past(), c = await w.course(f.teacher, { places: 2 })
    await f.policy(c.id, { p_no_show: 'fee', p_no_show_amount: 25 })
    await w.enroll(c.id, f.ana, { [f.dow(day)]: '09:00' })
    const mark = (child = f.ana, date = day, c2 = c.id) => w.rpc(f.teacher, 'mark_no_show', { p_class_id: c2, p_child_id: child, p_date: date, p_start: '09:00' })
    await w.check('unmarked attendance stays unmarked until the instructor says so', async () => {
      eq(await f.outcomes(f.teacher), [])
      await assert.rejects(mark(f.ana, new Date(Date.parse(day) + 7 * 864e5).toISOString().slice(0, 10)), /after the Session ends/)
      await assert.rejects(mark(f.cal), /not booked/)
    })
    await w.check('a no-show bills once and a correction removes it with history kept', async () => {
      const a = await mark(), b = await mark()
      eq([a.id, a.billing.state], [b.id, 'recorded'])
      eq((await w.one('select mark from attendance_logs')).mark, 'absent')
      const fixed = await w.rpc(f.teacher, 'correct_no_show', { p_outcome_id: a.id, p_note: 'Arrived late', p_mark: 'present' })
      eq([fixed.billing.state, fixed.correction_note, (await w.one('select mark from attendance_logs')).mark], ['voided', 'Arrived late', 'present'])
      eq((await w.one('select count(*)::int n from payment_obligations where not superseded')).n, 0)
      await assert.rejects(mark(), /marked present/)
      eq((await f.outcomes(f.parent)).length, 1)
    })
    await w.check('correcting a paid fee asks the instructor instead of erasing the payment', async () => {
      await w.db.query('delete from attendance_logs')
      const a = await mark(), due = (await w.one('select obligation_id id from billing_adjustments where id=$1', [a.billing.id])).id
      await w.rpc(f.teacher, 'record_payment', { oid: due, request_id: crypto.randomUUID(), record_status: 'recorded', record_note: '' })
      eq((await w.rpc(f.teacher, 'correct_no_show', { p_outcome_id: a.id, p_note: 'Mistake' })).billing.state, 'needs_review')
      eq((await w.rpc(f.teacher, 'get_billing_reviews')).length, 1)
    })
  }),
])
