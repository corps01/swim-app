// Run against the isolated Vite build documented in docs/INSTRUCTOR_WAITLIST.md.
// All browser requests are intercepted, including third-party resources.
import {createRequire} from 'node:module'
const {chromium} = createRequire(import.meta.url)('playwright-core')
const dist = process.env.WAITLIST_FIXTURE_DIST
assert(dist, 'Set WAITLIST_FIXTURE_DIST to the fixture build directory')
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser=await chromium.launch({executablePath:process.env.SPLASHPASS_BROWSER_EXECUTABLE,headless:true})
const root='https://fixture.invalid'
let page
async function visit(role,width,path){
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'})
 const uid=role==='parent'?parent:teacher
 const user={id:uid,email:role+'@fixture.invalid',role:'authenticated',aud:'authenticated',user_metadata:{role,full_name:'Demo '+role},created_at:new Date().toISOString()}
 if(role)await ctx.addInitScript(({user})=>{const exp=Math.floor(Date.now()/1000)+86400;const token=btoa(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+btoa(JSON.stringify({sub:user.id,exp,aud:'authenticated'}))+'.fixture';localStorage.setItem('sb-127-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',token_type:'bearer',expires_at:exp,expires_in:86400,user}))},{user})
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin===root) {
   const file=dist+url.pathname
   return route.fulfill({path:fs.existsSync(file)&&fs.statSync(file).isFile()?file:dist+'/index.html'})
  }
  if(url.origin!=='http://127.0.0.1:54321')return route.abort()
  return route.fulfill({response:await route.fetch({url:'http://127.0.0.1:54329'+url.pathname+url.search})})
 })
 page=await ctx.newPage()
 page.setDefaultTimeout(6000)
 await page.clock.setFixedTime(new Date('2026-12-17T15:00:00Z'))
 await page.goto(root+path)
}
const teacher='11111111-1111-4111-8111-111111111111'
const {server}=await import('./calendar-fixture.mjs')
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const shown=text=>page.getByText(text,{exact:true}).first().waitFor()
try{
 await visit('instructor',390,'/instructor?date=2026-12-21&view=day')
 await button('Change').click()
 assert.equal(await page.getByLabel('New start').inputValue(),'09:00')
 assert.equal(await page.getByLabel('New end').inputValue(),'11:00')
 await page.getByLabel('New start').fill('08:00')
 await page.getByLabel('New end').fill('10:00')
 await button('Save change').click()
 await button(/Open roster for Foundations, 8:00/).waitFor()
 await page.reload()
 await button(/Open roster for Foundations, 8:00/).waitFor()
 await button(/Assign student to Confidence group/).click()
 await page.getByLabel('Enrolled student').selectOption({label:'Zoe Grant'})
 await button('Assign weekly time').click()
 await shown('Recurring weekly assignment saved.')
 await button(/Open roster/).click()
 await page.getByRole('group',{name:'Attendance for Zoe Grant'}).getByRole('button',{name:/Present/}).click()
 await shown(/Attendance saved for/)
 await page.reload()
 await button(/Marked present/).waitFor()
 await page.getByRole('group',{name:'Attendance for Zoe Grant'}).getByRole('button',{name:/Absent/}).click()
 await button(/Marked absent/).waitFor()
 await button('Clear attendance for Zoe Grant').click()
 await shown(/No attendance recorded/)
 await page.reload()
 await shown(/No attendance recorded/)
 await page.setViewportSize({width:1280,height:900})
 const deck=root+'/instructor/deck/'
 await page.goto(deck+'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb?date=2026-12-11&slot=1000')
 await page.getByRole('group',{name:'Attendance for Mia Patel'}).waitFor()
 assert.equal(await page.getByRole('group',{name:/Attendance for/}).count(),2)
 await page.goto(deck+'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa?date=2026-12-10')
 await shown(/cancelled or no longer scheduled/)
 assert.equal(await button('Present').count(),0)
 console.log('Verified full window, weekly assignment, exact roster, attendance save/reload/clear, shifted and cancelled rosters')
}catch(e){console.error(page.url(),(await page.locator('body').innerText()).slice(-850));throw e}
finally{await browser.close();server.close()}
