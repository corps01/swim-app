import assert from 'node:assert/strict'
import { build } from 'vite'

const bundle = await build({
  configFile:false,
  logLevel:'error',
  plugins:[{
    name:'invite-checks',
    resolveId: id => id.endsWith('invite-fixture') ? id : null,
    load: id => id.endsWith('invite-fixture') ? [
      'courseInviteInput', 'pendingInvite', 'courseCode', 'appNavigation', 'courseSchedule',
    ].map(name => `export * from '/src/lib/${name}.ts'`).join('\n') : null,
  }],
  build:{write:false,lib:{entry:'invite-fixture',formats:['es'],fileName:'fixture'}},
})
const source = [bundle].flat()[0].output.find(item => item.type === 'chunk' && item.isEntry).code
const {
  parseCourseInviteInput:parse, persistInviteFromCurrentUrl:persist, readPendingInvite:read,
  clearInviteQueryParam, parentEnrollPath, formatSlotAssignmentsCondensed,
} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
const storage = new Map()
Object.defineProperty(globalThis,'sessionStorage',{value:{
  getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key),
},configurable:true})
const origin='https://example.invalid'
const visit = path => {globalThis.window={location:new URL(path,origin),history:{replaceState:(_,__,url)=>visit(url)}}}
const timed={code:'ABC123',slot:'09:05'}
for(const code of ['abc123','abc-123',' A B C 1 2 3 ']) assert.deepEqual(parse(code),{code:'ABC123',slot:null})
const path=parentEnrollPath({inviteCode:'abc123',slot:'09:05',childId:'student'})
assert.deepEqual(parse(origin+path),timed)
for(const bad of ['https://example.invalid','ABC1234','ABC12','https://example.invalid/?invite=ABC123&slot=2560','https://example.invalid/?invite=ABC123&invite=123456']) assert.equal(parse(bad),null)
visit(path)
persist()
visit('/')
assert.deepEqual(read(),timed)
visit('/enroll?invite=DEF456')
assert.deepEqual(read(),{code:'DEF456',slot:null})
visit('/enroll?invite=abc1234')
persist()
visit('/')
assert.equal(read(),null)
visit(path+'#details')
clearInviteQueryParam()
assert.equal(window.location.search,'?childId=student')
assert.equal(window.location.hash,'#details')
console.log('Verified code and link parsing, time persistence, stale invite removal and URL cleanup.')
const weekly = days => formatSlotAssignmentsCondensed(days.map(dayOfWeek => ({dayOfWeek,slotStartTime:'09:05'})),10)
assert.equal(weekly([1,2,3,4]),'Mon–Thu · 9:05 AM – 9:15 AM')
assert.equal(weekly([1,3]),'Mon & Wed · 9:05 AM – 9:15 AM')
assert.equal(weekly([]),null)
console.log('Verified weekly ranges, gaps and full schedules.')
