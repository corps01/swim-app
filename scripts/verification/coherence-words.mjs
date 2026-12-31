// The word a business chooses for students is used on every screen, on a disposable database.
// First reads the source for fixed student wording, then opens both roles' screens with the word "athlete", which also catches "a athlete".
// Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import ts from 'typescript'
import { appLab } from './app-lab.mjs'
import { demoWorld } from './demo-world.mjs'
const shots = process.env.SHOTS, latest = 'supabase/migrations/20261231000100_71_coherence.sql'
if (shots) mkdirSync(shots, { recursive: true })
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.message).split('\n').slice(0, 40).join('\n       ')}`) } }

// Fixed wording kept on purpose: no known business yet, the setting's own explanation, stored text, and health questions and PDFs that are part of signed records.
const kept = [/pages\/PublicInstructorPage/, /InstructorBrandingPage/, /pages\/Settings\.tsx/, /api\/branding\.ts/, /types\/branding\.ts/, /budsReportEntries/, /budsPdfService/, /sessionTerminology/, /appNavigation/, /lib\/billing\.ts/, /api\/forms\.ts/]
const files = folder => readdirSync(folder, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(`${folder}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${folder}/${e.name}`] : [])
await check('no screen has a fixed word for students', () => {
  const found = [], K = ts.SyntaxKind
  for (const file of files('src').filter(f => !kept.some(k => k.test(f)))) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const visit = node => {
      if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return
      const piece = [K.TemplateHead, K.TemplateMiddle, K.TemplateTail].includes(node.kind), text = ts.isJsxText(node) || ts.isStringLiteralLike(node) || piece ? node.text : ''
      // One lowercase word in quotes is a route, key or setting. A capital or a space means a person reads it.
      const read = ts.isJsxText(node) || /^(Student|Swimmer)s?$/.test(text) || /\s/.test(text)
      const choice = node.parent && ts.isConditionalExpression(node.parent) && node !== node.parent.condition && /^(student|swimmer)s$/.test(text) && file.endsWith('x') && !/RoleFlowLayout|App\.tsx|ProgressLogPage/.test(file)
      const wording = node.parent && ts.isJsxAttribute(node.parent) && /^(className|id)$/.test(node.parent.name.getText())
      if ((read || choice) && !wording && /(?<![-\w/#`])([Ss]tudent|[Ss]wimmer)s?(?![\w=]|-(?!specific))/.test(text)) found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${text.trim().slice(0, 80)}`)
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  // The tab lists hold a default that the shells and the course tab bar replace with the chosen word.
  const left = found.filter(f => !/(ParentShell|InstructorShell|courseDetail\/types)\.tsx?:\d+ Students$/.test(f))
  assert.deepEqual(left, [])
})

if (existsSync(latest)) process.env.EXTRA_SQL ??= latest
const app = await appLab(), w = app.world
const d = await demoWorld(w), s = d.starter.id
await w.db.query("update instructor_branding set student_term_singular='athlete',student_term_plural='athletes' where instructor_id=$1", [d.teacher])
const screens = {
  parent: [d.jordan, { today: '/', courses: '/courses', schedule: '/bookings/schedule', list: '/swimmers', new: '/swimmers/new', details: `/swimmers/${d.mia}`, edit: `/swimmers/${d.mia}/edit`, enroll: `/enroll?invite=${s.replaceAll('-', '').slice(0, 6).toUpperCase()}`, payments: '/payments' }],
  instructor: [d.teacher, { day: '/instructor', week: `/instructor?date=${d.today}&view=week`, list: '/instructor/swimmers', details: `/instructor/swimmers/${d.mia}/activity`, family: `/instructor/families/${d.jordan}`, course: `/instructor/courses/${s}`, 'course-schedule': `/instructor/courses/${s}?tab=schedule`, book: '/instructor/schedule/change?mode=book', roster: `/instructor/deck/${s}?session=${d.today}&start=19:00`, 'progress-log': `/instructor/progress/log?childId=${d.mia}&courseId=${s}`, payments: '/instructor/payments?view=studio', pricing: `/instructor/payments/enrollments/${d.enrollment}/pricing`, business: '/instructor/business', rules: `/instructor/courses/${d.refresher.id}/waitlist` }],
}
for (const [role, [user, paths]] of Object.entries(screens)) await check(`${role} screens use the chosen word, for reading and for screen readers`, async () => {
  const left = [], context = await app.context({ width: 390 }); let used = 0
  await app.signIn(context, user)
  for (const [name, path] of Object.entries(paths)) {
    const page = await app.open(user, path, { context }), layout = await app.layout(page)
    const words = await page.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('[aria-label],[placeholder],[title]')].flatMap(e => ['aria-label', 'placeholder', 'title'].map(a => e.getAttribute(a) ?? ''))].join('\n'))
    used += (words.match(/athletes?\b/gi) ?? []).length
    for (const line of words.split('\n')) if (/\b(students?|swimmers?)\b|\ba athletes?\b|undefined/i.test(line)) left.push(`${name}: ${line.trim().slice(0, 100)}`)
    if (layout.overflow > 0) left.push(`${name} is ${layout.overflow}px too wide`)
    if (shots) await page.screenshot({ path: `${shots}/words-${role}-${name}.png`, fullPage: true })
    await page.close()
  }
  await context.close()
  assert.deepEqual(left, []); assert.ok(used > 20, `only ${used} uses`)
})
await check('counts use one and many, and a new business keeps the usual word', async () => {
  let page = await app.open(d.teacher, '/instructor/swimmers', { width: 1280 })
  await page.getByText('3 athletes', { exact: true }).waitFor({ timeout: 8000 })
  await page.getByRole('searchbox').or(page.getByPlaceholder(/Search athletes/)).first().fill('Mia'); await page.getByText('1 of 3 athletes', { exact: true }).waitFor({ timeout: 8000 }); await page.context().close()
  page = await app.open(d.newTeacher, '/instructor/swimmers', { width: 1280 })
  await page.getByText('No students yet').waitFor({ timeout: 8000 }); await page.context().close()
})
await app.close()
if (failed) { console.log(`${failed} failed`); process.exitCode = 1 } else console.log('All wording checks passed')
