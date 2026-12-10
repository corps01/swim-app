// Isolated calendar/reminder checks. No live network, database, notifications or credentials.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import ts from 'typescript'
registerHooks({
 resolve(specifier, context, next) {
  if(specifier.startsWith('.') && context.parentURL?.includes('/src/')) {
   const url=new URL(specifier,context.parentURL)
   if(!/\.[a-z]+$/.test(url.pathname)&&fs.existsSync(new URL(url.href+'.ts')))return next(url.href+'.ts',context)
  }
  return next(specifier,context)
 },
 load(url,context,next) {
  if(url.endsWith('.ts')&&url.includes('/src/'))return {format:'module',shortCircuit:true,source:ts.transpileModule(fs.readFileSync(new URL(url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText}
  return next(url,context)
 }
})
const cal=await import('../../src/lib/instructorCalendar.ts')
assert.equal(cal.shiftCalendarDate('2027-01-01',-1),'2026-12-31')
assert.equal(cal.shiftCalendarMonth('2028-01-31',1),'2028-02-29')
assert.equal(cal.shiftCalendarMonth('2027-03-31',-1),'2027-02-28')
const range=cal.calendarRange('month','2027-05-15');assert.equal(cal.calendarDates(range.start,range.end).length,42)
assert.throws(()=>cal.calendarDates('2026-12-01','2027-03-01'))
const course={id:'course',name:'Foundations',timezone:'America/Chicago',location:'Studio',max_capacity:20,slot_interval_minutes:15}
const source={courses:[course],rules:[{id:'rule',courseId:'course',day:3,start:'09:00',end:'10:05',from:'2026-12-01',until:'2026-12-31',capacity:3}],exceptions:[],enrollments:[{courseId:'course',childId:'a'},{courseId:'course',childId:'b'}],assignments:[{courseId:'course',childId:'a',day:3,start:'09:00'},{courseId:'course',childId:'b',day:3,start:'09:00'},{courseId:'course',childId:'inactive',day:3,start:'09:00'}]}
let sessions=cal.buildInstructorCalendar(source,'2026-12-09','2026-12-09')
assert.equal(sessions.length,4);assert.equal(sessions[0].remaining,1);assert.deepEqual(sessions[0].childIds,['a','b']);assert.equal(sessions.at(-1).end,'10:00')
source.exceptions=[{courseId:'course',date:'2026-12-09',start:'10:00',end:'10:40',cancelled:false,note:'Later start'}]
sessions=cal.buildInstructorCalendar(source,'2026-12-09','2026-12-09');assert.equal(sessions.length,2);assert.equal(sessions[0].start,'10:00');assert.equal(sessions[0].recurringStart,'09:00');assert.equal(sessions[0].childIds.length,2)
assert.equal(cal.isAssignableCalendarSession(sessions[0],new Date('2026-12-10T12:00Z')),false)
source.exceptions[0].cancelled=true
assert.equal(cal.isAssignableCalendarSession(cal.buildInstructorCalendar(source,'2026-12-09','2026-12-09')[0],new Date('2026-12-09T12:00Z')),false)
for(const interval of [5,10,15,30,45,60]) {
 const data={...source,exceptions:[],courses:[{...course,slot_interval_minutes:interval}]}
 const rows=cal.buildInstructorCalendar(data,'2026-12-09','2026-12-09');assert.equal(rows.length,Math.floor(65/interval))
}
const future=cal.calendarSessionReadiness({...sessions[0],date:'2026-12-10'},null,new Date('2026-12-09T12:00Z'));assert.equal(future.known,false);assert.equal(future.due,false)
const acrossMidnight={...sessions[0],date:'2026-12-09',timezone:'Pacific/Kiritimati'}
assert.equal(cal.calendarSessionReadiness(acrossMidnight,null,new Date('2026-12-08T11:00Z')).due,true)
assert.equal(cal.calendarSessionInstant({...sessions[0],date:'2027-03-14',start:'09:00',timezone:'America/New_York'}),Date.parse('2027-03-14T13:00Z'))
// Compact grouped rows retain the original Session action targets.
const sample={...sessions[0],id:'west',date:'2026-12-07',start:'09:00',end:'09:15',timezone:'America/Chicago'}
const east={...sample,id:'east',start:'10:00',end:'10:15',timezone:'America/New_York'}
assert.equal(cal.calendarSessionZoneLabel(sample),'CST')
assert.equal(cal.calendarSessionZoneLabel({...east,date:'2027-03-14'}),'EDT')
const cancelledSlots=[{...sample,id:'cancel-1',cancelled:true},{...sample,id:'cancel-2',start:'09:15',end:'09:30',cancelled:true},east]
const cancelledOriginal=JSON.stringify(cancelledSlots)
const notices=cal.collapseCancelledCalendarSessions(cancelledSlots)
assert.equal(notices.length,2);assert.equal(notices.find(s=>s.cancelled).end,'09:30')
assert.equal(JSON.stringify(cancelledSlots),cancelledOriginal)
const openSlots=[{...sample,id:'open-1',childIds:[]},{...sample,id:'open-2',start:'09:15',end:'09:30',childIds:[]},{...sample,id:'occupied',start:'09:30',end:'09:45',childIds:['a']},{...sample,id:'open-3',start:'09:45',end:'10:00',childIds:[]}]
const openOriginal=JSON.stringify(openSlots)
const groups=cal.groupCalendarOpenSessions(openSlots)
assert.deepEqual(groups.map(group=>group.map(s=>s.id)),[['open-1','open-2'],['occupied'],['open-3']])
assert.equal(groups[0][1],openSlots[1]);assert.equal(JSON.stringify(openSlots),openOriginal)
// Evaluate the actual Edge Function's planning/dispatch code, with Deno.serve and network imports removed.
let edge=fs.readFileSync('supabase/functions/send-form-reminders/index.ts','utf8').replace(/^import .*\n/,'')
edge=edge.slice(0,edge.indexOf('Deno.serve'))+'\nexport { findDueReminders, dispatchReminder };'
const edgeModule=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(edge,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'))
const rows={question_bank:[{id:'q'}],form_template_questions:[{template_id:'t'}],form_templates:[{id:'t',is_active:true}],class_forms:[{class_id:'c',template_id:'t'}],classes:[{id:'c',timezone:'America/Chicago',slot_interval_minutes:15}],class_schedule_rules:[{class_id:'c',day_of_week:3,start_time:'09:00',end_time:'10:00',effective_from:'2026-01-01'}],class_schedule_exceptions:[],child_instructor_relationships:[{child_id:'a',class_id:'c',status:'active'},{child_id:'unassigned',class_id:'c',status:'active'}],form_submissions:[],class_slot_assignments:[{class_id:'c',child_id:'a',day_of_week:3,slot_start_time:'09:30'}],children:[{id:'a',first_name:'Ava'}],parent_child_relationships:[{child_id:'a',parent_id:'p'}],profiles:[{id:'p',onesignal_player_id:'fake-player'}],notification_preferences:[]}
function client(data){return {from(table){const q={select(){return q},in(){return q},eq(){return q},gte(){return q},maybeSingle(){return q},update(){return q},insert(){return q},then(resolve){return Promise.resolve({data:data[table]??[],error:null}).then(resolve)}};return q}}}
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T13:29Z'))).length,0)
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T13:30Z'))).length,1)
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T15:30Z'))).length,0)
rows.class_schedule_exceptions=[{class_id:'c',exception_date:'2026-12-09',override_start_time:'10:00',override_end_time:'11:00'}]
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T13:30Z'))).length,0)
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T14:30Z')))[0].timeLabel,'10:30 AM')
rows.class_schedule_exceptions[0].override_end_time='10:40'
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T14:30Z'))).length,0)
rows.class_schedule_exceptions[0].is_cancelled=true
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T14:30Z'))).length,0)
rows.class_schedule_exceptions=[];rows.form_submissions=[{child_id:'a',class_id:'c',template_id:'t',session_date:'2026-12-09',signed_at:'2026-12-09T13:00Z'}]
assert.equal((await edgeModule.findDueReminders(client(rows),new Date('2026-12-09T13:30Z'))).length,0)
const originalFetch=globalThis.fetch;let sent=0
globalThis.fetch=async()=>{sent++;return new Response(JSON.stringify({id:'fake-accepted'}))}
const reminder={userId:'p',childId:'a',courseId:'c',sessionDate:'2026-12-09',playerId:'registered-later',childName:'Ava',timeLabel:'9:30 AM'}
assert.equal(await edgeModule.dispatchReminder(client({form_reminders_log:{id:'log',status:'failed',error:'missing onesignal_player_id'}}),reminder,'fake-app','fake-key'),'sent');assert.equal(sent,1)
assert.equal(await edgeModule.dispatchReminder(client({form_reminders_log:{id:'log',status:'sent'}}),reminder,'fake-app','fake-key'),'skipped');assert.equal(sent,1)
globalThis.fetch=originalFetch
console.log('Verified calendar navigation/leap months, six-week ranges, 5–60 minute capacity, inactive enrollment exclusion, buffers, shifted/short/cancelled dates, unchanged grouped Session action targets and consolidated cancellation notices, exact two-hour reminder eligibility, assigned-student targeting, signed-check suppression, registered-device retry and accepted-attempt deduplication.')
