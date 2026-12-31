import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const require = createRequire(import.meta.url), { PGlite } = require('@electric-sql/pglite')
// The component and the renderer must share one React.
const shared = Object.fromEntries(['react','react/jsx-runtime'].map(name => [name, pathToFileURL(require.resolve(name)).href]))
const bundle = await build({
  configFile:false, logLevel:'error',
  plugins:[{ name:'entry', resolveId: id => id.endsWith('virtual:season') ? 'virtual:season' : null, load: id => id === 'virtual:season'
    ? `export { SeasonSummary } from '${process.cwd()}/src/components/enrollment/EnrollmentSeasonPreview.tsx'; export { BrandingContext } from '${process.cwd()}/src/contexts/BrandingContext.ts'` : null }],
  define:{'process.env.NODE_ENV':'"production"'},
  build:{write:false,lib:{entry:'virtual:season',formats:['es'],fileName:'fixture'},rollupOptions:{external:Object.keys(shared),output:{paths:shared}}},
})
const source = [bundle].flat()[0].output.find(item => item.type === 'chunk' && item.isEntry).code
const {SeasonSummary, BrandingContext} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
const render = (season, assigned=true) => renderToStaticMarkup(createElement(BrandingContext.Provider,{value:{branding:{studentTermSingular:'student',studentTermPlural:'students'}}},createElement(SeasonSummary,{season,assigned})))
const db = new PGlite()
const course = crypto.randomUUID()
const rule = crypto.randomUUID()
try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql as $$select '${crypto.randomUUID()}'::uuid$$;
    create table classes(id uuid,timezone text,slot_interval_minutes integer);
    create table class_schedule_rules(id uuid,class_id uuid,day_of_week smallint,start_time time,end_time time,effective_from date,effective_until date);
    create table class_schedule_exceptions(class_id uuid,exception_date date,is_cancelled boolean,override_start_time time);
    insert into classes values('${course}','America/New_York',10);
    insert into class_schedule_rules select case when i=1 then '${rule}'::uuid else gen_random_uuid() end,
      '${course}',i,'09:00','10:00','2099-03-02','2099-04-12' from generate_series(1,4) i;
    create function public.get_class_by_code(text) returns json language sql as $$
      select json_build_object('id','${course}') where $1='ABC123' $$;
    create function public.discover_booking_courses() returns setof jsonb language sql as $$
      select '{"id":"${course}","slots":[{"id":"${rule}","start":"09:10:00"}]}'::jsonb $$;
  `)
  const migration = readFileSync('supabase/migrations/20261217220000_55_enrollment_season_preview.sql','utf8')
  await db.exec(migration)
  await db.exec(migration)
  const preview = async (args="'ABC123',null,'09:10',array[1,2,3,4]") =>
    (await db.query(`select public.enrollment_season_preview('${course}',${args}) as result`)).rows[0].result
  await db.exec('set role anon')
  await assert.rejects(preview(),/permission denied/)
  await db.exec('set role authenticated')
  assert.equal(await preview("'wrong',null,null,null"),null)
  assert.equal(await preview("null,gen_random_uuid(),'09:10',null"),null)
  assert.equal((await preview()).sessions.length,24)
  assert.equal((await preview("'ABC123',null,'09:10',array[1,3]")).sessions.length,12)
  assert.equal((await preview(`null,'${rule}','09:10',null`)).sessions.length,6)
  await db.exec(`reset role; insert into class_schedule_exceptions values
    ('${course}','2099-03-02',true,null), ('${course}','2099-03-03',false,'10:30')`)
  const changed = await preview()
  const html = render(changed)
  assert.match(html,/23 sessions this season/)
  assert.match(html,/1 cancelled date/)
  // The dates open in a popup, so their content is checked in the data below.
  assert.match(html,/View all dates and times/)
  assert.ok(!changed.sessions.some(item => item.date==='2099-03-02'))
  assert.match(render(await preview("'ABC123',null,null,null"),false),/23 course days/)
  assert.equal(changed.cancelled,1)
  assert.equal(changed.sessions.length,23)
  assert.deepEqual(changed.sessions[0],{date:'2099-03-03',start:'10:40',changed:true,upcoming:true})
  await db.exec("update class_schedule_rules set effective_until='2099-03-04'")
  assert.equal((await preview()).sessions.length,2)
  await db.exec('update class_schedule_rules set effective_until=null')
  assert.equal((await preview()).until,null)
  assert.match(render(await preview()),/ongoing/)
  assert.doesNotMatch(render(await preview()),/0 sessions/)
  await db.exec("update class_schedule_rules set effective_from='2020-02-24', effective_until='2020-03-01'")
  assert.match(render(await preview()),/0 remaining/)
  assert.equal((await preview()).sessions.length,4)
  console.log('Season preview verified for code and public bookings, access, full weekdays, cancellations, shifts and partial or ongoing seasons.')
} finally { await db.close() }
