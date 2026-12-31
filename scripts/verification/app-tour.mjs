// Opens every screen for both roles, new accounts and visitors, at phone and desktop width, on the made-up business in demo-world.mjs.
// Reports page errors, failed requests, sideways scrolling, small touch targets and text such as "undefined".
// SHOTS=<folder> saves a picture and the visible text of each screen. FONTS=1 loads the public web fonts. ONLY=<text> limits the routes. WIDTH=390 or 1280 runs one size, so both can run at once.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { demoWorld, plus } from './demo-world.mjs'
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const latest = 'supabase/migrations/20261231000100_71_coherence.sql'
if (existsSync(latest)) process.env.EXTRA_SQL ??= latest // Before appLab, which lists the database functions once.
const app = await appLab({ build: true })
const d = await demoWorld(app.world), s = d.starter.id, t = d.today
const link = `courseId=${s}&session=${t}&start=19:00`
const parent = {
  today: '/', courses: '/courses', bookings: '/bookings', session: `/bookings/session?${link}&childId=${d.mia}`, schedule: '/bookings/schedule', 'schedule-weekly': `/bookings/schedule?courseId=${s}&childId=${d.theo}&kind=weekly`,
  waitlists: '/waitlists', 'waitlist-instructor': `/waitlists?instructor=${d.teacher}`, students: '/swimmers', 'student-new': '/swimmers/new', student: `/swimmers/${d.mia}`, 'student-courses': `/swimmers/${d.mia}?tab=courses`, 'student-forms': `/swimmers/${d.mia}?tab=waivers`,
  'student-edit': `/swimmers/${d.mia}/edit`, documents: `/swimmers/${d.mia}/documents`, 'student-course': `/swimmers/${d.mia}/courses/${s}`, waiver: `/swimmers/${d.mia}/waiver/${d.waiver}?courseId=${s}`,
  enroll: '/enroll', 'enroll-code': `/enroll?invite=${s.replaceAll('-', '').slice(0, 6).toUpperCase()}`, payments: '/payments', 'payment-documents': `/payments/enrollments/${d.enrollment}/documents`, 'payment-plan': `/payments/enrollments/${d.enrollment}/pricing`, account: '/account', 'account-phone': '/account?edit=phone', password: '/account/password', settings: '/settings', notifications: '/settings?tab=notifications', inbox: '/notifications',
}
const teach = {
  day: '/instructor', week: `/instructor?date=${t}&view=week`, month: `/instructor?date=${t}&view=month`, requests: '/instructor/requests', 'requests-history': '/instructor/requests?view=history', openings: '/instructor/waitlist',
  roster: `/instructor/deck/${s}?session=${t}&start=19:00`, 'roster-past': `/instructor/deck/${s}?session=${plus(t, -7)}&start=19:00`, 'change-book': '/instructor/schedule/change?mode=book', 'change-session': `/instructor/schedule/change?mode=session&${link}`,
  courses: '/instructor/courses', 'course-new': '/instructor/courses/new', 'course-students': `/instructor/courses/${s}`, 'course-schedule': `/instructor/courses/${s}?tab=schedule`, 'course-forms': `/instructor/courses/${s}?tab=forms`, 'course-share': `/instructor/courses/${s}?tab=share`,
  'course-edit': `/instructor/courses/${s}/edit`, 'course-edit-schedule': `/instructor/courses/${s}/edit?tab=schedule`, 'course-edit-enrollment': `/instructor/courses/${s}/edit?tab=enrollment`, 'course-edit-payment': `/instructor/courses/${s}/edit?tab=payment`, 'course-policy': `/instructor/courses/${s}/policy`, 'course-waitlist': `/instructor/courses/${d.refresher.id}/waitlist`,
  students: '/instructor/swimmers', student: `/instructor/swimmers/${d.mia}/activity`, family: `/instructor/families/${d.jordan}`, 'family-sessions': `/instructor/families/${d.jordan}/sessions`, 'family-billing': `/instructor/families/${d.jordan}/billing`, 'family-messages': `/instructor/families/${d.jordan}/messages`, 'family-preview': `/instructor/families/${d.jordan}/preview`,
  'form-new': '/instructor/forms/new', 'form-edit': `/instructor/forms/${d.waiver}/edit`, progress: `/instructor/progress/log?childId=${d.mia}&courseId=${s}`, queue: '/instructor/progress/queue', messages: '/instructor/messages', 'messages-new': '/instructor/messages/new', 'messages-templates': '/instructor/messages/templates', 'messages-reminders': '/instructor/messages/reminders',
  payments: '/instructor/payments', 'payments-studio': '/instructor/payments?view=studio', reports: '/instructor/payments/reports', reviews: '/instructor/payments/reviews', 'payment-settings': '/instructor/payments/settings', providers: '/instructor/payments/providers', 'document-settings': '/instructor/payments/documents/settings', 'student-plan': `/instructor/payments/enrollments/${d.enrollment}/plan`, 'student-documents': `/instructor/payments/enrollments/${d.enrollment}/documents`, 'student-billing': `/instructor/payments/enrollments/${d.enrollment}/pricing`, business: '/instructor/business',
  account: '/instructor/account', settings: '/settings', notifications: '/settings?tab=notifications', branding: '/instructor/account/branding', 'public-page': '/instructor/account/public-page', locations: '/instructor/account/locations', 'location-edit': `/instructor/account/locations?edit=${d.pool}`, 'course-types': '/instructor/account/course-types', inbox: '/notifications',
}
const pick = (all, ...names) => Object.fromEntries(names.map(n => [n, all[n]]))
const tour = [['parent', d.jordan, parent], ['instructor', d.teacher, teach],
  ['new-parent', d.fresh, pick(parent, 'today', 'courses', 'bookings', 'students', 'payments', 'waitlists', 'inbox', 'schedule')],
  ['new-instructor', d.newTeacher, pick(teach, 'day', 'week', 'courses', 'course-new', 'students', 'payments', 'reports', 'business', 'messages', 'messages-new', 'locations', 'public-page', 'requests', 'openings', 'inbox')],
  ['visitor', null, { login: '/', register: '/?auth=sign-up', 'public-page': `/learn/${d.teacher}`, 'public-session': `/sessions/${s}/${t}/1900`, recover: '/recover-password' }]]
let problems = 0
const hosts = ['127.0.0.1', 'localhost', ...process.env.FONTS ? ['fonts.googleapis.com', 'fonts.gstatic.com'] : []]
const jobs = [], contexts = {}
for (const width of (process.env.WIDTH ?? '1280,390').split(',').map(Number)) for (const [who, user, routes] of tour) {
  const context = contexts[who + width] = await app.context({ width, height: width < 700 ? 844 : 900 })
  await context.route(url => !hosts.includes(url.hostname) && !/^(data|blob):/.test(url.protocol), r => r.abort())
  if (user) await app.signIn(context, user)
  for (const [name, path] of Object.entries(routes)) if (!process.env.ONLY || `${who}-${name}`.includes(process.env.ONLY)) jobs.push({ who, user, name, path, width, context })
}
// Several tabs at once. Screens only read here, so they do not affect each other.
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = jobs.shift());) {
    const { who, user, name, path, width, context } = job, label = `${who}-${name}-${width}`, page = await app.open(user, path, { context })
    await page.evaluate(() => document.fonts.ready)
    const layout = await app.layout(page), text = await page.evaluate(() => document.body.innerText), at = page.url().replace(app.url, ''), found = []
    if (layout.overflow > 0) found.push(`${layout.overflow}px too wide`)
    const small = layout.small.filter(x => !/ 1px$/.test(x)) // Hidden file inputs behind a full-size button.
    if (width === 390 && small.length) found.push('small targets: ' + small.slice(0, 4).join(' | '))
    if (/\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b/.test(text)) found.push('broken text')
    if (at.split('?')[0] !== path.split('?')[0]) found.push(`sent to ${at}`)
    if (text.trim().length < 40) found.push('nearly empty')
    if (found.length) { problems += found.length; console.log(`${label} (${path})\n   ${found.join('\n   ')}`) }
    if (shots) { await page.screenshot({ path: `${shots}/${label}.png`, fullPage: true }); writeFileSync(`${shots}/${label}.txt`, `${path}\n-> ${at}\n\n${text}\n`) }
    await page.close()
  }
}))
const errors = [...new Set(app.errors)]
console.log(errors.length ? 'Errors:\n   ' + errors.join('\n   ').slice(0, 6000) : 'No page or request errors')
if (app.slow.length) console.log('Slow queries: ' + [...new Set(app.slow)].join(', '))
console.log(`${problems} screen problems`)
if (errors.length || problems) process.exitCode = 1
await app.close()
