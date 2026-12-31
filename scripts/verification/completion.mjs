// Synthetic checks for migration 67. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual, plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)

await suite('Session completion', async w => {
  const f = await family(w), rival = await w.person('instructor', 'Rival')
  const day = (await w.one("select to_char((now() at time zone 'America/New_York')::date-1,'YYYY-MM-DD') d")).d, dow = new Date(day + 'T12:00Z').getUTCDay() || 7
  const c = await w.course(f.teacher, { places: 2 })
  await w.enroll(c.id, f.ana, { [dow]: '09:00' }); await w.enroll(c.id, f.cal, { [dow]: '09:00' })
  eq(await w.rows('select student from private.session_records($1,$2,$2)', [c.id, day]), []) // They joined after it ended.
  await w.db.query("update class_slot_assignments set created_at=now()-interval '60 days'")
  const set = (complete = true, extra = {}, user = f.teacher, conn) => w.rpc(user, 'set_session_complete', { p_class_id: c.id, p_date: day, p_start: '09:00', p_complete: complete, ...extra }, conn)
  const list = async (user = f.teacher) => w.rpc(user, 'get_session_completions', { p_from: day, p_to: day })
  const quiet = async () => w.one(`select (select count(*)::int from attendance_logs) marks,(select count(*)::int from form_submissions) forms,(select count(*)::int from session_outcomes) outcomes`)
  const daily = async () => {
    const id = crypto.randomUUID(), q = (await w.one("select id from question_bank where category='isr_buds' limit 1")).id
    await w.db.query('insert into form_templates(id,instructor_id,title) values($1,$2,$3)', [id, f.teacher, 'Daily'])
    await w.db.query('insert into form_template_questions(template_id,question_id) values($1,$2)', [id, q])
    await w.db.query('insert into class_forms(class_id,template_id,is_mandatory_for_enrollment) values($1,$2,false)', [c.id, id])
    return id
  }
  await w.check('an ended Session lists what is missing before it is complete', async () => {
    const [row] = await list()
    eq([row.completed_at, row.missing, row.history], [null, { attendance: ['Ana Fixture', 'Cal Fixture'], buds: [], progress: ['Ana Fixture', 'Cal Fixture'] }, []])
  })
  await w.check('repeated taps, and two at once, keep one record and touch nothing else', async () => {
    const before = await quiet()
    const race = await w.race(q => set(true, {}, f.teacher, q), q => set(true, {}, f.teacher, q))
    const again = await set()
    eq([race.blocked, race.other.value.completed_at, again.completed_at], [true, race.winner.completed_at, race.winner.completed_at])
    eq((await w.one('select count(*)::int n from session_completions')).n, 1)
    eq(await quiet(), before)
  })
  await w.check('missing records follow attendance, the daily check-in and progress posts', async () => {
    const template = await daily()
    eq((await list())[0].missing.buds, ['Ana Fixture', 'Cal Fixture'])
    await w.db.query("insert into attendance_logs(class_id,child_id,session_date,mark,marked_by) values($1,$2,$3,'present',$4),($1,$5,$3,'absent',$4)", [c.id, f.ana, day, f.teacher, f.cal])
    eq((await list())[0].missing, { attendance: [], buds: ['Ana Fixture'], progress: ['Ana Fixture'] })
    await w.db.query("insert into form_submissions(child_id,class_id,template_id,signed_by,answers_json,signed_at,session_date) values($1,$2,$3,$4,'{}',now(),$5)", [f.ana, c.id, template, f.parent, day])
    await w.db.query("insert into progress_logs(child_id,instructor_id,class_id,note,created_at) values($1,$2,$3,'Before',now()-interval '20 days')", [f.ana, f.teacher, c.id])
    eq((await list())[0].missing, { attendance: [], buds: [], progress: ['Ana Fixture'] })
    await w.db.query("insert into progress_logs(child_id,instructor_id,class_id,note) values($1,$2,$3,'Floated')", [f.ana, f.teacher, c.id])
    eq((await list())[0].missing, { attendance: [], buds: [], progress: [] })
  })
  await w.check('a correction keeps history and the Session can be completed again', async () => {
    const before = await quiet()
    const undone = await set(false, { p_note: 'Wrong Session' }); await set(false)
    eq([undone.completed_at, undone.history.length, undone.history[0].note], [null, 1, 'Wrong Session'])
    const redone = await set()
    eq([Boolean(redone.completed_at), redone.history.length], [true, 1])
    eq(await quiet(), before)
  })
  await w.check('not before the end, not when cancelled, and only by the owner', async () => {
    await assert.rejects(set(true, { p_date: plus(day, 7) }), /after it ends/)
    await assert.rejects(set(true, { p_start: '07:00' }), /no longer on the schedule/)
    const old = plus(day, -7)
    await w.db.query('insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)', [c.id, old])
    await assert.rejects(set(true, { p_date: old }), /cancelled/)
    for (const user of [rival, f.parent]) await assert.rejects(set(true, {}, user), /not found/)
    eq(await list(rival), [])
    await assert.rejects(list(f.parent), /instructor account/)
    await assert.rejects(w.as(f.teacher, q => q('select * from session_completions')), /permission denied/)
  })
  await w.check('a moved Session is found by its identity, with one-time guests and without the student who moved out', async () => {
    // Any weekday but yesterday's, when Ana already has a weekly time.
    const other = (dow + 1) % 7 + 1, from = await w.nextDate(other, 3), to = plus(from, 1)
    await w.enroll(c.id, f.ben, { [other]: '10:00' })
    const guest = await f.submit(f.parent, 'one_time', [{ child: f.ana, class: c.id, date: from, start: '10:00' }]); await f.review(guest.id)
    await w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: from, p_start: '10:00', p_new_date: to, p_new_start: '15:00', p_preview: false })
    const find = (user = f.teacher) => w.rpc(user, 'get_instructor_session', { p_class_id: c.id, p_date: from, p_start: '10:00' })
    const s = await find()
    eq([s.date, s.start, s.base_date, s.moved, s.students.map(x => [x.first_name, x.one_time])], [to, '15:00', from, true, [['Ana', true], ['Ben', false]]])
    await w.rpc(f.parent, 'cancel_session_booking', { p_class_id: c.id, p_child_id: f.ben, p_date: from, p_start: '10:00' })
    eq((await find()).students.map(x => x.first_name), ['Ana'])
    const policy = user => w.rpc(user, 'get_student_session_policy', { p_class_id: c.id, p_child_id: f.ana, p_date: from, p_start: '10:00' })
    eq([(await policy(f.teacher)).version, (await policy(f.teacher)).no_show], [1, 'none'])
    await assert.rejects(policy(rival), /not found/)
    eq(await find(rival), null)
    await assert.rejects(find(f.parent), /instructor account/)
  })
})
