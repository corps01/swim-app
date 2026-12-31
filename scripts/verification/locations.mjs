// Synthetic checks for saved locations (migration 62): who sees which field, and when entry details open. See pg-lab.mjs for setup.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual

await Promise.all([
  suite('Locations', async w => {
    const f = await family(w), rival = await w.person('instructor', 'Rival')
    const add = (user, id, name, extra = {}) => w.as(user, q => q(`insert into instructor_locations(id,instructor_id,name,address,city,parking,directions,what_to_bring,map_url,booked_only,is_public,lat,lng)
      values($1,$2,$3,'1 Synthetic Way','Testville','Lot B','Blue door','Towel','https://maps.example.invalid/x',$4,$5,40.5,-73.5) returning id`, [id, extra.owner ?? user, name, extra.only ?? [], extra.shown ?? true]))
    const east = crypto.randomUUID(), west = crypto.randomUUID(), hidden = crypto.randomUUID()
    await add(f.teacher, east, 'East', { only: ['address', 'parking'] }); await add(f.teacher, west, 'West'); await add(f.teacher, hidden, 'Hidden', { shown: false })
    const access = (user, id, code, hours = 24) => w.rpc(user, 'save_location_access', { p_location_id: id, p_gate_code: code, p_entry_instructions: 'Side gate', p_release_hours: hours })
    const use = (user, course, id) => w.rpc(user, 'set_course_location', { p_course_id: course, p_location_id: id })
    // Built from the clock so the entry window can be checked now, in two time zones.
    const soon = async (zone, minutes) => w.one("select to_char(d,'YYYY-MM-DD') date,to_char(date_bin('30 minutes',d,timestamp '2000-01-01'),'HH24:MI') start,extract(isodow from d)::int dow from (select (now() at time zone $1)+make_interval(mins=>$2) d) x", [zone, minutes])
    const ny = await w.course(f.teacher, { name: 'East course', start: '00:00', end: '23:30', timezone: 'America/New_York', places: 2 })
    const la = await w.course(f.teacher, { name: 'West course', start: '00:00', end: '23:30', timezone: 'America/Los_Angeles', places: 2 })
    await use(f.teacher, ny.id, east); await use(f.teacher, la.id, west)
    await access(f.teacher, east, 'E-1111'); await access(f.teacher, west, 'W-2222', 1)
    const ask = (user, course, child, s) => w.rpc(user, 'get_session_access', { p_class_id: course, p_child_id: child, p_date: s.date, p_start: s.start })
    const slots = s => ({ [s.dow]: s.start })

    await w.check('only the owner edits a location or its entry details', async () => {
      await assert.rejects(add(rival, crypto.randomUUID(), 'Fake', { owner: f.teacher }), /row-level security/)
      await assert.rejects(access(rival, east, 'x'), /not found/)
      await assert.rejects(w.rpc(rival, 'get_location_access', { p_location_id: east }), /not found/)
      await assert.rejects(use(rival, ny.id, east), /not found/)
      await assert.rejects(use(f.teacher, ny.id, hidden), /listed publicly/)
      eq((await w.rpc(f.teacher, 'get_location_access', { p_location_id: hidden })).release_hours, 24)
      eq(await w.as(f.parent, q => q('select id from instructor_locations')), [])
      await assert.rejects(w.as(f.teacher, q => q('select * from private.location_access')), /permission denied/)
      await assert.rejects(access(f.teacher, east, 'x', 200), /release time/)
    })
    await w.check('public pages leave out booked-only fields and never carry entry details', async () => {
      const page = await w.rpc(null, 'get_public_instructor_offerings', { p_instructor_id: f.teacher })
      const card = page.facilities.find(x => x.id === east)
      eq(['address', 'lat', 'lng', 'map_url', 'parking'].filter(k => k in card), [])
      eq([card.directions, card.what_to_bring, card.city], ['Blue door', 'Towel', 'Testville'])
      eq(page.facilities.map(x => x.name), ['East', 'West'])
      const found = await w.rpc(f.other, 'discover_booking_courses')
      eq(/E-1111|W-2222|Side gate/.test(JSON.stringify([page, found])), false)
    })
    await w.check('a student in Los Angeles waits for the one-hour window; the same moment is open in New York', async () => {
      // Three hours ahead: inside the 24-hour window at East, outside the one-hour window at West.
      const e = await soon('America/New_York', 180), p = await soon('America/Los_Angeles', 180)
      await w.enroll(ny.id, f.ana, slots(e)); await w.enroll(la.id, f.ben, slots(p))
      const open = await ask(f.parent, ny.id, f.ana, e), locked = await ask(f.parent, la.id, f.ben, p)
      eq([open.status, open.gate_code, open.entry_instructions], ['open', 'E-1111', 'Side gate'])
      eq([locked.status, 'gate_code' in locked], ['locked', false])
      await access(f.teacher, west, 'W-2222', 4)
      eq((await ask(f.parent, la.id, f.ben, p)).gate_code, 'W-2222')
      for (const user of [f.other, rival]) await assert.rejects(ask(user, ny.id, f.ana, e).then(r => { if (r.status !== 'open') throw Error('refused') }), /refused|not/i)
      const own = (await w.rpc(f.parent, 'get_family_sessions', { p_from: e.date, p_to: e.date })).find(s => s.child_id === f.ana)
      eq([own.location.address, own.location.parking, JSON.stringify(own).includes('E-1111')], ['1 Synthetic Way, Testville', 'Lot B', false])
    })
    await w.check('after the Session the details close, and a cancelled Session never opens them', async () => {
      const old = await soon('America/New_York', -120)
      await w.enroll(ny.id, f.cal, slots(old))
      // Booked after it started, the Session stays out of the past. Forget that, as if they had booked in time.
      eq((await ask(f.other, ny.id, f.cal, old)).status, 'unavailable')
      await w.db.query('delete from private.kept_courses where class_id=$1', [ny.id])
      const ended = await ask(f.other, ny.id, f.cal, old)
      eq([ended.status, 'gate_code' in ended], ['ended', false])
      const e = await soon('America/New_York', 180)
      await w.rpc(f.parent, 'cancel_session_booking', { p_class_id: ny.id, p_child_id: f.ana, p_date: e.date, p_start: e.start })
      const gone = await ask(f.parent, ny.id, f.ana, e)
      eq([gone.status === 'open', 'gate_code' in gone], [false, false])
    })
    await w.check('renaming follows the courses, and removing a location removes its code', async () => {
      await w.as(f.teacher, q => q("update instructor_locations set name='East wing' where id=$1", [east]))
      eq((await w.one('select location from classes where id=$1', [ny.id])).location, 'East wing')
      await w.as(f.teacher, q => q('delete from instructor_locations where id=$1', [east]))
      eq((await w.one('select location,facility_id from classes where id=$1', [ny.id])), { location: 'East wing', facility_id: null })
      eq((await w.one('select count(*)::int n from private.location_access where location_id=$1', [east])).n, 0)
    })
  }),
])
