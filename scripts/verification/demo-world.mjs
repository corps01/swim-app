// One small, believable swim business with made-up people, for looking at whole screens and journeys.
//   const d = await demoWorld(app.world)
// Everything is dated from today, so there is always a past, a today and a future.
const key = () => crypto.randomUUID()
export const plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)
export const weekday = date => new Date(date + 'T12:00Z').getUTCDay() || 7

export async function demoWorld(w) {
  const sql = (text, args) => w.db.query(text, args), id = async (text, args) => (await w.one(text, args)).id
  const today = (await w.one("select to_char((now() at time zone 'America/New_York')::date,'YYYY-MM-DD') d")).d
  const teacher = await w.person('instructor', 'Maya Torres', { email: 'maya@example.invalid' })
  const jordan = await w.person('parent', 'Jordan Lee', { email: 'jordan@example.invalid' }), sam = await w.person('parent', 'Sam Patel', { email: 'sam@example.invalid' })
  const fresh = await w.person('parent', 'Riley Chen', { email: 'riley@example.invalid' }), newTeacher = await w.person('instructor', 'Devon Brooks', { email: 'devon@example.invalid' })
  await sql("update profiles set phone='+1 555 010 2233' where id=$1", [jordan]); await sql("update profiles set phone='+1 555 010 4455' where id=$1", [sam])
  const mia = await w.student(jordan, 'Mia', 'Lee', '2021-04-12'), theo = await w.student(jordan, 'Theo', 'Lee', '2019-09-03'), ava = await w.student(sam, 'Ava', 'Patel', '2020-06-21')
  await sql("update children set notes='Mild asthma. Inhaler in the blue bag.' where id=$1", [mia])

  await sql("insert into instructor_branding(instructor_id,business_name,student_term_singular,student_term_plural) values($1,'Blue Lane Swim','swimmer','swimmers') on conflict(instructor_id) do update set business_name=excluded.business_name,student_term_singular=excluded.student_term_singular,student_term_plural=excluded.student_term_plural", [teacher])
  await sql("insert into instructor_public_pages(instructor_id,headline,bio,published) values($1,'Calm, confident swimmers','Ten years teaching water safety to young children.',true) on conflict(instructor_id) do update set headline=excluded.headline,bio=excluded.bio", [teacher])
  const place = (name, address, notes) => id("insert into instructor_locations(instructor_id,name,address,city,lat,lng,is_public,parking,what_to_bring) values($1,$2,$3,'Austin',30.27,-97.74,true,$4,'Towel, goggles and a dry change of clothes') returning id", [teacher, name, address, notes])
  const pool = await place('Lakeside Pool', '120 Lake Dr', 'Free lot behind the building'), club = await place('Hillcrest Club', '8 Hill Rd', 'Street parking on Hill Rd')
  await w.rpc(teacher, 'save_location_access', { p_location_id: pool, p_gate_code: '4471', p_entry_instructions: 'Use the side gate by the tennis courts.', p_release_hours: 24 })
  await sql("insert into course_types(instructor_id,name,duration_minutes) values($1,'Water safety',30),($1,'Refresher',10)", [teacher])

  const dow = weekday(today), others = [1, 2, 3, 4, 5, 6, 7].filter(d => d !== dow), base = { location: 'Lakeside Pool', facility: pool, from: plus(today, -28), until: plus(today, 70) }
  const starter = await w.course(teacher, { ...base, name: 'Beginner Water Safety', days: [dow, others[1], others[3]], start: '09:00', end: '20:00', places: 2, price: 45, capacity: 8 })
  const refresher = await w.course(teacher, { ...base, name: 'Private Refresher', location: 'Hillcrest Club', facility: club, days: [others[0], others[2]], minutes: 10, start: '15:00', end: '16:00', places: 1, price: 60, capacity: 1, waitlist: true })
  const clinic = await w.course(teacher, { ...base, name: 'Stroke Clinic', days: [others[4]], minutes: null, start: '10:00', end: '11:00', places: 6, price: 30 })
  await sql(`update classes c set schedule_details=(select format_schedule_details_summary(array_agg(r.day_of_week order by r.day_of_week)::int[],min(r.start_time),min(r.end_time)) from class_schedule_rules r where r.class_id=c.id)`)
  await w.rpc(teacher, 'set_course_policy', { p_class_id: starter.id, p_cutoff_hours: 24, p_on_time: 'credit', p_on_time_amount: 45, p_late: 'fee', p_late_amount: 20, p_no_show: 'fee', p_no_show_amount: 45 })
  await w.enroll(starter.id, mia, { [dow]: '19:00', [others[1]]: '09:00' }); await w.enroll(starter.id, ava, { [dow]: '19:00' }); await w.enroll(refresher.id, ava, { [others[0]]: '15:00' }); await w.enroll(clinic.id, theo)
  await sql("update child_instructor_relationships set created_at=now()-interval '30 days'"); await sql("update class_slot_assignments set created_at=now()-interval '30 days'")
  // Those weekly times are a month old, so they were not added after today's Session.
  await sql('delete from private.past_sessions'); await sql('delete from private.kept_courses')

  const question = (category, text, type) => id('insert into question_bank(instructor_id,category,question_text,input_type) values($1,$2,$3,$4) returning id', [teacher, category, text, type]).catch(() => null)
  const daily = await id("select id from question_bank where category='isr_buds' limit 1").catch(() => null) ?? await question('isr_buds', 'Any illness in the last 24 hours?', 'yes_no')
  const form = async (title, q) => { const t = await id('insert into form_templates(instructor_id,title,description,is_active) values($1,$2,$3,true) returning id', [teacher, title, 'Please answer before the first Session.']); if (q) await sql('insert into form_template_questions(template_id,question_id,sort_order,is_required) values($1,$2,0,true)', [t, q]); return t }
  const check = await form('Daily health check', daily), waiver = await form('Pool rules and waiver', await id("select id from question_bank where category<>'isr_buds' and instructor_id is null limit 1").catch(() => null))
  for (const t of [check, waiver]) await sql('insert into class_forms(class_id,template_id,is_mandatory_for_enrollment) values($1,$2,$3)', [starter.id, t, t === waiver])

  for (const back of [7, 14, 21]) {
    const day = plus(today, -back)
    for (const [child, mark] of [[mia, back === 14 ? 'absent' : 'present'], [ava, 'present']]) await sql('insert into attendance_logs(class_id,child_id,session_date,mark,marked_by) values($1,$2,$3,$4,$5)', [starter.id, child, day, mark, teacher])
    await sql("insert into progress_logs(child_id,instructor_id,class_id,note,created_at) values($1,$2,$3,$4,($5::date+time '19:20') at time zone 'America/New_York')", [mia, teacher, starter.id, ['Floated alone for ten seconds.', 'Blew bubbles and kicked with the board.', 'First day. Comfortable getting her face wet.'][back / 7 - 1], day])
  }
  const booking = async (course, child, parent, start, day, price, approve = true) => {
    const b = await w.rpc(parent, 'request_course_booking', { p_course: course.id, p_rule: course.rules[day], p_time: start, p_student: child, p_expected_price: price, p_accepted: true })
    if (approve) await w.rpc(teacher, 'review_booking_request', { p_request_id: b.id, p_action: 'approve' })
    return b
  }
  const paid = await booking(starter, theo, jordan, '09:30', others[3], 45)
  await sql(`insert into payments(booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,status,paypal_order_id,paypal_capture_id,receipt_number,paid_at,snapshot)
    values($1,$2,$3,$4,$5,$6,45,'completed','ORDER1','CAPTURE1','DG-1001',now()-interval '2 days',(select b.details||jsonb_build_object('course',c.name,'swimmer',b.swimmer_name,'parent',b.parent_name,'day',b.day_of_week,'time',b.slot_start_time) from booking_requests b join classes c on c.id=b.course_id where b.id=$1))`,
  [paid.id, starter.id, starter.rules[others[3]], teacher, jordan, theo])
  await sql("update booking_requests set payment_status='paid' where id=$1", [paid.id])
  const zoe = await w.student(sam, 'Zoe', 'Patel', '2022-02-02'), pending = await booking(starter, zoe, sam, '10:00', others[1], 45, false).catch(error => { console.log('booking', error.message); return null })
  const enrollment = await id('select id from child_instructor_relationships where class_id=$1 and child_id=$2', [starter.id, mia])
  await w.rpc(teacher, 'save_billing_plan', { eid: enrollment, session_day: plus(today, 7), stages: JSON.stringify([{ name: 'Session', kind: 'percent', value: 100, dueRule: 'selected_session', daysBefore: 0 }]), expected_revision: 0 }).catch(error => console.log('plan', error.message))

  const submit = (user, kind, items) => w.rpc(user, 'submit_schedule_change', { p_key: key(), p_kind: kind, p_items: JSON.stringify(items), p_accepted: true })
  const next = async (day, after = 1) => w.nextDate(day, after)
  const single = await submit(sam, 'one_time', [{ child: ava, class: starter.id, date: await next(others[3]), start: '11:00' }])
  const soon = await next(others[1], 2); await w.rpc(jordan, 'cancel_session_booking', { p_class_id: starter.id, p_child_id: mia, p_date: soon, p_start: '09:00', p_reason: 'Doctor visit' })
  const template = await w.rpc(teacher, 'save_announcement', { p_id: key(), p_title: 'Lane 3 closed Friday', p_body: 'We will use lane 1 this Friday. Same times.', p_audience: { kind: 'families' } }).catch(error => { console.log('announcement', error.message); return null })
  return { today, dow, others, teacher, newTeacher, jordan, sam, fresh, mia, theo, ava, pool, club, starter, refresher, clinic, check, waiver, paid, pending, single, enrollment, announcement: template?.id ?? template, next }
}
