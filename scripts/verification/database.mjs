// Run with NODE_PATH pointing at a local @electric-sql/pglite installation.
// Isolated fixtures only: never connects to Supabase.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA auth,storage TO anon,authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TABLE auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
CREATE TABLE profiles(id uuid primary key references auth.users, role varchar not null check(role in ('parent','instructor')), full_name text not null, phone text, created_at timestamptz default now());
CREATE TABLE children(id uuid primary key default gen_random_uuid(),first_name text not null,last_name text not null,date_of_birth date not null,notes text,created_at timestamptz default now());
CREATE TABLE parent_child_relationships(id uuid primary key default gen_random_uuid(),parent_id uuid references profiles,child_id uuid references children,relationship text,created_at timestamptz default now());
CREATE TABLE child_instructor_relationships(id uuid primary key default gen_random_uuid(),child_id uuid references children,instructor_id uuid references profiles,status varchar default 'active' check(status in ('active','inactive','pending')),created_at timestamptz default now());
CREATE TABLE storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;`)
const files=fs.readdirSync('docs/sql').filter(x=>/^\d.*sql$/.test(x)).sort()
for (const file of files.filter(x=>x<'20-progress-log-photos.sql')) { await db.exec(fs.readFileSync('docs/sql/'+file,'utf8')); console.log('Applied',file) }
const legacyPhoto='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', legacyCoach='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
await db.exec(`INSERT INTO auth.users VALUES('${legacyCoach}','legacy@example.test','{"role":"instructor","full_name":"Legacy Coach"}'); INSERT INTO children(id,first_name,last_name,date_of_birth) VALUES('${legacyPhoto}','Old','Photo','2020-01-01'); INSERT INTO progress_logs(child_id,instructor_id,photo_url) VALUES('${legacyPhoto}','${legacyCoach}','https://example.test/legacy-photo.jpg')`)
await db.exec(fs.readFileSync('docs/sql/20-progress-log-photos.sql','utf8'))
for (const file of files.filter(x=>x>'20-progress-log-photos.sql')) await db.exec(fs.readFileSync('docs/sql/'+file,'utf8'))
assert.deepEqual((await db.query('select photo_urls from progress_logs where child_id=$1',[legacyPhoto])).rows[0].photo_urls,['https://example.test/legacy-photo.jpg'])
await db.query(`insert into progress_logs(child_id,instructor_id,photo_urls) values($1,$2,ARRAY['https://example.test/a.jpg','https://example.test/b.jpg'])`,[legacyPhoto,legacyCoach])
await assert.rejects(db.query(`insert into progress_logs(child_id,instructor_id,photo_urls) values($1,$2,ARRAY['1','2','3','4','5','6'])`,[legacyPhoto,legacyCoach]))
await db.exec(`DELETE FROM children WHERE id='${legacyPhoto}'; DELETE FROM profiles WHERE id='${legacyCoach}'; DELETE FROM auth.users WHERE id='${legacyCoach}'`)
// Skip the original schedule functions on replay because slots already replaced them.
const replayFiles = files.filter(file => !file.startsWith('03-') && !file.startsWith('04-'))
for (const file of replayFiles) await db.exec(fs.readFileSync('docs/sql/'+file,'utf8'))
const coach='11111111-1111-4111-8111-111111111111', parent='22222222-2222-4222-8222-222222222222', other='33333333-3333-4333-8333-333333333333', parent2='55555555-5555-4555-8555-555555555555', coach2='99999999-9999-4999-8999-999999999999'
await db.exec(`INSERT INTO auth.users VALUES('${coach}','coach@example.test','{"role":"instructor","full_name":"Coach"}'),('${parent}','parent@example.test','{"role":"parent","full_name":"Parent"}'),('${other}','other@example.test','{"role":"parent","full_name":"Other"}'),('${parent2}','parent2@example.test','{"role":"parent","full_name":"Parent Two"}'),('${coach2}','coach2@example.test','{"role":"instructor","full_name":"Coach Two"}'); SET ROLE authenticated`)
const login=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
await login(coach)
const validMethods=[{provider:'paypal',account_identifier:'https://paypal.me/alex',instructions:'Include swimmer name',is_active:true}]
await db.query('select update_payment_methods($1,$2)',[coach,validMethods])
await assert.rejects(db.query('select update_payment_methods($1,$2)',[coach,{provider:'paypal'}]))
await assert.rejects(db.query('select update_payment_methods($1,$2)',[coach,[{provider:'square',account_identifier:'https://evil.example/pay',is_active:true}]]))
await assert.rejects(db.query('update profiles set payment_methods=$1 where id=$2',[validMethods,coach]))
await login(coach2)
assert.deepEqual((await db.query('select get_payment_methods($1) methods',[coach2])).rows[0].methods,[])
const coach2Methods=[
  {provider:'paypal',account_identifier:'https://paypal.me/coach-two',instructions:'',is_active:true},
  {provider:'square',account_identifier:'https://square.link/u/hidden',instructions:'',is_active:false},
]
await db.query('select update_payment_methods($1,$2)',[coach2,coach2Methods])
assert.deepEqual((await db.query('select get_payment_methods($1) methods',[coach2])).rows[0].methods,coach2Methods)
await login(coach)
assert.deepEqual((await db.query('select get_payment_methods($1) methods',[coach])).rows[0].methods,validMethods)
await login(parent)
assert.deepEqual((await db.query('select get_payment_methods($1) methods',[coach2])).rows[0].methods,coach2Methods.filter(method=>method.is_active))
await assert.rejects(db.query('select payment_methods from profiles where id=$1',[coach2]), { code: '42501' })
assert.equal((await db.query('select id from profiles where id=$1',[coach2])).rows[0].id,coach2)
await assert.rejects(db.query('select update_payment_methods($1,$2)',[coach,validMethods]))
await login(coach)
const schedule={days_of_week:[1,3],start_time:'09:00',end_time:'10:00',effective_from:'2026-01-01',slot_interval_minutes:15}
const create=async(price=25)=> (await db.query(`select create_class_with_pricing('Lessons','Pool','America/New_York',1,$1,$2,'USD','Per session') as c`,[schedule,price])).rows[0].c
const c=await create()
assert.equal(c.price,25)
const dst=await db.query(`select to_char('2026-03-08 06:30:00+00'::timestamptz at time zone 'America/New_York','YYYY-MM-DD HH24:MI') as before_dst, to_char('2026-03-08 07:30:00+00'::timestamptz at time zone 'America/New_York','YYYY-MM-DD HH24:MI') as after_dst`)
assert.equal(dst.rows[0].before_dst,'2026-03-08 01:30')
assert.equal(dst.rows[0].after_dst,'2026-03-08 03:30')
await assert.rejects(create(-1))
await assert.rejects(db.query(`select update_class_with_pricing($1,'Changed','Pool','America/New_York',0,$2,25,'USD',null)`,[c.id,schedule]))
assert.equal((await db.query('select count(*)::int n from classes')).rows[0].n,1)
await assert.rejects(db.query(`select update_class_with_pricing($1,'Changed','Pool','America/New_York',1,$2,-5,'USD',null)`,[c.id,schedule]))
assert.equal((await db.query('select name from classes')).rows[0].name,'Lessons')
await login(parent)
assert.equal((await db.query('select get_class_by_code($1) c',[c.class_code])).rows[0].c.price,25)
const request='44444444-4444-4444-8444-444444444444'
const child={firstName:'Ava',lastName:'Lane',dateOfBirth:'2020-01-01',notes:''}
const enroll=async(id=request)=> (await db.query('select enroll_with_slot($1,$2,null,$3,\'09:00\',ARRAY[1,3]) r',[id,c.class_code,child])).rows[0].r
const result=await enroll(); assert.deepEqual(await enroll(),result)
assert.equal((await db.query('select count(*)::int n from children')).rows[0].n,1)
await assert.rejects(db.query('select apply_class_schedule_rules($1,$2)',[c.id,schedule]))
await login(parent2)
await assert.rejects(db.query('select enroll_with_slot($1,$2,null,$3,null,null) r',['55555555-5555-4555-8555-555555555555',c.class_code,{...child,firstName:'No'}]))
await db.exec('RESET ROLE'); assert.equal((await db.query('select count(*)::int n from children')).rows[0].n,1); await db.exec('SET ROLE authenticated'); await login(parent2)
const c2=await (async()=>{await login(coach); return (await db.query(`select create_class_with_pricing('More','Pool','America/New_York',null,$1,25,'USD',null) c`,[schedule])).rows[0].c})()
await login(parent2)
await db.query(`select enroll_with_slot($1,$2,null,$3,'09:00',ARRAY[1]) r`,['66666666-6666-4666-8666-666666666666',c2.class_code,{...child,firstName:'Ben'}])
await db.exec('RESET ROLE'); assert.equal((await db.query('select count(*)::int n from children')).rows[0].n,2); await db.exec('SET ROLE authenticated'); await login(other)
await assert.rejects(db.query(`select enroll_with_slot($1,$2,null,$3,'09:00',ARRAY[1]) r`,['88888888-8888-4888-8888-888888888888',c2.class_code,{...child,firstName:'No'}]))
await db.exec('RESET ROLE'); assert.equal((await db.query('select count(*)::int n from children')).rows[0].n,2); await db.exec('SET ROLE authenticated'); await login(other)

await assert.rejects(enroll('77777777-7777-4777-8777-777777777777'))
await assert.rejects(db.query('select enroll_with_slot($1,$2,$3,null,null,null)',['66666666-6666-4666-8666-666666666666',c.class_code,result.childId]))
// Reset to database owner only to inspect rollback and reapply migrations.
await db.exec('RESET ROLE')
assert.equal((await db.query('select count(*)::int n from children')).rows[0].n,2)
assert.equal((await db.query('select count(*)::int n from class_slot_assignments')).rows[0].n,3)
await db.exec(fs.readFileSync('docs/sql/18-class-integrity.sql','utf8'))
// Exercise signature permissions as authenticated users with populated enrollments.
const template = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const sibling = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
await db.query('INSERT INTO form_templates(id, instructor_id, title) VALUES($1,$2,$3)', [template, coach, 'Season waiver'])
await db.query('INSERT INTO class_forms(class_id, template_id) VALUES($1,$2),($3,$2)', [c.id, template, c2.id])
await db.query("INSERT INTO children(id, first_name, last_name, date_of_birth) VALUES($1,'Sibling','Lane','2020-01-01')", [sibling])
await db.query('INSERT INTO parent_child_relationships(parent_id, child_id) VALUES($1,$2)', [parent, sibling])
await db.exec(fs.readFileSync('docs/sql/21-form-submission-access.sql','utf8'))
await db.exec(fs.readFileSync('docs/sql/22-payment-method-access.sql','utf8'))
await db.exec('SET ROLE authenticated')
await login(parent)
const sign = (childId, classId, date = null) => db.query(
  'INSERT INTO form_submissions(child_id, class_id, template_id, signed_by, session_date) VALUES($1,$2,$3,$4,$5) RETURNING id',
  [childId, classId, template, parent, date],
)
await assert.rejects(sign(sibling, c.id), { code: '42501' })
await assert.rejects(sign(result.childId, c2.id), { code: '42501' })
const waiver = (await sign(result.childId, c.id)).rows[0].id
await assert.rejects(sign(result.childId, c.id), { code: '23505' })
const checkIn = (await sign(result.childId, c.id, '2026-11-05')).rows[0].id
assert.equal((await db.query("UPDATE form_submissions SET answers_json='[]' WHERE id=$1 RETURNING id", [checkIn])).rows.length, 1)
assert.equal((await db.query("UPDATE form_submissions SET answers_json='[]' WHERE id=$1 RETURNING id", [waiver])).rows.length, 0)
await assert.rejects(db.query("UPDATE form_submissions SET session_date='2026-11-06' WHERE id=$1", [checkIn]), { code: '42501' })
await login(coach2)
assert.equal((await db.query('SELECT id FROM form_submissions WHERE id=$1', [waiver])).rows.length, 0)
await login(coach)
assert.equal((await db.query('SELECT id FROM form_submissions WHERE id=$1', [waiver])).rows.length, 1)
await db.exec('RESET ROLE')
await db.query("UPDATE child_instructor_relationships SET status='inactive' WHERE child_id=$1 AND class_id=$2", [result.childId, c.id])
await db.exec('SET ROLE authenticated')
await login(parent)
await assert.rejects(sign(result.childId, c.id, '2026-11-06'), { code: '42501' })
assert.equal((await db.query("UPDATE form_submissions SET answers_json='[]' WHERE id=$1 RETURNING id", [checkIn])).rows.length, 0)
console.log('Verified exact swimmer enrollment for signatures, duplicate waiver rejection, daily update permissions, fixed row identity, and instructor isolation.')
console.log('Verified fresh/replayed migrations, existing photo URL backfill, pricing rollback, capacity and timezone rules, instructor payment isolation and direct-read denial, class lookup, atomic/idempotent enrollment, final-place rejection, slot-conflict rollback and parent ownership. PGlite serializes requests; real concurrent-connection verification is separate.')
await db.close()
