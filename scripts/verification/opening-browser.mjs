// Run against the isolated Vite build documented in docs/INSTRUCTOR_WAITLIST.md.
// All browser requests are intercepted, including third-party resources.
import {createRequire} from 'node:module'
const {chromium} = createRequire(import.meta.url)('playwright-core')
const dist = process.env.WAITLIST_FIXTURE_DIST
assert(dist, 'Set WAITLIST_FIXTURE_DIST to the fixture build directory')
import assert from 'node:assert/strict'
import fs from 'node:fs'
const teacher='11111111-1111-4111-8111-111111111111', parent='22222222-2222-4222-8222-222222222222', rule=crypto.randomUUID(),course=crypto.randomUUID()
const kids = ['Ava','Leo'].map(first_name=>({id:crypto.randomUUID(),first_name,last_name:'Lane',date_of_birth:'2020-01-01'}))
const lessons = ['Morning course','Afternoon course','Tomorrow course'].map(name=>({id:crypto.randomUUID(),name,timezone:'UTC'}))
const opening = {notice:crypto.randomUUID(),course,rule,name:'New match',teacher:'River Studio',day:1,starts:'09:00:00',
  ends:'09:15:00',timezone:'America/Chicago',season:'2027-01-04',students:[kids[1].id]}
let pref=null, sent=false, failOpenings=false
const browser=await chromium.launch({executablePath:process.env.SPLASHPASS_BROWSER_EXECUTABLE,headless:true})
const root='https://fixture.invalid'
let page
async function visit(role,width,path){
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'})
 const uid=role==='parent'?parent:teacher
 const user={id:uid,email:role+'@fixture.invalid',role:'authenticated',aud:'authenticated',user_metadata:{role,full_name:'Demo '+role},created_at:new Date().toISOString()}
 if(role)await ctx.addInitScript(({user})=>{const exp=Math.floor(Date.now()/1000)+86400;const token=btoa(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+btoa(JSON.stringify({sub:user.id,exp,aud:'authenticated'}))+'.fixture';localStorage.setItem('sb-127-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',token_type:'bearer',expires_at:exp,expires_in:86400,user}))},{user})
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),res=url.pathname.split('/').at(-1)
  if(url.origin===root) {
   const file=dist+url.pathname
   return route.fulfill({path:fs.existsSync(file)&&fs.statSync(file).isFile()?file:dist+'/index.html'})
  }
  if(url.origin!=='http://127.0.0.1:54321')return route.abort()
  let data=[]
  const body=req.postDataJSON()||{}
  if(url.pathname.includes('/auth/'))data=user
  else if(res==='parent_child_relationships')data=kids.map(k=>({child_id:k.id}))
  else if(res==='children')data=kids
  else if(res==='child_instructor_relationships')data=lessons.map((c,i)=>({class_id:c.id,classes:c,status:'active',child_id:kids[i===2?1:0].id,instructor_id:teacher}))
  else if(res==='classes')data=lessons
  else if(res==='class_schedule_rules')data=lessons.map((c,i)=>({class_id:c.id,
    day_of_week:((new Date().getUTCDay()+(i===2?1:0))%7)||7,start_time:i===1?'14:00:00':'09:00:00',end_time:i===1?'14:15:00':'09:15:00',
    effective_from:'2020-01-01',effective_until:null}))
  else if(res==='family_today_openings') {
    if (failOpenings) return route.fulfill({status:503,json:{message:'Unavailable'},headers:{'Access-Control-Allow-Origin':'*'}})
    data=sent?[opening]:[]
  }
  else if(res==='profiles' && url.searchParams.get('id')?.startsWith('in.'))data=[{id:teacher,full_name:'River Studio'}]
  else if(res==='profiles')data={id:uid,role,full_name:'Demo '+role}
  else if(res==='instructor_branding')data=null
  else if(res==='family_opening_preferences') data=(!pref&&!body.p_teacher)?[]:[{id:teacher,name:'River Studio',inbox:true,joined:!!pref,published:true,choices:[{id:'north',name:'North'},{id:'south',name:'South'}],...pref}]
  else if(res==='save_opening_preferences'){pref={locations:body.p_locations,days:body.p_days,windows:body.p_windows};data=null}
  else if(res==='leave_opening_waitlist'){pref=null;data=null}
  else if(res==='instructor_opening_review')data={published:true,families:[{id:'pref',name:'Demo Parent',...pref}],matches:sent?[]:[{preference:'pref',rule,course,name:'Course A',day:1,venue:'North',zone:'America/Chicago',start:'09:00:00',end:'09:15:00',from:'2027-01-04',places:1}]}
  else if(res==='approve_opening_alert'){sent=true;data=true}
  else if(res==='notifications'&&sent&&role==='parent')data=[{id:crypto.randomUUID(),type:'instructor_opening',body:'Course A',metadata:{class_id:course,rule_id:rule,start:'09:00:00',delivery:'in_app'},created_at:new Date().toISOString(),is_read:false}]
  return route.fulfill({status:200,json:data,headers:{'Access-Control-Allow-Origin':'*','Content-Range':'0-0/1'}})
 })
 page=await ctx.newPage()
 page.setDefaultTimeout(5500)
 page.on('pageerror',err=>console.log(err.message.slice(0,130)))
 await page.goto(root+path)
}
const click=async name=>page.getByRole('button',{name,exact:true}).click()
const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
const path='/waitlists?instructor='+teacher
try{
 await visit('',375,path)
 await page.getByText(/join the instructor’s waitlist/).first().waitFor()
 await visit('parent',320,path)
 await click('North');await click('South');await click('Sunday')
 await click('Add a time window')
 for(const [index,value] of ['08:00','10:00','14:30','17:00'].entries())await page.locator('input[type=time]').nth(index).fill(value)
 await fit()
 await click('Join instructor waitlist')
 await page.getByText('My waitlists',{exact:true}).first().waitFor()
 assert.equal(pref.windows.length,2);assert.equal(pref.days.length,6);assert.equal(pref.locations.length,2)
 await click('My waitlists')
 await page.getByText('Manage alerts').click()
 await page.getByText('Save preferences').waitFor()
 await page.getByRole('button',{name:'Copy link for another family'}).waitFor()
 await click('South');await click('Save preferences')
 await page.getByText('You’re on River Studio’s waitlist').waitFor()
 assert.deepEqual(pref.locations,['north'])
 console.log('Shared link, mobile sign-in copy, join, edit and reload OK')
 await visit('instructor',1150,'/instructor/waitlist')
 assert.equal(await page.getByLabel('Family waitlist link').inputValue(),root+path)
 await page.getByText('Review matching times (1)').click()
 await page.setViewportSize({width:360,height:850})
 await fit()
 await click('Review alert');assert(!sent)
 await click('Cancel');assert(!sent)
 await click('Review alert');await click('Approve and send')
 await page.getByText(/Opening alert sent/).waitFor()
 await fit()
 console.log('Instructor link, match, cancel, approve OK')
 for (const width of [360,1150]) {
  await visit('parent',width,'/')
  await page.getByText('New match',{exact:true}).waitFor()
  const content=await page.locator('body').innerText()
  const positions=['Morning course','Afternoon course','Tomorrow course','New match'].map(name=>content.indexOf(name))
  assert(positions.every((pos,i)=>pos>=0 && (!i || pos>positions[i-1])),content)
  await fit()
  const filters=page.getByRole('group',{name:'Filter by child'})
  await filters.getByRole('button',{name:/Ava/}).click()
  assert.equal(await page.getByText('New match',{exact:true}).count(),0)
  assert.equal(await page.getByText('Afternoon course',{exact:true}).count(),1)
  await filters.getByRole('button',{name:/Leo/}).click()
  if (width===360) {
    failOpenings=true
    await page.evaluate(()=>window.dispatchEvent(new Event('inbox-updated')))
    await page.getByText('New match',{exact:true}).waitFor({state:'detached'})
    await page.getByText(/Next: Tomorrow course/).waitFor()
    failOpenings=false
    await page.evaluate(()=>window.dispatchEvent(new Event('inbox-updated')))
  }
  await click('Review for Leo Lane')
  await page.waitForURL('**/bookings/review?**')
  assert.equal(new URL(page.url()).searchParams.get('childId'),kids[1].id)
 }
 console.log('Today mobile and desktop: two same-child sessions, upcoming before openings, child filtering and booking target OK')
 await visit('parent',375,'/notifications')
 await page.getByText('A matching time is open').first().click()
 await page.waitForURL('**/bookings/review?**')
 assert.equal(new URL(page.url()).searchParams.get('rule'),rule)
 await page.goto(root+path)
 await click('Leave instructor waitlist');await click('Confirm leaving')
 await page.waitForURL(root+'/waitlists')
 assert.equal(pref,null)
 console.log('Opening alert destination and unsubscribe OK')
} catch(e){console.log(e.message.slice(0,250),page.url(),(await page.locator('body').innerText()).slice(0,500));process.exitCode=1}finally{await browser.close()}
