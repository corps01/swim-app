// Synthetic checks for the harder cases across migrations 62 to 70, one per problem found in review. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual
const plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)
const setup = async w => {
  const f = await family(w)
  const book = async (user, child, course, date, start = '09:00') => (await f.review((await f.submit(user, 'one_time', [{ child, class: course, date, start }])).id)).status
  const cancel = (user, course, child, date, start = '09:00') => w.rpc(user, 'cancel_session_booking', { p_class_id: course, p_child_id: child, p_date: date, p_start: start })
  const assign = (child, course, day, start) => w.rpc(f.teacher, 'assign_class_slot', { p_class_id: course, p_child_id: child, p_day_of_week: day, p_slot_start: start })
  const roster = async (course, date) => (await w.rows("select to_char(s.start_time,'HH24:MI') t,c.first_name n from private.student_sessions($1,$2,$2) s join children c on c.id=s.child_id where not s.cancelled order by 1,2", [course, date])).map(r => `${r.n} ${r.t}`)
  const policy = (course, p) => w.rpc(f.teacher, 'set_course_policy', { p_class_id: course, p_cutoff_hours: 24, p_on_time: 'none', p_on_time_amount: null, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null, ...p })
  const adjustments = course => w.rows('select a.kind,a.state,a.note from billing_adjustments a join session_outcomes o on o.id=a.outcome_id where o.class_id=$1 order by a.created_at,a.id', [course])
  const paid = async (n, child, parent, start = '09:00', day = 1) => {
    const b = await w.rpc(parent, 'request_course_booking', { p_course: n.id, p_rule: n.rules[day], p_time: start, p_student: child, p_expected_price: 100, p_accepted: true })
    await w.rpc(f.teacher, 'review_booking_request', { p_request_id: b.id, p_action: 'approve' })
    await w.db.query(`insert into payments(booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,status,paypal_order_id,paypal_capture_id,receipt_number,paid_at,snapshot)
      values($1,$2,$3,$4,$5,$6,100,'completed',$7,$7,$7,now(),'{}')`, [b.id, n.id, n.rules[day], f.teacher, parent, child, b.id.slice(0, 12)])
    return b
  }
  return { ...f, book, cancel, assign, roster, policy, adjustments, paid }
}

await Promise.all([
  suite('Capacity by date', async w => {
    const f = await setup(w), d = await w.nextDate(1, 5)
    await w.check('a refilled place blocks neither course edits nor other date changes', async () => {
      const c = await w.course(f.teacher, { places: 1 }); await w.enroll(c.id, f.ana, { 1: '09:00' })
      await f.cancel(f.parent, c.id, f.ana, d); eq(await f.book(f.other, f.cal, c.id, d), 'approved')
      await w.db.query("update class_slot_assignments set slot_start_time=slot_start_time where class_id=$1", [c.id])
      await w.db.query("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)", [c.id, plus(d, 2)])
      eq(await f.roster(c.id, d), ['Cal 09:00']); eq(await f.roster(c.id, plus(d, 7)), ['Ana 09:00'])
    })
    await w.check('an old absence never frees a place for a new weekly student', async () => {
      const c = await w.course(f.teacher, { places: 1, start: '12:00', end: '14:00' }); await w.enroll(c.id, f.ana, { 1: '12:00' }); await w.enroll(c.id, f.ben)
      await f.cancel(f.parent, c.id, f.ana, d, '12:00'); eq(await f.book(f.other, f.cal, c.id, d, '12:00'), 'approved')
      await w.db.query('delete from class_slot_assignments where class_id=$1 and child_id=$2', [c.id, f.ana])
      await assert.rejects(f.assign(f.ben, c.id, 1, '12:00'), /full|taken|reserved/i)
      eq(await f.roster(c.id, d), ['Cal 12:00'])
    })
    await w.check('moving a weekly time to another course releases the first one', async () => {
      const a = await w.course(f.teacher, { places: 2, start: '15:00', end: '16:00' }), b = await w.course(f.teacher, { places: 2, start: '16:00', end: '17:00' })
      await w.enroll(a.id, f.ana, { 1: '15:00' }); await w.enroll(b.id, f.ana)
      const r = await f.submit(f.teacher, 'reschedule', [{ child: f.ana, class: b.id, day: 1, start: '16:00', from_class: a.id, from_day: 1, from_start: '15:00' }])
      eq(r.status, 'approved')
      eq([await f.roster(a.id, d), await f.roster(b.id, d)], [[], ['Ana 16:00']])
    })
    await w.check('a guest who takes the weekly time can still cancel that date', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '18:00', end: '19:00' }); eq(await f.book(f.other, f.cal, c.id, d, '18:00'), 'approved')
      await w.db.query('update child_instructor_relationships set dated_only=false where class_id=$1', [c.id]); await f.assign(f.cal, c.id, 1, '18:00')
      await f.cancel(f.other, c.id, f.cal, d, '18:00'); eq(await f.roster(c.id, d), [])
    })
    await w.check('a date already moved to the new weekly time is kept', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '21:00', end: '22:00' }); await w.enroll(c.id, f.ana, { 1: '21:00' })
      const r = await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: c.id, date: d, start: '21:30', from_class: c.id, from_date: d, from_start: '21:00' }]); eq((await f.review(r.id)).status, 'approved')
      await f.assign(f.ana, c.id, 1, '21:30'); eq([await f.roster(c.id, d), await f.roster(c.id, plus(d, 7))], [['Ana 21:30'], ['Ana 21:30']])
    })
    await w.check('an empty moved Session that already started does not block edits', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '00:00', end: '01:00' }), today = (await w.one("select to_char((now() at time zone 'America/New_York')::date,'YYYY-MM-DD') d")).d
      await w.enroll(c.id, f.ben, { 2: '00:30' })
      await w.db.query("insert into session_moves(class_id,base_date,base_start,new_date,new_start,moved_by) values($1,$2,'00:00',$3,'00:00',$4)", [c.id, plus(today, 1), today, f.teacher])
      await f.assign(f.ben, c.id, 2, '00:00'); await w.db.query('select private.check_course_dates($1)', [c.id])
    })
    await w.check('a request to keep the same time is refused', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '20:00', end: '21:00' }); await w.enroll(c.id, f.ana, { 1: '20:00' })
      await assert.rejects(f.submit(f.parent, 'reschedule', [{ child: f.ana, class: c.id, date: d, start: '20:00', from_class: c.id, from_date: d, from_start: '20:00' }]), /different time/)
    })
    await w.check('a Session moved after the family asked is not approved', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '07:00', end: '08:00' }), r = await f.submit(f.other, 'one_time', [{ child: f.cal, class: c.id, date: d, start: '07:00' }])
      const other = await w.course(f.teacher, { places: 2, start: '07:00', end: '08:00' })
      await w.enroll(c.id, f.ben, { 1: '07:00' })
      await w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: d, p_start: '07:00', p_new_date: plus(d, 1), p_new_start: '06:00', p_preview: false })
      const out = await f.review(r.id)
      eq([out.status, out.problems[0].reason, !!other.id], ['conflict', 'session_changed', true])
    })
  }),
  suite('Past Sessions and private places', async w => {
    const f = await setup(w), yesterday = (await w.one("select to_char((now() at time zone 'America/New_York')::date-1,'YYYY-MM-DD') d")).d, dow = new Date(yesterday + 'T12:00Z').getUTCDay() || 7
    await w.check('changing a weekly time leaves yesterday as it happened', async () => {
      const c = await w.course(f.teacher, { places: 2 }); await w.enroll(c.id, f.ana, { [dow]: '09:00' })
      eq(await f.roster(c.id, yesterday), ['Ana 09:00'])
      await f.assign(f.ana, c.id, dow, '10:00'); eq([await f.roster(c.id, yesterday), await f.roster(c.id, plus(yesterday, 7))], [['Ana 09:00'], ['Ana 10:00']])
      await w.db.query('delete from class_slot_assignments where class_id=$1', [c.id]); eq([await f.roster(c.id, yesterday), await f.roster(c.id, plus(yesterday, 7))], [['Ana 09:00'], []])
      await w.db.query("update class_schedule_rules set start_time='13:00',end_time='14:00' where class_id=$1", [c.id]); eq(await f.roster(c.id, yesterday), ['Ana 09:00'])
      await w.db.query("update child_instructor_relationships set status='inactive' where class_id=$1", [c.id]); eq(await f.roster(c.id, yesterday), ['Ana 09:00'])
    })
    await w.check('a new weekday adds nothing to the past', async () => {
      const c = await w.course(f.teacher, { days: [dow], minutes: null, start: '16:00', end: '17:00' }), other = dow === 1 ? 7 : dow - 1; await w.enroll(c.id, f.ana)
      await w.db.query("insert into class_schedule_rules(class_id,day_of_week,start_time,end_time,effective_from,effective_until,max_students,is_public) values($1,$2,'16:00','17:00',current_date-30,current_date+90,1,true)", [c.id, other])
      eq([await f.roster(c.id, plus(yesterday, -1)), await f.roster(c.id, yesterday), await f.roster(c.id, plus(yesterday, 6))], [[], ['Ana 16:00'], ['Ana 16:00']])
    })
    const rival = await w.person('instructor', 'Rival')
    const place = (await w.one("insert into instructor_locations(instructor_id,name,address,is_public) values($1,'Private yard','9 Hidden Rd',false) returning id", [f.teacher])).id
    await w.rpc(f.teacher, 'save_location_access', { p_location_id: place, p_gate_code: 'AB-77 31', p_entry_instructions: null, p_release_hours: 48 })
    await w.check('another instructor cannot attach this location to their own course', async () => {
      const c = await w.course(rival)
      await assert.rejects(w.as(rival, q => q('update classes set facility_id=$1 where id=$2', [place, c.id])), /saved locations|permission denied/)
      for (const [table, id] of [['classes', 'id'], ['class_schedule_rules', 'class_id']]) await assert.rejects(w.db.query(`update ${table} set facility_id=$1 where ${id}=$2`, [place, c.id]), /saved locations/)
    })
    await w.check('a hidden location stays hidden until the family has a place', async () => {
      const c = await w.course(f.teacher, { places: 3, facility: place }), day = await w.nextDate(2, 4)
      const ask = () => w.rpc(f.other, 'get_session_openings', { p_class_id: c.id, p_child_id: f.cal, p_from: day, p_to: day })
      assert.doesNotMatch(JSON.stringify(await ask()), /Private yard|Hidden/)
      assert.doesNotMatch(JSON.stringify(await f.preview(f.other, 'one_time', [{ child: f.cal, class: c.id, date: day, start: '09:00' }])), /Private yard|Hidden/)
      await f.book(f.other, f.cal, c.id, day); assert.match(JSON.stringify(await ask()), /Private yard/)
    })
    await w.check('a move note cannot carry the gate code, however it is written', async () => {
      const c = await w.course(f.teacher, { places: 3, facility: place, start: '14:00', end: '15:00' }), day = await w.nextDate(3, 4); await w.enroll(c.id, f.ana, { 3: '14:00' })
      for (const note of ['Code AB-77 31', 'use ab7731 at the door']) await assert.rejects(w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: day, p_start: '14:00', p_new_date: plus(day, 1), p_new_start: '14:00', p_note: note, p_preview: false }), /code/i)
      for (const note of ['We start at 14:30, not 7731', 'Call 555-773-1200']) await w.db.query('select private.check_message_text($1,$2,false)', [f.teacher, note])
      await w.rpc(f.teacher, 'save_location_access', { p_location_id: place, p_gate_code: '1030', p_entry_instructions: null, p_release_hours: 48 })
      await w.db.query('select private.check_message_text($1,$2,false)', [f.teacher, 'We start at 10:30. Call 555-110-3012']); await assert.rejects(w.db.query('select private.check_message_text($1,$2,false)', [f.teacher, 'Gate 10-30.']), /gate code/)
    })
  }),
  suite('Billing after changes', async w => {
    const f = await setup(w), d = await w.nextDate(1, 5)
    // A credit is recorded only against something billed or paid.
    const billed = async course => w.db.query(`insert into billing_plans(enrollment_id,session_date,stages) select id,$2,'[{"name":"Session"}]' from child_instructor_relationships where class_id=$1`, [course, d])
    const sendable = async a => (await w.service(async () => (await w.one('select claim_session_refund($1,$2) v', [f.teacher, a])).v))
    await w.check('taking a Session back removes its credit, and cancelling again records one', async () => {
      const c = await w.course(f.teacher, { places: 2 }); await f.policy(c.id, { p_on_time: 'credit', p_on_time_amount: 20 }); await w.enroll(c.id, f.ana, { 1: '09:00' }); await billed(c.id)
      await f.cancel(f.parent, c.id, f.ana, d); await f.book(f.parent, f.ana, c.id, d); eq((await f.adjustments(c.id)).map(a => a.state), ['voided'])
      await f.cancel(f.parent, c.id, f.ana, d); eq((await f.adjustments(c.id)).map(a => a.state), ['voided', 'recorded'])
    })
    await w.check('a used credit stands when the Session is cancelled again', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '12:00', end: '13:00' }); await f.policy(c.id, { p_on_time: 'credit', p_on_time_amount: 20 }); await w.enroll(c.id, f.ana, { 1: '12:00' }); await billed(c.id)
      const one = await f.cancel(f.parent, c.id, f.ana, d, '12:00'); await w.rpc(f.teacher, 'settle_billing_review', { p_id: one.billing.id, p_note: 'January bill' })
      await f.book(f.parent, f.ana, c.id, d, '12:00'); eq((await f.adjustments(c.id)).map(a => a.state), ['needs_review'])
      await f.cancel(f.parent, c.id, f.ana, d, '12:00'); eq((await f.adjustments(c.id)).map(a => a.state), ['settled'])
    })
    await w.check('a refund is never sent for a Session the student took back, and a late one asks', async () => {
      const c = await w.course(f.teacher, { places: 2, price: 100, start: '14:00', end: '15:00' }); await f.policy(c.id, { p_on_time: 'refund', p_on_time_amount: 40 }); await f.paid(c, f.ana, f.parent, '14:00')
      const one = await f.cancel(f.parent, c.id, f.ana, d, '14:00'); eq(one.billing.state, 'ready')
      await f.book(f.parent, f.ana, c.id, d, '14:00'); eq((await f.adjustments(c.id)).map(a => a.state), ['voided']); await assert.rejects(sendable(one.billing.id))
      const two = await f.cancel(f.parent, c.id, f.ana, d, '14:00'); eq((await sendable(two.billing.id)).state, 'sending')
      await f.book(f.parent, f.ana, c.id, d, '14:00'); const again = await sendable(two.billing.id); eq([again.state, again.closed], ['sending', true])
      await w.service(() => w.one("select finish_session_refund($1,'refunded','late1')", [two.billing.id]))
      eq((await f.adjustments(c.id)).map(a => a.state), ['voided', 'needs_review'])
    })
    await w.check('a student can leave a paid course, return, cancel and leave again', async () => {
      const c = await w.course(f.teacher, { places: 2, price: 100, start: '16:00', end: '17:00' }); await f.paid(c, f.ben, f.parent, '16:00')
      const leave = () => w.rpc(f.parent, 'parent_cancel_course_booking', { p_class_id: c.id, p_child_id: f.ben })
      await leave()
      await w.db.query("update child_instructor_relationships set status='active' where class_id=$1", [c.id]); await f.assign(f.ben, c.id, 1, '16:00')
      eq((await f.adjustments(c.id)).map(a => a.state), ['needs_review'])
      eq((await f.cancel(f.parent, c.id, f.ben, d, '16:00')).kind, 'cancelled'); await leave()
    })
    await w.check('cancelling again while a refund is on its way keeps that one refund', async () => {
      const c = await w.course(f.teacher, { places: 2, price: 100, start: '10:00', end: '11:00' }); await f.policy(c.id, { p_on_time: 'refund', p_on_time_amount: 30 }); await f.paid(c, f.ana, f.parent, '10:00')
      const one = await f.cancel(f.parent, c.id, f.ana, d, '10:00'); eq((await sendable(one.billing.id)).state, 'sending')
      await f.book(f.parent, f.ana, c.id, d, '10:00'); const two = await f.cancel(f.parent, c.id, f.ana, d, '10:00')
      eq([two.billing.id, two.billing.state, (await f.adjustments(c.id)).length], [one.billing.id, 'sending', 1])
      await w.service(() => w.one("select finish_session_refund($1,'refunded','once1')", [one.billing.id])); eq((await f.adjustments(c.id)).map(a => a.state), ['refunded'])
    })
    await w.check('a paid course can be left after its dates end, years ahead, or without a weekly time, and leaving twice asks once', async () => {
      for (const [from, until] of [[plus(d, -80), plus(d, -20)], [plus(d, 800), plus(d, 900)]]) {
        const c = await w.course(f.teacher, { places: 2, price: 100, start: '11:00', end: '12:00' }); await f.paid(c, f.ben, f.parent, '11:00')
        await w.db.query('delete from class_slot_assignments where class_id=$1', [c.id]); await w.db.query('update class_schedule_rules set effective_from=$2,effective_until=$3 where class_id=$1', [c.id, from, until])
        for (let i = 0; i < 2; i++) { await w.db.query("update child_instructor_relationships set status='active' where class_id=$1", [c.id]); await w.rpc(f.parent, 'parent_cancel_course_booking', { p_class_id: c.id, p_child_id: f.ben }) }
        eq((await f.adjustments(c.id)).map(a => a.state), ['needs_review'])
      }
    })
    await w.check('marking a corrected no-show again keeps a fee that was already paid', async () => {
      const yesterday = (await w.one("select to_char((now() at time zone 'America/New_York')::date-1,'YYYY-MM-DD') d")).d, dow = new Date(yesterday + 'T12:00Z').getUTCDay() || 7
      const c = await w.course(f.teacher, { places: 2, start: '08:00', end: '09:00' }); await f.policy(c.id, { p_no_show: 'fee', p_no_show_amount: 15 }); await w.enroll(c.id, f.ana, { [dow]: '08:00' })
      const mark = () => w.rpc(f.teacher, 'mark_no_show', { p_class_id: c.id, p_child_id: f.ana, p_date: yesterday, p_start: '08:00' })
      const one = await mark(), bill = await w.one('select obligation_id v from billing_adjustments where outcome_id=$1', [one.id])
      await w.rpc(f.teacher, 'record_payment', { oid: bill.v, request_id: crypto.randomUUID(), record_status: 'recorded', record_note: '' })
      await w.rpc(f.teacher, 'correct_no_show', { p_outcome_id: one.id, p_note: 'Mistake' }); eq((await f.adjustments(c.id)).map(a => a.state), ['needs_review'])
      await mark(); eq((await f.adjustments(c.id)).map(a => a.state), ['recorded'])
    })
    await w.check('leaving a course that starts in five months still asks about the payment', async () => {
      const from = plus(d, 150), c = await w.course(f.teacher, { places: 2, price: 100, from, until: plus(from, 60), start: '19:00', end: '20:00' }); await f.paid(c, f.ben, f.parent, '19:00')
      await w.rpc(f.parent, 'parent_cancel_course_booking', { p_class_id: c.id, p_child_id: f.ben }); eq((await f.adjustments(c.id)).map(a => a.state), ['needs_review'])
    })
    await w.check('a place added later keeps the policy accepted for it', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '20:00', end: '22:00' }); await w.enroll(c.id, f.ana, { 1: '20:00' })
      const p = await f.policy(c.id, { p_no_show: 'fee', p_no_show_amount: 30 })
      const r = await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: c.id, day: 3, start: '20:00', from_class: c.id, from_day: 1, from_start: '20:00', policy: p.id }]); eq((await f.review(r.id)).status, 'approved')
      const day = await w.nextDate(3, 5); eq((await w.one("select private.session_policy($1,$2,$3,'20:00') v", [c.id, f.ana, day])).v, p.id)
    })
    await w.check('money the provider is confirming is not shown as owed', async () => {
      const c = await w.course(f.teacher, { places: 2, price: 100, start: '22:00', end: '23:00' }), b = await f.paid(c, f.ben, f.parent, '22:00')
      const due = () => w.rpc(f.teacher, 'get_owner_metric_rows', { p_figure: 'outstanding', p_from: plus(d, -40), p_through: plus(d, 20), p_class_id: c.id })
      await w.db.query("update payments set status='pending' where booking_request_id=$1", [b.id]); await w.db.query("update booking_requests set payment_status='pending' where id=$1", [b.id]).catch(() => {})
      eq((await due()).total, 0)
      await w.db.query('update payments set paypal_capture_id=null where booking_request_id=$1', [b.id]); eq((await due()).total, 1)
    })
  }),
  suite('Notices after changes', async w => {
    const f = await setup(w), notices = (where = 'true', args = []) => w.rows(`select n.* from notifications n where ${where} order by created_at,id`, args)
    await w.check('a date change reaches only the students who have that Session', async () => {
      const c = await w.course(f.teacher, { places: 2 }), d = await w.nextDate(1, 5); await w.enroll(c.id, f.ana, { 1: '09:00' }); await w.enroll(c.id, f.cal, { 2: '09:00' }); await w.db.query('delete from notifications')
      await w.db.query("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)", [c.id, d])
      const told = await notices("type='session_cancelled'"); eq([...new Set(told.map(n => n.user_id))], [f.parent])
      await w.db.query("update class_schedule_exceptions set is_cancelled=false where class_id=$1", [c.id])
      const all = await notices("role='parent' and metadata ? 'schedule_id'"); eq(all.length, 2)
      eq((await w.one('select private.notice_obsolete(n) v from notifications n where id=$1', [all[0].id])).v, 'A newer change replaced this')
      eq((await w.one('select private.notice_obsolete(n) v from notifications n where id=$1', [all[1].id])).v, null)
    })
    await w.check('a weekly move sends one notice with both times', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '12:00', end: '14:00' }); await w.enroll(c.id, f.ana, { 1: '12:00' }); await w.db.query('delete from notifications')
      const r = await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: c.id, day: 3, start: '13:00', from_class: c.id, from_day: 1, from_start: '12:00' }]); await f.review(r.id)
      const told = await notices("user_id=$1", [f.parent]); eq(told.map(n => n.type), ['weekly_time_changed'])
      const { copy } = await w.one("select private.message_copy(n,'email') copy from notifications n where id=$1", [told[0].id]).catch(() => ({ copy: told[0].body }))
      assert.match(JSON.stringify(copy), /Wednesdays at 1:00 PM \(was .*Mondays at 12:00 PM\)/)
    })
    await w.check('a second weekly change replaces the first notice', async () => {
      const c = await w.course(f.teacher, { places: 2, start: '19:00', end: '20:00' }); await w.enroll(c.id, f.ana, { 1: '19:00' }); await w.db.query('delete from notifications')
      for (const [from_day, day] of [[1, 3], [3, 4]]) await f.review((await f.submit(f.parent, 'reschedule', [{ child: f.ana, class: c.id, day, start: '19:00', from_class: c.id, from_day, from_start: '19:00' }])).id)
      eq((await w.rows("select private.notice_obsolete(n) v from notifications n where type='weekly_time_changed' order by metadata->>'day'")).map(r => r.v), ['The weekly time changed again', null])
    })
    await w.check('several bookings in one request are one alert for the instructor', async () => {
      const c = await w.course(f.teacher, { places: 3, start: '15:00', end: '16:00' }); await w.db.query('delete from notifications')
      await f.submit(f.parent, 'weekly', [f.ana, f.ben].map(child => ({ child, class: c.id, day: 1, start: '15:00', price: 40 })))
      eq((await notices('user_id=$1', [f.teacher])).length, 1)
    })
    await w.check('entry details are announced once when they open, without saying what they are', async () => {
      const place = (await w.one("insert into instructor_locations(instructor_id,name,is_public) values($1,'Gate',true) returning id", [f.teacher])).id
      await w.rpc(f.teacher, 'save_location_access', { p_location_id: place, p_gate_code: 'GATE-7731', p_entry_instructions: null, p_release_hours: 2 })
      const c = await w.course(f.teacher, { places: 2, start: '17:00', end: '18:00', facility: place }), d = await w.nextDate(4, 5); await w.enroll(c.id, f.ana, { 4: '17:00' }); await w.db.query('delete from notifications')
      const at = +(await w.one("select ($1::date+time '17:00') at time zone 'America/New_York' v", [d])).v, tick = ms => w.db.query('select private.queue_reminders($1)', [new Date(ms)])
      const count = async () => (await notices("type='entry_ready' and metadata->>'class_id'=$1", [c.id]))
      await tick(at - 2 * 36e5 - 6e4); eq((await count()).length, 0); await tick(at - 2 * 36e5); await tick(at - 36e5); eq((await count()).length, 1)
      assert.doesNotMatch(JSON.stringify(await count()), /7731/)
      // A code added after the 24-hour reminder still gets its own notice.
      await w.db.query('delete from notifications'); await w.db.query('delete from private.location_access'); await w.db.query("update child_instructor_relationships set created_at=now()-interval '60 days'")
      await tick(at - 24 * 36e5); eq((await notices("type='session_reminder' and metadata->>'class_id'=$1", [c.id])).length, 1)
      await w.rpc(f.teacher, 'save_location_access', { p_location_id: place, p_gate_code: 'GATE-7731', p_entry_instructions: null, p_release_hours: 24 }); await tick(at - 10 * 36e5); eq((await count()).length, 1)
    })
  }),
])
