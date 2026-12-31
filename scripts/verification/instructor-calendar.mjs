// Synthetic checks for instructor scheduling: two locations, group places, ownership, repeats and a race. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual, reasons = r => r.problems.map(p => p.reason)
const plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)

await suite('Instructor calendar', async w => {
  const f = await family(w), rival = await w.person('instructor', 'Rival')
  const place = async (owner, name) => (await w.one('insert into instructor_locations(instructor_id,name,is_public) values($1,$2,true) returning id', [owner, name])).id
  const north = await place(f.teacher, 'North'), south = await place(f.teacher, 'South'), theirs = await place(rival, 'Rival hall')
  const group = await w.course(f.teacher, { name: 'Group', places: 2, facility: north }), late = await w.course(f.teacher, { name: 'Late', places: 1, facility: south, start: '13:00', end: '15:00' })
  const d = await w.nextDate(3, 4), next = plus(d, 7)
  await w.enroll(group.id, f.ana, { 3: '09:00' }); await w.enroll(group.id, f.ben, { 3: '09:00' })
  const sessions = async (day = d, user = f.teacher) => (await w.rpc(user, 'get_instructor_sessions', { p_from: day, p_to: day })).filter(s => s.students.length).map(s => `${s.course} ${s.date} ${s.start} ${s.place} ${s.students.map(x => x.first_name).sort().join('+')}`)
  const move = (user, o, preview = false, c) => w.rpc(user, 'move_session', { p_class_id: group.id, p_date: d, p_start: '09:00', p_new_date: d, p_new_start: '09:00', ...o, p_preview: preview }, c)
  const here = [`Group ${d} 09:00 North Ana+Ben`]

  await w.check('a student with no link to the instructor cannot be booked or enrolled', async () => {
    await assert.rejects(f.submit(f.teacher, 'one_time', [{ child: await w.student(await w.person('parent', 'Stranger'), 'Dee'), class: group.id, date: d, start: '09:30' }]))
    await assert.rejects(w.rpc(rival, 'enroll_linked_student', { p_class_id: group.id, p_child_id: f.cal }))
  })
  await w.enroll(late.id, f.cal, { 3: '13:00' })
  await w.check('a full group refuses a linked student for one date, every week and a block', async () => {
    eq(reasons(await f.submit(f.teacher, 'one_time', [{ child: f.cal, class: group.id, date: d, start: '09:00' }])), ['full'])
    eq(reasons(await f.submit(f.teacher, 'weekly', [{ child: f.cal, class: group.id, day: 3, start: '09:00' }])), ['full'])
    const block = await f.submit(f.teacher, 'block', [{ child: f.cal, class: group.id, day: 3, start: '09:00', from: d, until: next }])
    eq([block.status, reasons(block)], ['conflict', ['full', 'full']])
    eq(await sessions(), [...here, `Late ${d} 13:00 South Cal`])
  })
  await w.check('a refused Session move names the reason and leaves the original', async () => {
    await f.submit(f.teacher, 'one_time', [{ child: f.cal, class: group.id, date: d, start: '10:00' }])
    const before = await sessions(), refused = await move(f.teacher, { p_new_start: '10:00', p_location_id: south })
    eq([refused.status, reasons(refused)], ['conflict', ['occupied']])
    eq(await sessions(), before)
  })
  await w.check('only the owner can preview or move, and only to an own location', async () => {
    await assert.rejects(move(rival, { p_new_start: '09:30' }, true), /not found/)
    await assert.rejects(move(f.parent, { p_new_start: '09:30' }), /not found|instructor/i)
    await assert.rejects(move(f.teacher, { p_new_start: '09:30', p_location_id: theirs }), /location/i)
    await assert.rejects(move(null, { p_new_start: '09:30' }), /permission denied/)
  })
  await w.check('a whole Session moves to another location once, even when sent twice', async () => {
    const to = { p_new_date: plus(d, 1), p_new_start: '11:30', p_location_id: south }
    eq((await move(f.teacher, to, true)).status, 'preview')
    eq((await move(f.teacher, to)).status, 'moved')
    eq((await move(f.teacher, to)).status, 'moved')
    eq(await sessions(plus(d, 1)), [`Group ${plus(d, 1)} 11:30 South Ana+Ben`])
    eq((await w.one('select count(*)::int n from session_moves where class_id=$1', [group.id])).n, 1)
    eq(await sessions(next), [`Group ${next} 09:00 North Ana+Ben`, `Late ${next} 13:00 South Cal`])
  })
  await w.check('one student moves across courses and locations; the others stay', async () => {
    const item = { child: f.ana, class: late.id, date: next, start: '13:30', from_class: group.id, from_date: next, from_start: '09:00' }
    eq(reasons(await f.submit(f.teacher, 'reschedule', [{ ...item, start: '13:00' }])), ['full'])
    eq(await sessions(next), [`Group ${next} 09:00 North Ana+Ben`, `Late ${next} 13:00 South Cal`])
    const key = crypto.randomUUID(), one = await f.submit(f.teacher, 'reschedule', [item], key)
    eq([one.status, await f.submit(f.teacher, 'reschedule', [item], key)], ['approved', one])
    eq(await sessions(next), [`Group ${next} 09:00 North Ben`, `Late ${next} 13:00 South Cal`, `Late ${next} 13:30 South Ana`])
  })
  const solo = await w.course(f.teacher, { name: 'Solo', start: '16:00', end: '17:00' })
  await w.check('two screens race for the last place: one is booked, one is told it is full', async () => {
    const item = child => [{ child, class: solo.id, date: plus(d, 14), start: '16:00' }]
    const { winner, other, blocked } = await w.race(c => f.submit(f.teacher, 'one_time', item(f.ben), undefined, c), c => f.submit(f.teacher, 'one_time', item(f.cal), undefined, c))
    eq([blocked, winner.status, other.value?.status, reasons(other.value)], [true, 'approved', 'conflict', ['full']])
  })
  await w.check('enrolling a one-time guest makes them a course student, and a repeat is harmless', async () => {
    const status = () => w.one('select status,dated_only from child_instructor_relationships where class_id=$1 and child_id=$2', [group.id, f.cal])
    eq(await status(), { status: 'active', dated_only: true })
    await w.rpc(f.teacher, 'enroll_linked_student', { p_class_id: group.id, p_child_id: f.cal })
    await w.rpc(f.teacher, 'enroll_linked_student', { p_class_id: group.id, p_child_id: f.cal })
    eq(await status(), { status: 'active', dated_only: false })
  })
})
