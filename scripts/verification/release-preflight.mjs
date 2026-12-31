// Writes docs/sql/release-62-71-preflight.sql: a read-only query that compares a hosted project with what 62 to 71 expect.
// Needs a pg-lab server holding migrations through 61 without 54, started with DEEPGOAL_LAB_SKIP='_(54|6[2-9]|7[01])_'.
//   node scripts/verification/release-preflight.mjs           write the file
//   import { preflight } from './release-preflight.mjs'       the SQL text for release-rehearsal.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { lab } from './pg-lab.mjs'
export const releaseFiles = readdirSync('supabase/migrations').sort().filter(f => /_(6[2-9]|7[01])_/.test(f)).map(f => `supabase/migrations/${f}`)
export const preflight = 'docs/sql/release-62-71-preflight.sql'
const text = releaseFiles.map(f => readFileSync(f, 'utf8')).join('\n')

if (process.argv[1]?.endsWith('release-preflight.mjs')) {
  const w = await lab()
  const functions = await w.rows(`select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' name,n.nspname||'.'||p.proname short,
    md5(p.prosrc) body,pg_get_function_result(p.oid) result from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','private','course_guard') and not exists(select from pg_depend d where d.objid=p.oid and d.deptype='e') order by 1`)
  // Patched functions must match exactly. Replaced ones must only return the same type.
  const patched = new Set([...text.matchAll(/patch_function\('([\w.]+)\(/g)].map(m => m[1]))
  const replaced = new Set([...text.matchAll(/create or replace function ([\w.]+)\(/gi)].map(m => m[1]))
  const first = name => Math.min(...['patch_function(\'' + name + '(', 'function ' + name + '('].map(s => { const i = text.toLowerCase().indexOf(s.toLowerCase()); return i < 0 ? Infinity : i }))
  const expected = functions.filter(f => patched.has(f.short) || replaced.has(f.short)).map(f =>
    // A function that these files fully replace before patching it does not depend on its old body.
    [f.name, patched.has(f.short) && text.slice(first(f.short)).startsWith('patch_function') ? f.body : null, f.result])
  const columns = await w.rows(`select n.nspname||'.'||c.relname t,string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attname) c
    from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('public','private') and c.relkind='r' and a.attnum>0 and not a.attisdropped group by 1 order by 1`)
  await w.close()
  writeFileSync(preflight, `-- Read-only. Run on the hosted project before migrations 62 to 71. It changes nothing.
-- Every row marked STOP must be understood before going on. CHECK rows are facts to read. No rows marked STOP means ready.
-- Written by scripts/verification/release-preflight.mjs. Do not edit by hand.
with wanted_functions(name,body,result) as (select v->>0,v->>1,v->>2 from jsonb_array_elements($json$${JSON.stringify(expected)}$json$::jsonb) v),
live_functions as (select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' name,md5(p.prosrc) body,
  md5(replace(p.prosrc,chr(13),'')) unix_body,pg_get_function_result(p.oid) result from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','private','course_guard')),
wanted_columns(t,c) as (select v->>0,col from jsonb_array_elements($json$${JSON.stringify(columns.map(r => [r.t, r.c]))}$json$::jsonb) v,unnest(string_to_array(regexp_replace(v->>1,',(?=\\d+\\))','~','g'),',')) col),
live_columns as (select n.nspname||'.'||c.relname t,replace(a.attname||':'||format_type(a.atttypid,a.atttypmod),',','~') c
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('public','private') and a.attnum>0 and not a.attisdropped)
select * from (
  select 'STOP' result,'function' item,w.name||case when l.name is null then ' is missing'
    when l.result<>w.result then ' returns '||l.result||', expected '||w.result
    when l.unix_body=w.body then ' has Windows line endings, run its own migration again' else ' has a different body' end detail
    from wanted_functions w left join live_functions l using(name)
    where l.name is null or l.result<>w.result or (w.body is not null and l.body<>w.body)
  union all select 'STOP','column',w.t||'.'||replace(w.c,'~',',')||' is missing or has another type' from wanted_columns w left join live_columns l using(t,c) where l.t is null
  union all select 'STOP','already applied',t||' exists, so part of 62 to 71 has run' from unnest(array['private.location_access','public.session_moves','public.course_policies','public.session_completions','public.announcements']) t where to_regclass(t) is not null
  union all select 'STOP','pg_cron','The extension is not installed' where not exists(select from pg_extension where extname='pg_cron')
  union all select 'CHECK','clock','Database time '||now()
  union all select 'CHECK','size',(select count(*) from public.classes)||' courses, '||(select count(*) from public.child_instructor_relationships where status='active')||' active enrollments, '||(select count(*) from public.booking_requests)||' bookings, '||(select count(*) from public.payments)||' payments'
  union all select 'CHECK','other instructor''s location',count(*)||' courses lose that link in 62' from public.classes c join public.instructor_locations l on l.id=c.facility_id where l.instructor_id<>c.instructor_id having count(*)>0
  union all select 'CHECK','public location notes',count(*)||' locations have notes that 62 makes private. Ask those instructors to review them' from public.instructor_locations where btrim(coalesce(access_notes,'')||coalesce(notes,''))<>'' having count(*)>0
  union all select 'CHECK','cancelled courses',count(*)||' waiting bookings in cancelled courses are declined in 71, and those families get a notice' from public.booking_requests b join public.classes c on c.id=b.course_id where c.status='cancelled' and b.status in ('pending_review','waitlisted') having count(*)>0
  union all select 'CHECK','unsent notices',count(*)||' '||d.status||', '||count(*) filter(where n.created_at>now()-interval '48 hours')||' from the last 48 hours' from public.notification_deliveries d join public.notifications n on n.id=d.notification_id group by status
) checks order by result desc,item,detail;
`)
  console.log(`${expected.length} functions (${expected.filter(e => e[1]).length} exact), ${columns.length} tables`)
}
