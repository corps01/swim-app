// Run from the repo root with pg on NODE_PATH and initdb/pg_ctl on PATH.
// Always start a fresh server on a private Unix socket, never a configured database.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { checkOpenings } from './opening-alerts.mjs'
import assert from 'node:assert/strict'
const { Client } = createRequire(import.meta.url)('pg')
const root = mkdtempSync(join(tmpdir(),'race-'))
const dir = join(root,'data')
const connections = []
let running = false
const run = (bin,...args) => execFileSync(bin,args,{stdio:['ignore','ignore','inherit']})
async function connect() {
  const client = new Client({host:root,port:5432,database:'postgres',user:'postgres',ssl:false,statement_timeout:12000})
  await client.connect()
  connections.push(client)
  return client
}
const one = async (client,sql,args) => (await client.query(sql,args)).rows[0]
try {
  run('initdb','-D',dir,'-U','postgres','--auth=trust','--no-locale','-E','UTF8')
  run('pg_ctl','-D',dir,'-l',join(root,'log'),'-o',`-h '' -k ${root} -p 5432`,'-w','start')
  running = true
  const db = await connect()
  console.log((await one(db,'show server_version')).server_version)
  const read = path => readFileSync(path,'utf8')
  await db.query(read('scripts/verification/base-schema.sql')+'create role service_role bypassrls; alter table auth.users add column deleted_at timestamptz;')
  for(const folder of ['docs/sql','supabase/migrations']) {
    for(const file of readdirSync(folder).sort()) {
      if(!/^\d.*\.sql$/.test(file) || (folder==='supabase/migrations' && !/_(?:4[1-9]|56|57|58)_/.test(file))) continue
      const sql = read(folder+'/'+file).split('create extension if not exists pg_cron;')[0]
      try { await db.query(sql) } catch(error) { console.error(file); throw error }
    }
  }
  const [a,b] = await Promise.all([connect(),connect()])
  const teacher = crypto.randomUUID()
  const parents = [crypto.randomUUID(),crypto.randomUUID()]
  const children = [crypto.randomUUID(),crypto.randomUUID()]
  for (const id of [teacher,...parents]) {
    await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',
      [id,id+'@example.invalid',{role:id===teacher?'instructor':'parent',full_name:'Fixture'}])
  }
  for (const [i,child] of children.entries()) {
    await db.query("insert into children(id,first_name,last_name,date_of_birth) values($1,'Student',$2,'2020-01-01')",[child,String(i)])
    await db.query("insert into parent_child_relationships(parent_id,child_id,relationship) values($1,$2,'parent')",[parents[i],child])
  }
  await db.query('insert into instructor_public_pages(instructor_id,published) values($1,true)',[teacher])
  for(const client of [a,b]) await client.query('set role authenticated')
  const login = (client,id) => client.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
  // Hold the first transaction until PostgreSQL confirms the second actually waits for it.
  async function overlap(first,second,work) {
    await first.query('begin')
    const winner = await work(first)
    const pending = work(second).then(value=>({value}),error=>({error}))
    let blocked = false
    for(let i=0;i<200;i++) {
      blocked = (await one(db,'select $1::int=any(pg_blocking_pids($2)) as blocked',[first.processID,second.processID])).blocked
      if(blocked) break
      await sleep(10)
    }
    await first.query('commit')
    const other = await pending
    assert(blocked,'No overlapping transactions observed')
    return [winner,other]
  }
  for (const [index,scenario] of [
    {capacity:2,waitlist:true,second:'09:00'},
    {capacity:2,waitlist:false,second:'09:00'},
    {capacity:1,waitlist:true,second:'09:15'},
    {capacity:1,waitlist:false,second:'09:15'},
    {capacity:2,waitlist:true,second:'09:15'},
    {capacity:2,waitlist:true,second:'09:00',late:true},
    {capacity:2,waitlist:false,second:'09:00',late:true},
  ].entries()) {
    const {capacity,waitlist,second} = scenario
    const course = crypto.randomUUID(), rule = crypto.randomUUID()
    await db.query(`insert into classes(id,instructor_id,name,location,class_code,max_capacity,timezone,price,currency,status,is_public,slot_interval_minutes,waitlist_enabled)
      values($1,$2,'Race','Studio',$3,$4,'America/New_York',75,'USD','open',true,15,$5)`,[course,teacher,'TEST0'+index,capacity,waitlist])
    await db.query('insert into public_course_listings(class_id) values($1)',[course])
    await db.query(`insert into class_schedule_rules(id,class_id,day_of_week,start_time,end_time,effective_from,effective_until,max_students,is_public)
      values($1,$2,$3,'09:00','09:30',current_date+7,current_date+60,1,true)`,[rule,course,index+1])
    await Promise.all([login(a,parents[0]),login(b,parents[1])])
    const request = async client => (await one(client,'select request_course_booking($1,$2,$3,$4,75,true) as r',
      [course,rule,client===a?'09:00':second,children[client===a?0:1]])).r
    if(scenario.late) {
      const initial = await request(a)
      await login(a,teacher)
      const [approved,late] = await overlap(a,b,async client => client===a
        ? (await one(a,"select review_booking_request($1,'approve',null) as r",[initial.id])).r
        : request(b))
      assert.equal(approved.status,'approved')
      if(waitlist) {
        assert.equal(late.value?.status,'waitlisted')
        assert.equal((await request(b)).id,late.value.id)
      } else assert.match(late.error?.message,/just filled/)
      const records = await one(db,`select
        (select count(*)::int from class_slot_assignments where class_id=$1) as seats,
        (select count(*)::int from course_waitlist_entries where class_id=$1) as queued,
        (select count(*)::int from booking_requests where course_id=$1) as requests`,[course])
      assert.deepEqual(records,{seats:1,queued:waitlist?1:0,requests:waitlist?2:1})
      console.log('Request during approval:',late.value?.status??late.error.message)
      continue
    }
    const [ra,rb] = await overlap(a,b,request)
    if(rb.error) throw rb.error
    assert.equal(ra.status,'pending_review')
    assert.equal(rb.value.status,'pending_review')
    assert.equal((await request(a)).id,ra.id)
    assert.equal((await one(db,'select count(*)::int n from class_slot_assignments where class_id=$1',[course])).n,0)
    await Promise.all([login(a,teacher),login(b,teacher)])
    const approve = async client => (await one(client,"select review_booking_request($1,'approve',null) as r",[client===a?ra.id:rb.value.id])).r
    const first = index%2 ? b : a
    const [approved,other] = await overlap(first,first===a?b:a,approve)
    assert.equal(approved.status,'approved')
    const both = capacity===2 && second==='09:15'
    const loser = both?'approved':waitlist?'waitlisted':'declined'
    const rows = (await db.query('select id,status,payment_status from booking_requests where course_id=$1',[course])).rows
    assert.equal(rows.length,2)
    assert.equal(rows.find(r=>r.id===approved.id).status,'approved')
    assert.equal(rows.find(r=>r.id!==approved.id).status,loser)
    assert(rows.every(r=>r.payment_status==='unpaid'))
    const count = async table => (await one(db,'select count(*)::int n from '+table+' where class_id=$1',[course])).n
    assert.equal(await count('child_instructor_relationships'),both?2:1)
    assert.equal(await count('class_slot_assignments'),both?2:1)
    assert.equal(await count('course_waitlist_entries'),loser==='waitlisted'?1:0)
    const stale = 'This request is no longer pending. Refresh bookings or check the waitlist.'
    await assert.rejects(approve(first), error => error.message === stale)
    if (both) {
      assert.equal(other.value?.status,'approved')
    } else {
      const expected = waitlist
        ? 'The last spot was taken. This student is on the waitlist.'
        : 'The last spot was taken. This request was closed.'
      assert.equal(other.error?.message,expected)
      const losingClient = first===a?b:a
      await assert.rejects(approve(losingClient), error => error.message === expected)
    }
    for(const [i,client] of [a,b].entries()) {
      await login(client,parents[i])
      const expectedId = i===0?ra.id:rb.value.id
      const expectedStatus = approved.id===expectedId?'approved':loser
      const visible = await client.query('select id,status from booking_requests where course_id=$1',[course])
      assert.deepEqual(visible.rows,[{id:expectedId,status:expectedStatus}])
      const assignment = await one(db,'select exists(select from class_slot_assignments where class_id=$1 and child_id=$2) as assigned',[course,children[i]])
      assert.equal(assignment.assigned,expectedStatus==='approved')
      if(expectedStatus==='waitlisted') {
        const queue = await client.query('select booking_id,status,position::int as rank from get_my_course_waitlist_v2() where class_id=$1',[course])
        assert.deepEqual(queue.rows,[{booking_id:expectedId,status:'waiting',rank:1}])
      }
    }
    console.log(scenario, 'first approval',first===a?'A':'B', 'other',loser,other.error?.message??'')
  }
  await checkOpenings({db,a,b,teacher,parents,login,one,overlap})
} catch(error) {
  console.error(error.message,error.detail??'',error.where??'',error.position??'')
  process.exitCode=1
} finally {
  await Promise.all(connections.map(c=>c.end()))
  if(running) run('pg_ctl','-D',dir,'-m','fast','-w','stop')
  rmSync(root,{recursive:true,force:true})
}
