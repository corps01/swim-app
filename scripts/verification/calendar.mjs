// Isolated calendar checks. No live network, database, notifications or credentials.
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
const student=id=>({id,first_name:id,last_name:'Fixture',one_time:false})
const row=(o={})=>({class_id:'course',course:'Foundations',rule_id:'rule',base_date:'2026-12-09',base_start:'09:00',date:'2026-12-09',start:'09:00',end:'09:15',starts_at:'2026-12-09T15:00:00Z',ends_at:'2026-12-09T15:15:00Z',timezone:'America/Chicago',place:'Studio',facility_id:null,capacity:3,held:0,open:1,cancelled:false,moved:false,note:null,students:[student('a'),student('b')],...o})
const slotted={course:{slot_interval_minutes:15}},open=new Date('2026-12-09T12:00Z')
const sessions=[cal.toCalendarSession(row(),slotted)]
assert.deepEqual([sessions[0].remaining,sessions[0].childIds,sessions[0].recurringStart,sessions[0].changed],[1,['a','b'],'09:00',false])
const moved=cal.toCalendarSession(row({date:'2026-12-10',start:'11:00',end:'11:15',moved:true}),slotted)
assert.equal(moved.id,sessions[0].id);assert.deepEqual([moved.date,moved.start,moved.baseDate,moved.recurringStart,moved.changed],['2026-12-10','11:00','2026-12-09','09:00',true])
assert.equal(cal.toCalendarSession(row(),{course:{slot_interval_minutes:null}}).recurringStart,null)
for(const [changes,now,book,move] of [[{},open,true,true],[{},new Date('2026-12-10T12:00Z'),false,false],[{cancelled:true},open,false,false],[{open:0},open,false,true],[{capacity:null,open:null},open,true,true]]) {
 const session=cal.toCalendarSession(row(changes),slotted)
 assert.deepEqual([cal.isAssignableCalendarSession(session,now),cal.isMovableCalendarSession(session,now)],[book,move])
}
assert.equal(cal.calendarOccupancyLabel(sessions[0]),'2/3 booked')
const future=cal.calendarSessionReadiness({...sessions[0],date:'2026-12-10'},null,new Date('2026-12-09T12:00Z'));assert.equal(future.known,false);assert.equal(future.due,false)
const acrossMidnight={...sessions[0],date:'2026-12-09',timezone:'Pacific/Kiritimati'}
assert.equal(cal.calendarSessionReadiness(acrossMidnight,null,new Date('2026-12-08T11:00Z')).due,true)
assert.equal(cal.calendarSessionInstant(sessions[0]),Date.parse('2026-12-09T15:00Z'))
// Compact grouped rows retain the original Session action targets.
const sample={...sessions[0],id:'west',date:'2026-12-07',start:'09:00',end:'09:15',timezone:'America/Chicago'}
const east={...sample,id:'east',start:'10:00',end:'10:15',timezone:'America/New_York',source:{...sample.source,starts_at:'2026-12-07T15:01:00Z'}}
assert.equal(cal.calendarSessionZoneLabel(sample),'CST')
assert.equal(cal.calendarSessionZoneLabel({...east,source:{...east.source,starts_at:'2027-03-14T14:00:00Z'}}),'EDT')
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
console.log('Calendar checks passed')
