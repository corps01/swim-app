// Synthetic checks for migration 66: one family's record, seen by one instructor. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual

/** Family A with siblings in two courses of one instructor, and one of them with a second instructor who bills in euros. */
export const familyWorld = async w => {
  const f = await family(w), second = await w.person('instructor', 'Second Coach'), stranger = await w.person('instructor', 'Unrelated')
  const reef = await w.course(f.teacher, { name: 'Reef', places: 2 }), kelp = await w.course(f.teacher, { name: 'Kelp', places: 2, timezone: 'America/Los_Angeles' })
  const away = await w.course(second, { name: 'Away', places: 2, currency: 'EUR' })
  const mon = await w.nextDate(1, 3), tue = await w.nextDate(2, 3), wed = await w.nextDate(3, 3)
  const enrolled = { ana: await w.enroll(reef.id, f.ana, { 1: '09:00' }), ben: await w.enroll(kelp.id, f.ben, { 2: '09:30' }), away: await w.enroll(away.id, f.ana, { 3: '10:00' }), cal: await w.enroll(reef.id, f.cal, { 1: '09:30' }) }
  await w.db.query("update child_instructor_relationships set created_at=now()-interval '30 days'")
  const stages = JSON.stringify([{ name: 'Whole', kind: 'percent', value: 100, dueRule: 'selected_session', daysBefore: 0 }])
  const plan = (user, id, date) => w.rpc(user, 'save_billing_plan', { eid: id, session_day: date, stages, expected_revision: 0 })
  const get = (user, name, extra = {}, parent = f.parent) => w.rpc(user, `get_family_${name}`, { p_parent_id: parent, ...extra })
  return { ...f, second, stranger, reef, kelp, away, mon, tue, wed, enrolled, plan, get }
}

if (process.argv[1]?.endsWith('families.mjs')) await Promise.all([
  suite('Family record', async w => {
    const f = await familyWorld(w), range = { p_from: [f.mon, f.tue, f.wed].sort()[0], p_to: [f.mon, f.tue, f.wed].sort()[2] }
    await w.check('siblings in separate courses share one record, in each course’s own time', async () => {
      const r = await f.get(f.teacher, 'record')
      eq(r.students.map(s => [s.first_name, s.courses.map(c => [c.name, c.timezone, c.weekly])]), [['Ana', [['Reef', 'America/New_York', [{ day: 1, start: '09:00' }]]]], ['Ben', [['Kelp', 'America/Los_Angeles', [{ day: 2, start: '09:30' }]]]]])
      eq([r.name, r.linked, r.contacts.length], ['Family A', true, 1])
      eq((await f.get(f.teacher, 'schedule', range)).map(s => [s.student, s.course, s.date, s.start, s.timezone]).sort(),
        [['Ana', 'Reef', f.mon, '09:00', 'America/New_York'], ['Ben', 'Kelp', f.tue, '09:30', 'America/Los_Angeles']])
    })
    await w.check('a second instructor sees only their own course, billing and Sessions', async () => {
      const r = await f.get(f.second, 'record')
      eq(r.students.map(s => [s.first_name, s.courses.map(c => c.name)]), [['Ana', ['Away']]])
      eq((await f.get(f.second, 'schedule', range)).map(s => [s.course, s.date]), [['Away', f.wed]])
      await f.plan(f.teacher, f.enrolled.ana, f.mon); await f.plan(f.second, f.enrolled.away, f.wed)
      const currencies = async who => (await f.get(who, 'billing')).plans.map(p => [p.courseName, p.plans.flatMap(x => x.obligations.map(o => [o.amount, o.currency]))])
      eq(await currencies(f.teacher), [['Reef', [[40, 'USD']]], ['Kelp', []]])
      eq(await currencies(f.second), [['Away', [[40, 'EUR']]]])
    })
    await w.check('unrelated instructors, parents and visitors are refused everywhere', async () => {
      for (const name of ['record', 'schedule', 'requests', 'billing', 'messages', 'preview']) {
        const extra = name === 'schedule' ? range : {}
        await assert.rejects(f.get(f.stranger, name, extra), /Family not found/)
        await assert.rejects(f.get(f.parent, name, extra), /Family not found/)
        await assert.rejects(f.get(null, name, extra), /permission denied/)
        await assert.rejects(f.get(f.second, name, extra, f.other), /Family not found/)
      }
      eq(await w.rpc(f.stranger, 'get_student_families', { p_child_ids: `{${f.ana}}` }), [])
      eq((await w.rpc(f.teacher, 'get_student_families')).map(x => x.name).sort(), ['Family A', 'Family A', 'Family B'])
    })
    await w.check('billing rows equal the billing workspace the billing screens read', async () => {
      const source = (await w.rpc(f.teacher, 'get_billing_workspace')).filter(r => [f.ana, f.ben].includes(r.childId)).map(r => ({ ...r, history: [] }))
      const byId = (a, b) => a.id.localeCompare(b.id)
      eq((await f.get(f.teacher, 'billing')).plans.sort(byId), source.sort(byId))
    })
    await w.check('what the family sees matches the family’s own screens, without the other instructor', async () => {
      const seen = await f.get(f.teacher, 'preview')
      const own = (await w.rpc(f.parent, 'get_family_sessions', { p_from: seen.sessions[0].date, p_to: seen.sessions.at(-1).date }))
      const key = s => `${s.child_id} ${s.starts_at}`
      eq(seen.sessions.map(key), own.filter(s => s.instructor_id === f.teacher && s.date <= seen.sessions.at(-1).date).map(key))
      eq([...new Set(seen.sessions.map(s => s.course))].sort(), ['Kelp', 'Reef'])
      eq(seen.plans.map(p => p.courseName).sort(), ['Kelp', 'Reef'])
      eq(JSON.stringify(seen).includes('gate_code'), false)
      eq(JSON.stringify(seen).includes('Away'), false)
      // The account is switched back: the same connection still answers as the instructor.
      await w.as(f.teacher, async q => {
        await q('begin'); await q('select get_family_preview($1)', [f.parent])
        eq((await q('select auth.uid() v'))[0].v, f.teacher); await q('commit')
      })
    })
    await w.check('requests, attendance and cancellations appear once', async () => {
      const day = await w.nextDate(4, 5)
      const r = await f.submit(f.parent, 'one_time', [{ child: f.ana, class: f.kelp.id, date: day, start: '10:00' }])
      eq((await f.get(f.teacher, 'requests')).changes.map(x => [x.id, x.status]), [[r.id, 'pending']])
      eq((await f.get(f.teacher, 'record')).pending, 1)
      eq((await f.get(f.second, 'requests')).changes, [])
      await w.rpc(f.parent, 'cancel_session_booking', { p_class_id: f.reef.id, p_child_id: f.ana, p_date: f.mon, p_start: '09:00', p_reason: 'Travel' })
      const rows = (await f.get(f.teacher, 'schedule', { p_from: f.mon, p_to: f.mon })).filter(s => s.student === 'Ana')
      eq(rows.map(s => [s.cancelled, s.outcome.kind, s.outcome.reason]), [[true, 'cancelled', 'Travel']])
      const past = (await w.one("select to_char(max(d),'YYYY-MM-DD') d from generate_series(current_date-10,current_date-2,interval '1 day') d where extract(isodow from d)=1")).d
      await w.db.query("insert into attendance_logs(class_id,child_id,session_date,mark,marked_by) values($1,$2,$3,'present',$4)", [f.reef.id, f.ana, past, f.teacher])
      eq((await f.get(f.teacher, 'schedule', { p_from: past, p_to: past })).filter(s => s.student === 'Ana').map(s => [s.course, s.start, s.attendance]), [['Reef', '09:00', 'present']])
      await assert.rejects(f.get(f.teacher, 'schedule', { p_from: '2026-01-01', p_to: '2026-12-01' }), /shorter/)
    })
    await w.check('messages are this instructor’s only, with their delivery state, in stable pages', async () => {
      await w.db.query('delete from notifications')
      const add = (course, at, meta = {}) => w.db.query("insert into notifications(user_id,role,type,title,body,metadata,created_at,dedupe) values($1,'parent','course_changed','Course updated','x',$2,$3,gen_random_uuid()::text) returning id", [f.parent, JSON.stringify({ class_id: course, ...meta }), at])
      for (let i = 0; i < 35; i++) await add(f.reef.id, '2026-12-01T10:00:00Z')
      await add(f.away.id, '2026-12-02T10:00:00Z')
      const { rows: [{ id }] } = await add(f.kelp.id, '2026-12-03T10:00:00Z')
      await w.db.query("insert into notification_deliveries(notification_id,channel,status) values($1,'email','failed') on conflict(notification_id,channel) do update set status='failed'", [id])
      const a = await f.get(f.teacher, 'messages'), last = a.rows.at(-1)
      const b = await f.get(f.teacher, 'messages', { p_before: last.created_at, p_before_id: last.id })
      eq([a.rows.length, a.more, b.rows.length, b.more, new Set([...a.rows, ...b.rows].map(x => x.id)).size], [30, true, 6, false, 36])
      eq(a.rows[0].deliveries.find(d => d.channel === 'email').status, 'failed')
      eq((await f.get(f.second, 'messages')).rows.length, 1)
    })
    await w.check('an ended enrollment keeps own history, without contact or personal details', async () => {
      await w.db.query("update child_instructor_relationships set status='inactive' where id=any($1)", [[f.enrolled.ana, f.enrolled.ben]])
      await w.db.query("update profiles set phone='555-0100' where id=$1", [f.parent])
      const r = await f.get(f.teacher, 'record')
      eq([r.linked, r.contacts, r.students.map(s => [s.linked, s.date_of_birth, s.avatar_path])], [false, [], [[false, null, null], [false, null, null]]])
      eq((await f.get(f.teacher, 'billing')).plans.filter(p => p.plans.length).map(p => p.courseName), ['Reef'])
      const past = (await w.one("select to_char(max(session_date),'YYYY-MM-DD') d from attendance_logs")).d
      eq((await f.get(f.teacher, 'schedule', { p_from: past, p_to: past })).map(s => s.attendance), ['present'])
      eq((await w.rpc(f.teacher, 'get_student_families')).map(x => x.name), ['Family B'])
      eq((await f.get(f.second, 'record')).contacts[0].phone, '555-0100')
    })
    await w.check('notes stay with their author and the migration replays', async () => {
      const note = "insert into instructor_student_notes(instructor_id,child_id,body) values($1,$2,'Private')"
      await w.as(f.second, q => q(note, [f.second, f.ana]))
      eq(await w.as(f.teacher, q => q('select * from instructor_student_notes')), [])
      eq(await w.as(f.parent, q => q('select * from instructor_student_notes')), [])
      eq(JSON.stringify(await f.get(f.second, 'preview')).includes('Private'), false)
      const sql = readFileSync('supabase/migrations/20261230000500_66_family_records.sql', 'utf8')
      await w.db.query(sql); await w.db.query(sql)
      eq((await f.get(f.second, 'record')).students.length, 1)
    })
  }),
])
