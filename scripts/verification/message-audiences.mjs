// Synthetic checks for migration 70: several courses, chosen families, the lists to choose from and channel setup.
// See pg-lab.mjs for setup. messages.mjs covers sending itself.
import assert from 'node:assert/strict'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual, key = () => crypto.randomUUID()

await suite('Announcement audiences', async w => {
  const f = await family(w), rival = await w.person('instructor', 'Rival'), third = await w.person('parent', 'Family C'), dee = await w.student(third, 'Dee')
  const a = await w.course(f.teacher, { name: 'A', places: 3 }), b = await w.course(f.teacher, { name: 'B', places: 3 }), r = await w.course(rival, { places: 3 })
  await w.enroll(a.id, f.ana, { 2: '09:00' }); await w.enroll(b.id, f.ben, { 4: '09:00' }); await w.enroll(b.id, f.cal, { 4: '09:00' }); await w.enroll(r.id, dee, { 2: '09:00' })
  const save = (id, audience, x = {}, user = f.teacher) => w.rpc(user, 'save_announcement', { p_id: id, p_title: 'News', p_body: 'Closed Friday', p_audience: audience, p_channels: ['push'], ...x })
  const who = async audience => { const id = key(); await save(id, audience); return (await w.rpc(f.teacher, 'preview_announcement', { p_id: id })).families.map(x => `${x.name}: ${x.students}`) }
  const send = async id => w.rpc(f.teacher, 'send_announcement', { p_id: id, p_key: key(), p_confirm: (await w.rpc(f.teacher, 'preview_announcement', { p_id: id })).confirm })

  await w.check('several courses reach each family once, and chosen families only themselves', async () => {
    eq(await who({ kind: 'courses', course_ids: [a.id, b.id, a.id] }), ['Family A: Ana,Ben', 'Family B: Cal'])
    eq(await who({ kind: 'courses', course_ids: [a.id] }), ['Family A: Ana'])
    eq(await who({ kind: 'selected', family_ids: [f.other] }), ['Family B: Cal'])
  })
  await w.check('another instructor’s courses and families are refused', async () => {
    await assert.rejects(who({ kind: 'courses', course_ids: [a.id, r.id] }), /your courses/)
    await assert.rejects(who({ kind: 'courses', course_ids: [] }), /your courses/)
    await assert.rejects(who({ kind: 'selected', family_ids: [f.parent, third] }), /your families/)
    await assert.rejects(who({ kind: 'selected' }), /your families/)
    await assert.rejects(save(key(), { kind: 'families' }, {}, f.parent), /instructor account/)
  })
  await w.check('a family that leaves is dropped, and the earlier preview no longer sends', async () => {
    const id = key(), leaving = (await w.one("select id from child_instructor_relationships where child_id=$1", [f.cal])).id
    await save(id, { kind: 'selected', family_ids: [f.parent, f.other] })
    const seen = await w.rpc(f.teacher, 'preview_announcement', { p_id: id })
    eq(seen.recipients, 2)
    await w.db.query("update child_instructor_relationships set status='inactive' where id=$1", [leaving])
    await assert.rejects(w.rpc(f.teacher, 'send_announcement', { p_id: id, p_key: key(), p_confirm: seen.confirm }), /families changed/)
    eq((await send(id)).recipients, 1)
    await w.db.query("update child_instructor_relationships set status='active' where id=$1", [leaving])
  })
  await w.check('the repeat check compares the chosen families', async () => {
    const again = key(), other = key()
    await save(again, { kind: 'selected', family_ids: [f.other, f.parent] })
    await assert.rejects(send(again), /already sent this message/)
    await save(other, { kind: 'selected', family_ids: [f.other] })
    eq((await send(other)).recipients, 1)
    eq((await w.rpc(f.teacher, 'get_announcements', { p_id: other }))[0].audience, { kind: 'selected', family_ids: [f.other] })
  })
  await w.check('the lists hold only this instructor’s courses, families and locations', async () => {
    const list = await w.rpc(f.teacher, 'get_announcement_audiences')
    eq([list.families.map(x => x.name), list.courses.map(x => x.name), list.locations], [['Family A', 'Family B'], ['A', 'B'], []])
    await assert.rejects(w.rpc(f.parent, 'get_announcement_audiences'), /instructor account/)
    await assert.rejects(w.rpc(null, 'get_announcement_audiences'), /permission denied/)
  })
  await w.check('a channel reads as not set up only from its latest result', async () => {
    const latest = (channel, status) => w.db.query(`update notification_deliveries set status=$2,updated_at=clock_timestamp() where id=(select id from notification_deliveries where channel=$1 limit 1)`, [channel, status])
    await w.db.query("delete from notification_deliveries where channel<>'push'")
    await latest('push', 'skipped_unconfigured')
    eq(await w.rpc(f.parent, 'get_channel_setup'), { push: false, email: null, sms: null })
    await latest('push', 'sent')
    eq((await w.rpc(f.parent, 'get_channel_setup')).push, true)
    await assert.rejects(w.rpc(null, 'get_channel_setup'), /permission denied/)
  })
})
