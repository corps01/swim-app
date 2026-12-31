// Drives the roster, week list and business figures over the disposable database. See app-lab.mjs for setup.
// Screenshots go to SHOTS when it is set.
import assert from 'node:assert/strict'
import { appLab } from './app-lab.mjs'
import { business } from './metrics.mjs'
const eq = assert.deepEqual, plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)
const app = await appLab({ dev: true }), w = app.world, only = process.env.ONLY
let failed = 0
const step = async (name, work) => {
  if (only && !name.includes(only)) return
  try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.message).split('\n').slice(0, 12).join('\n       ')}`) }
}
const shot = (page, name) => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null
const layout = async page => { const l = await app.layout(page); eq(l.overflow, 0); return l.small }
try {
  const b = await business(w), day = plus(b.today, -1), dow = new Date(day + 'T12:00Z').getUTCDay() || 7
  await w.db.query("update profiles set phone='+1 555 010 0199' where id=$1", [b.parent])
  await w.db.query("update children set notes='Wears ear plugs.' where id=$1", [b.ana])
  // Yesterday: Ana weekly, Ben once, Cal once. A daily check-in is required.
  const c = await w.course(b.teacher, { name: 'Evening group', places: 4, facility: b.north })
  await w.enroll(c.id, b.ana, { [dow]: '09:00' })
  for (const child of [b.ben, b.cal]) {
    await w.db.query("insert into child_instructor_relationships(class_id,child_id,instructor_id,status,dated_only) values($1,$2,$3,'active',true)", [c.id, child, b.teacher])
    await w.db.query("insert into session_places(class_id,child_id,base_date,base_start,kind,actor_id) values($1,$2,$3,'09:00','added',$4)", [c.id, child, day, b.teacher])
  }
  await w.enroll(b.solo.id, b.ana, { [b.dow]: '12:00' }).catch(() => {})
  const form = crypto.randomUUID(), question = (await w.one("select id from question_bank where category='isr_buds' limit 1")).id
  await w.db.query('insert into form_templates(id,instructor_id,title) values($1,$2,$3)', [form, b.teacher, 'Daily check-in'])
  await w.db.query('insert into form_template_questions(template_id,question_id) values($1,$2)', [form, question])
  await w.db.query('insert into class_forms(class_id,template_id,is_mandatory_for_enrollment) values($1,$2,false)', [c.id, form])
  await w.rpc(b.teacher, 'set_course_policy', { p_class_id: c.id, p_cutoff_hours: 24, p_on_time: 'none', p_on_time_amount: null, p_late: 'none', p_late_amount: null, p_no_show: 'fee', p_no_show_amount: 25 })
  await w.db.query('alter table child_instructor_relationships disable trigger pin_policy'); await w.db.query('alter table session_places disable trigger pin_policy')
  await w.db.query('update child_instructor_relationships set policy_id=private.current_policy(class_id) where class_id=$1', [c.id]); await w.db.query('update session_places set policy_id=private.current_policy(class_id) where class_id=$1', [c.id])
  await w.db.query('alter table child_instructor_relationships enable trigger pin_policy'); await w.db.query('alter table session_places enable trigger pin_policy')
  const deck = `/instructor/deck/${c.id}?session=${day}&start=09:00`, card = (page, name) => page.locator('li').filter({ has: page.getByRole('article', { name: new RegExp('^' + name) }) })

  await step('roster: exact students, attendance saved, failed and retried', async () => {
    const page = await app.open(b.teacher, deck)
    eq(await page.getByRole('article').evaluateAll(list => list.map(x => x.getAttribute('aria-label').split(',')[0]).sort()), ['Ana Fixture', 'Ben Fixture', 'Cal Fixture'])
    eq(await page.getByText('One-time Session', { exact: true }).count(), 2)
    const small = await layout(page); if (small.length) console.log('       small:', small)
    await shot(page, 'roster-390')
    app.fail = ({ path, method }) => path.endsWith('/attendance_logs') && method === 'POST' ? 503 : null
    await card(page, 'Ana').getByRole('button', { name: 'Present' }).click()
    await card(page, 'Ana').getByRole('alert').waitFor()
    app.fail = null
    await shot(page, 'roster-failed-390')
    await card(page, 'Ana').getByRole('button', { name: 'Mark present again' }).click()
    await page.getByText('Attendance saved.').waitFor()
    eq((await w.rows('select child_id,mark from attendance_logs')).map(r => [r.child_id === b.ana, r.mark]), [[true, 'present']])
    await page.context().close()
  })
  await step('no-show: consequence first, one fee, present asks for a correction', async () => {
    const page = await app.open(b.teacher, deck), cal = card(page, 'Cal')
    await cal.getByRole('button', { name: 'Mark Cal as a no-show' }).click()
    await cal.getByText('adds a $25.00 fee', { exact: false }).waitFor()
    await shot(page, 'noshow-confirm-390')
    await cal.getByRole('button', { name: 'Mark no-show', exact: true }).dblclick()
    await cal.getByText('$25.00 fee added to the balance').waitFor()
    eq((await w.one('select count(*)::int n from session_outcomes')).n, 1)
    await cal.getByRole('button', { name: 'Present', exact: true }).click()
    await cal.getByLabel('What was wrong').fill('Arrived late')
    await shot(page, 'noshow-correct-390')
    await cal.getByRole('button', { name: 'Correct no-show', exact: true }).click()
    await cal.getByText('No-show corrected: Arrived late').waitFor()
    eq((await w.one('select mark from attendance_logs where child_id=$1', [b.cal])).mark, 'present')
    await page.context().close()
  })
  await step('complete: failure, one tap by keyboard, undo with a reason', async () => {
    const page = await app.open(b.teacher, deck), done = page.getByRole('button', { name: 'Mark Session complete' })
    app.fail = ({ path }) => path.endsWith('/set_session_complete') ? 'drop' : null
    await done.click(); await page.getByText('Not saved.', { exact: false }).waitFor()
    app.fail = null
    await page.getByRole('button', { name: 'Try again' }).focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Undo complete' }).waitFor()
    await app.settle(page); await shot(page, 'complete-390')
    eq((await w.one('select count(*)::int n from session_completions')).n, 1)
    await page.getByRole('button', { name: 'Undo complete' }).click(); await page.getByLabel('Reason (optional)').fill('Wrong Session')
    await page.getByRole('button', { name: 'Mark not complete' }).click()
    await page.getByText(': Wrong Session', { exact: false }).waitFor()
    await page.getByRole('button', { name: 'Mark Session complete' }).click(); await page.getByRole('button', { name: 'Undo complete' }).waitFor()
    await page.context().close()
  })
  await step('roster: a moved Session opens from its old link, filters stay in the address', async () => {
    const to = plus(b.first, 1)
    await w.rpc(b.teacher, 'move_session', { p_class_id: b.group.id, p_date: b.first, p_start: '09:00', p_new_date: to, p_new_start: '15:00', p_location_id: b.south, p_preview: false })
    for (const query of [`date=${b.first}&slot=0900`, `date=${to}&slot=1500`, `session=${b.first}&start=09:00`]) {
      const page = await app.open(b.teacher, `/instructor/deck/${b.group.id}?${query}`)
      await page.getByText('3:00 PM – 3:30 PM', { exact: false }).first().waitFor(); eq(await page.getByRole('article').count(), 2); eq(await page.getByText('South', { exact: false }).count(), 1)
      eq(await page.getByRole('button', { name: /complete|no-show/i }).count(), 0)
      if (query.startsWith('session')) {
        await page.getByRole('button', { name: /^Cleared/ }).click(); await page.getByText('No students match this filter').waitFor()
        eq(new URL(page.url()).searchParams.get('show'), 'cleared'); await shot(page, 'roster-moved-390')
      }
      await page.context().close()
    }
    const wide = await app.open(b.teacher, deck, { width: 1280, height: 900 }); await layout(wide); await shot(wide, 'roster-1280'); await wide.context().close()
  })
  await step('figures: overview, records, filters, errors', async () => {
    await b.booking(b.group, b.ana, b.parent, 100, 'paid'); await b.booking(b.group, b.ben, b.parent, 100, 'partly'); await b.booking(b.solo, b.cal, b.other, 60, 'pending')
    const range = `from=${plus(b.today, -5)}&through=${plus(b.today, 6)}`
    const page = await app.open(b.teacher, `/instructor/business?${range}`)
    await page.getByText('$170.00').waitFor()
    const small = await layout(page); if (small.length) console.log('       small:', small)
    await shot(page, 'business-390')
    await page.getByRole('button', { name: 'Confirmed revenue: View payments' }).click(); await page.getByText('$100.00 collected, $30.00 refunded').waitFor()
    await app.settle(page); await layout(page); await shot(page, 'business-revenue-390')
    await page.getByRole('button', { name: 'Filters' }).click(); await shot(page, 'business-filters-390')
    await page.getByLabel('Location').selectOption({ label: 'South' }); await page.getByRole('button', { name: 'Done' }).click()
    await app.settle(page); eq(await page.getByText('$100.00 collected, $30.00 refunded').count(), 0); eq(new URL(page.url()).searchParams.get('location'), b.south)
    for (const show of ['workload', 'outstanding', 'enrollment']) { const p = await app.open(b.teacher, `/instructor/business?${range}&show=${show}`); await layout(p); await shot(p, `business-${show}-390`); await p.context().close() }
    app.fail = ({ path }) => path.endsWith('/get_owner_metrics') ? 500 : null
    const bad = await app.open(b.teacher, '/instructor/business'); await bad.getByRole('button', { name: 'Try again' }).waitFor(); app.fail = null
    await bad.getByRole('button', { name: 'Try again' }).click(); await bad.getByText('Active enrollment').waitFor(); await bad.context().close()
    const empty = await app.open(b.rival, '/instructor/business'); await empty.getByText('Nothing due.').waitFor(); await shot(empty, 'business-empty-390'); await empty.context().close()
    const wide = await app.open(b.teacher, `/instructor/business?${range}`, { width: 1280, height: 900 }); await layout(wide); await shot(wide, 'business-1280'); await wide.context().close()
    await page.context().close()
  })
  await step('week list: exact roster links, and a guest progress log', async () => {
    const page = await app.open(b.teacher, `/instructor?date=${day}&view=week`)
    const link = page.locator(`a[href*="/instructor/deck/${c.id}?"][href*="session=${day}"]`); await link.waitFor()
    eq((await layout(page)).filter(x => x.startsWith('A ')), []); await shot(page, 'week-390')
    await link.click(); await page.getByRole('article', { name: /^Ben/ }).waitFor()
    await card(page, 'Ben').getByRole('button', { name: /Log progress/ }).click(); await page.getByRole('textbox').first().waitFor(); await app.settle(page)
    assert.match(await page.locator('main').innerText(), /Ben Fixture/); assert.match(page.url(), new RegExp(b.ben)); eq(await page.getByRole('alert').count(), 0)
    await shot(page, 'guest-progress-390')
    await page.getByRole('textbox').first().fill('Floated unaided.'); await page.getByRole('button', { name: /Post update/ }).click()
    for (let i = 0; i < 40 && !(await w.one("select count(*)::int n from progress_logs where child_id=$1", [b.ben])).n; i++) await page.waitForTimeout(200)
    eq((await w.one("select count(*)::int n from progress_logs where child_id=$1", [b.ben])).n, 1); await page.context().close()
    const next = await app.open(b.teacher, `/instructor?date=${b.first}&view=week`), moved = next.locator(`a[href*="/instructor/deck/${b.group.id}?"][href*="session=${b.first}"]`)
    if (plus(b.first, 1) <= plus(b.first, 7 - (new Date(b.first + 'T12:00Z').getUTCDay() || 7))) { await moved.waitFor(); assert.match(await moved.innerText(), /3:00 PM[\s\S]*Moved[\s\S]*South/) } else console.log('       moved Session falls in the following week, link not checked')
    await next.context().close()
  })
  await step('glance: figures and links', async () => {
    // Served in place of the business page, because the component has no screen of its own.
    const page = await app.open(b.teacher, '/instructor')
    await page.context().route('**/pages/instructor/InstructorMetricsPage.tsx*', route => route.fulfill({ contentType: 'text/javascript', body: "export { BusinessGlance as default } from '/src/components/instructor/BusinessGlance.tsx'" }))
    await page.goto(`${app.url}/instructor/business`); await page.getByText('Active enrollment').waitFor(); await app.settle(page)
    eq((await app.layout(page)).overflow, 0); await shot(page, 'glance-390')
    await page.getByRole('button', { name: /Outstanding/ }).click(); eq(new URL(page.url()).searchParams.get('show'), 'outstanding')
    await page.context().close()
  })
  const unexpected = app.errors.filter(e => !/Injected/.test(e))
  if (unexpected.length) console.log('errors:', [...new Set(unexpected)].join('\n'))
} finally { await app.close() }
console.log(failed ? `${failed} failed` : 'Instructor phone checks passed')
if (failed) process.exitCode = 1
