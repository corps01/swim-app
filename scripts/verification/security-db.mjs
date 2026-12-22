// NODE_PATH should include @electric-sql/pglite, as for database.mjs.
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite')
const db = new PGlite()
const id = crypto.randomUUID()
const run = sql => db.exec(sql)
await run(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key); insert into auth.users values('${id}');
  create function auth.uid() returns uuid language sql as $$select '${id}'::uuid$$;
  create table public.classes(class_code text); insert into public.classes values('ABC123');
  create function public.get_class_by_code(p_code text) returns json language sql as $$select to_json(p_code)$$;
  create function public.class_slot_availability(p_class_code text) returns jsonb language sql as $$select '[]'::jsonb$$;
  create table storage.objects(bucket_id text,name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated,anon;
  grant all on storage.objects to authenticated,anon;
  create policy permissive_fixture on storage.objects for all using(true) with check(true);
`)
const dir = 'supabase/migrations/'
for (let replay=0; replay<2; replay++) {
  for (const n of [52,53,54]) {
    const file = readdirSync(dir).find(f=>f.includes('_'+n+'_'))
    await run(readFileSync(dir+file,'utf8'))
  }
}
await run('set role anon')
await assert.rejects(run("select public.get_class_by_code('ABC123')"), /permission denied/)
for (const role of ['anon','authenticated']) {
  await run('set role '+role)
  for (const bucket of ['progress-photos','profile-photos','payment-receipts','instructor-branding']) {
    await assert.rejects(run("insert into storage.objects values('"+bucket+"','fixture')"), /row-level security/)
  }
}
await run("select public.get_class_by_code('ABC123')")
for(let i=0;i<5;i++) await run("select public.get_class_by_code('wrong')")
await assert.rejects(run("select public.class_slot_availability('ABC123')"),/Too many incorrect/)
await run(`reset role; update course_guard.misses set started=now()-interval '6 minutes';
  select public.progress_upload_permit('fixture','${id}');
  set role authenticated;
  select public.get_class_by_code('ABC123');
  insert into storage.objects values('progress-photos','fixture');
  reset role; select public.progress_upload_permit('fixture',null); set role authenticated;`)
await assert.rejects(run("insert into storage.objects values('progress-photos','fixture')"),/row-level security/)
await run("update storage.objects set name='changed'; reset role")
assert.equal((await db.query('select name from storage.objects')).rows[0].name,'fixture')
await db.close()
console.log('Verified policy replay, direct writes, permit lifecycle and lookup cooldown.')
