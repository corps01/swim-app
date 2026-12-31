// A disposable PostgreSQL server holding every migration, for synthetic checks only.
// Never connects to Supabase. Needs `pg` on NODE_PATH and initdb/pg_ctl on PATH.
//   node scripts/verification/pg-lab.mjs start   build the template database once
//   node scripts/verification/pg-lab.mjs stop    remove the server
// EXTRA_SQL is an optional comma-separated list of files that lab() also runs on each new database, for a migration
// newer than the running server's template. Do not list a file the template already has, unless testing a replay.
// Test files call lab() and get their own copy of the template, so they can run in parallel.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
const { Client } = createRequire(import.meta.url)('pg')

const root = process.env.DEEPGOAL_LAB
if (!root) throw new Error('Set DEEPGOAL_LAB to a short, empty folder for the disposable server (socket paths must stay under 100 characters)')
const data = join(root, 'data')
const run = (bin, ...args) => execFileSync(bin, args, { stdio: ['ignore', 'ignore', 'inherit'] })
const client = async database => {
  const c = new Client({ host: root, port: 5432, database, user: 'postgres', ssl: false, statement_timeout: 20000 })
  await c.connect()
  return c
}

// What a hosted project provides before our own scripts run, including its default API grants.
const platform = `
create role service_role bypassrls;
alter table auth.users add column deleted_at timestamptz, add column phone text,
  add column phone_confirmed_at timestamptz, add column email_confirmed_at timestamptz;
alter table storage.objects add column owner_id text, add column owner uuid;
create or replace function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role',true) $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('sub',current_setting('request.jwt.claim.sub',true),'role',current_setting('request.jwt.claim.role',true)) $$;
create schema cron;
create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql as
  $$ insert into cron.job(jobname,schedule,command) values(n,s,c) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid $$;
create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname=n returning true $$;
grant usage on schema public,auth,storage to anon,authenticated,service_role;
grant all on all tables in schema public to anon,authenticated,service_role;
grant select on auth.users to service_role;
grant all on storage.objects,storage.buckets to authenticated,service_role;
alter table storage.objects enable row level security;
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`

// DEEPGOAL_LAB_SKIP is an optional pattern for unfinished migrations.
const skipped = process.env.DEEPGOAL_LAB_SKIP ? new RegExp(process.env.DEEPGOAL_LAB_SKIP) : null
export const migrationFiles = () => ['docs/sql', 'supabase/migrations'].flatMap(folder =>
  readdirSync(folder).sort().filter(f => /^\d.*\.sql$/.test(f) && !skipped?.test(f)).map(f => `${folder}/${f}`))
export const migrationSql = path => readFileSync(path, 'utf8').replace(/create extension if not exists pg_cron;/gi, '')

async function start() {
  if (existsSync(data)) await stop()
  mkdirSync(root, { recursive: true })
  run('initdb', '-D', data, '-U', 'postgres', '--auth=trust', '--no-locale', '-E', 'UTF8')
  run('pg_ctl', '-D', data, '-l', join(root, 'log'), '-o', `-h '' -k ${root} -p 5432 -c fsync=off -c max_connections=200`, '-w', 'start')
  const admin = await client('postgres')
  await admin.query('create database lab_template')
  await admin.end()
  const db = await client('lab_template')
  await db.query(readFileSync('scripts/verification/base-schema.sql', 'utf8') + platform)
  for (const file of migrationFiles()) {
    try { await db.query(migrationSql(file)) } catch (error) {
      console.error(`${file}: ${error.message}`, error.where ?? '', error.position ?? '')
      await db.end()
      process.exitCode = 1
      return
    }
  }
  console.log((await db.query('show server_version')).rows[0].server_version, `${migrationFiles().length} migrations applied`)
  await db.end()
}
async function stop() {
  if (!existsSync(data)) return
  try { run('pg_ctl', '-D', data, '-m', 'immediate', '-w', 'stop') } catch { /* already stopped */ }
  rmSync(data, { recursive: true, force: true })
}

/** Open an isolated database. `as(userId, fn)` runs fn as that signed-in account, `as(null, fn)` as a visitor. */
export async function lab() {
  const name = 't_' + crypto.randomUUID().replaceAll('-', '')
  const admin = await client('postgres')
  // The template allows no other sessions while it is copied, so parallel suites take turns.
  for (let tries = 0; ; tries++) {
    try { await admin.query(`create database ${name} template lab_template`); break } catch (error) {
      if (tries > 100 || error.code !== '55006') throw error
      await sleep(50)
    }
  }
  const open = [await client(name)]
  const db = open[0]
  for (const file of process.env.EXTRA_SQL?.split(',').filter(Boolean) ?? []) await db.query(migrationSql(file))
  const connect = async () => { const c = await client(name); open.push(c); return c }
  const rows = async (sql, args) => (await db.query(sql, args)).rows
  const one = async (sql, args) => (await rows(sql, args))[0]
  const login = async (c, user, role = user ? 'authenticated' : 'anon') => {
    await c.query('reset role')
    await c.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)", [user ?? '', role])
    await c.query(`set role ${role}`)
  }
  const as = async (user, work, c = db) => {
    await login(c, user)
    try { return await work(async (sql, args) => (await c.query(sql, args)).rows) } finally { await c.query('reset role') }
  }
  const service = async work => {
    await login(db, null, 'service_role')
    try { return await work(rows) } finally { await db.query('reset role') }
  }
  /** Call a function with named arguments and return its single value. */
  const rpc = (user, fn, args = {}, c = db) => as(user, async q => {
    const keys = Object.keys(args)
    const value = v => v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v
    return (await q(`select to_json(public.${fn}(${keys.map((k, i) => `${k}=>$${i + 1}`).join(',')})) as v`, keys.map(k => value(args[k]))))[0]?.v
  }, c)
  /** Commit `first` only after PostgreSQL confirms `second` is really waiting on it. */
  const race = async (first, second) => {
    const [a, b] = [await connect(), await connect()]
    await a.query('begin')
    const winner = await first(a)
    const pending = second(b).then(value => ({ value }), error => ({ error }))
    let blocked = false
    for (let i = 0; i < 300 && !blocked; i++) {
      blocked = (await one('select $1::int=any(pg_blocking_pids($2)) as v', [a.processID, b.processID])).v
      if (!blocked) await sleep(10)
    }
    await a.query('reset role')
    await a.query('commit')
    return { winner, other: await pending, blocked }
  }
  const person = async (role, name, extra = {}) => {
    const id = crypto.randomUUID()
    await db.query('insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values($1,$2,$3,now())',
      [id, extra.email ?? `${id}@example.invalid`, { role, full_name: name }])
    return id
  }
  const student = async (parents, first, last = 'Fixture', born = '2019-01-01') => {
    const id = crypto.randomUUID()
    await db.query('insert into children(id,first_name,last_name,date_of_birth) values($1,$2,$3,$4)', [id, first, last, born])
    for (const parent of [].concat(parents)) await db.query("insert into parent_child_relationships(parent_id,child_id,relationship) values($1,$2,'parent')", [parent, id])
    return id
  }
  /** A published course with one rule per weekday. Returns its id and rule ids by weekday. */
  const course = async (teacher, o = {}) => {
    const id = crypto.randomUUID(), rules = {}
    const days = o.days ?? [1, 2, 3, 4, 5, 6, 7]
    await db.query('insert into instructor_public_pages(instructor_id,published) values($1,true) on conflict(instructor_id) do update set published=true', [teacher])
    await db.query(`insert into classes(id,instructor_id,name,location,class_code,max_capacity,timezone,price,currency,status,is_public,slot_interval_minutes,waitlist_enabled,facility_id)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,'open',$10,$11,$12,$13)`,
    [id, teacher, o.name ?? 'Course', o.location ?? 'Studio', id.replaceAll('-', '').slice(0, 6).toUpperCase(), o.capacity ?? 6, o.timezone ?? 'America/New_York',
      o.price === undefined ? 40 : o.price, o.currency ?? 'USD', o.isPublic ?? true, o.minutes === undefined ? 30 : o.minutes, o.waitlist ?? false, o.facility ?? null])
    await db.query('insert into public_course_listings(class_id) values($1)', [id])
    for (const day of days) {
      rules[day] = crypto.randomUUID()
      await db.query(`insert into class_schedule_rules(id,class_id,day_of_week,start_time,end_time,effective_from,effective_until,max_students,is_public,facility_id)
        values($1,$2,$3,$4,$5,coalesce($6::date,current_date-30),coalesce($7::date,current_date+90),$8,$9,$10)`,
      [rules[day], id, day, o.start ?? '09:00', o.end ?? '11:00', o.from ?? null, o.until ?? null, o.places ?? 1, o.isPublic ?? true, o.facility ?? null])
    }
    return { id, rules }
  }
  /** Enroll directly, with an optional weekly time per weekday: { 1: '09:00' }. */
  const enroll = async (courseId, childId, weekly = {}) => {
    const { id } = await one(`insert into child_instructor_relationships(class_id,child_id,instructor_id,status)
      select id,$2,instructor_id,'active' from classes where id=$1 returning id`, [courseId, childId])
    for (const [day, time] of Object.entries(weekly)) await db.query('insert into class_slot_assignments(class_id,child_id,day_of_week,slot_start_time) values($1,$2,$3,$4)', [courseId, childId, Number(day), time])
    return id
  }
  /** Next date (YYYY-MM-DD) on an ISO weekday at least `after` days from today in New York. */
  const nextDate = async (isoDay, after = 1) => (await one(`select to_char(d,'YYYY-MM-DD') v from generate_series((now() at time zone 'America/New_York')::date+$2::int,
    (now() at time zone 'America/New_York')::date+$2::int+6,interval '1 day') d where extract(isodow from d)=$1`, [isoDay, after])).v
  const close = async () => {
    await Promise.all(open.map(c => c.end().catch(() => {})))
    await admin.query(`drop database if exists ${name} with (force)`)
    await admin.end()
  }
  return { db, rows, one, as, service, rpc, login, connect, race, person, student, course, enroll, nextDate, close }
}

/** Run named checks against one lab database and report each result. */
export async function suite(title, body) {
  const world = await lab()
  let passed = 0, failed = 0
  const check = async (name, work) => {
    try { await work(); passed++; console.log(`  ok   ${name}`) } catch (error) {
      failed++
      console.log(`  FAIL ${name}\n       ${String(error.message).split('\n').slice(0, 14).join('\n       ')}${error.where ? '\n       ' + error.where.split('\n')[0] : ''}`)
      await world.db.query('rollback').catch(() => {})
      await world.db.query('reset role').catch(() => {})
    }
  }
  console.log(title)
  try { await body({ ...world, check }) } catch (error) { failed++; console.log(`  FAIL setup: ${error.message}\n       ${error.where ?? error.stack?.split('\n')[1] ?? ''}`) } finally { await world.close() }
  console.log(`${title}: ${passed} passed, ${failed} failed`)
  if (failed) process.exitCode = 1
}

if (process.argv[1]?.endsWith('pg-lab.mjs')) await (process.argv[2] === 'stop' ? stop() : start())
