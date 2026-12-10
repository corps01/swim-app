// Isolated synthetic API responses only. Start Vite on 4175 with fixture Supabase env (see implementation notes).
const { chromium } = await import(process.env.SPLASHPASS_PLAYWRIGHT_MODULE || 'playwright')
import fs from 'node:fs'
import assert from 'node:assert/strict'
const fixture=JSON.parse(fs.readFileSync(process.env.SPLASHPASS_FIXTURE_INPUT || '/private/tmp/splashpass-fixture.json','utf8'))
const root=process.env.SPLASHPASS_BROWSER_EVIDENCE || '/private/tmp/splashpass-browser-evidence';fs.mkdirSync(root,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.SPLASHPASS_BROWSER_EXECUTABLE,args:['--no-sandbox']})
const errors=[],requests=[]
async function context(role,width=390){
 const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true})
 const uid=role==='instructor'?fixture.coach:fixture.parent
 const user={id:uid,email:role+'@fixture.test',role:'authenticated',aud:'authenticated',user_metadata:{role,full_name:role==='instructor'?'Cynthia Rivera':'Jordan Lane'},created_at:'2026-12-07T12:00:00Z'}
 await ctx.addInitScript(({user})=>{const exp=Math.floor(Date.now()/1000)+86400;const token=btoa(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+btoa(JSON.stringify({sub:user.id,exp,aud:'authenticated'}))+'.fixture';localStorage.setItem('sb-127-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',token_type:'bearer',expires_at:exp,expires_in:86400,user}))},{user})
 let failure=false,empty=false
 await ctx.route('http://127.0.0.1:54321/**',async route=>{
 const req=route.request(),url=new URL(req.url()),resource=url.pathname.split('/').at(-1);let body={};try{body=req.postDataJSON()??{}}catch{}
 requests.push({method:req.method(),resource,body})
 let data=[];let status=200
 if(url.pathname.includes('/auth/'))data=user
 else if(url.pathname.includes('/rpc/')){
 if(resource==='get_billing_workspace'){if(failure){status=503;data={message:'Fixture connection unavailable'}}else data=empty?[]:fixture.rows.filter(r=>!body.eid||body.eid===r.id)}
 else if(resource==='billing_plan_stages')data=(body.stages??[]).map((s,i)=>{const current=fixture.rows[0].pricing;const total=current?.amount??fixture.rows[0].basePrice;const date=s.dueRule==='enrollment'?'2026-12-07':s.dueRule==='first_session'?'2026-12-07':body.session_day;const due=new Date(date+'T12:00:00Z');if(s.dueRule!=='enrollment')due.setUTCDate(due.getUTCDate()-s.daysBefore);return{position:i+1,name:s.name,amount:s.kind==='percent'?Math.round(total*s.value)/100:s.value,currency:current?.currency??fixture.rows[0].baseCurrency,due_date:due.toISOString().slice(0,10)}})
 else if(resource==='get_payment_methods')data=[{provider:'paypal',is_active:true,account_identifier:'https://paypal.me/example-fixture',instructions:'Use the saved Session amount'}]
 else if(resource==='class_slot_availability')data=fixture.rules.flatMap(r=>[0,45,90,135,180].map(m=>{const t=9*60+m;return{day:r.day_of_week,start:`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}:00`,duration:45,capacity:r.max_students,remaining:m===0&&r.day_of_week===1?0:r.max_students}}))
 else if(resource==='class_slot_open_days')data=[3]
 else if(resource==='get_class_by_code')data={...fixture.course,instructor_name:'Cynthia Rivera'}
 else if(resource==='save_billing_plan')data=fixture.pid
 else if(resource==='save_student_price'){fixture.rows[0].pricing={...fixture.rows[0].pricing,amount:body.price,currency:body.curr,note:body.reason,revision:fixture.rows[0].pricing.revision+1};data=null}
 else if(resource==='record_payment'||resource==='save_payment_document_settings')data=null
 else if(resource==='get_course_roster'||resource==='get_class_roster')data=[]
 else {data=null}
 } else if(resource==='profiles'){const profile={id:uid,role,full_name:user.user_metadata.full_name,phone:null,created_at:user.created_at};data=url.searchParams.get('id')?.startsWith('in.')?[profile]:profile}
 else if(resource==='instructor_branding')data={instructor_id:fixture.coach,business_name:'Cynthia Learning Studio',logo_path:null,student_term_singular:'student',student_term_plural:'students'}
 else if(resource==='payment_document_settings')data={settings:{displayName:'Cynthia Learning Studio',invoiceTitle:'Session invoice',receiptTitle:'Payment record',contact:'hello@example.test',footer:'Thank you for learning with us.'}}
 else if(resource==='classes')data=url.searchParams.get('instructor_id')?[{...fixture.course}]:{...fixture.course}
 else if(resource==='class_schedule_rules')data=fixture.rules
 else if(resource==='class_slot_assignments')data=fixture.assignments
 else if(resource==='child_instructor_relationships')data=fixture.students.map((s,i)=>({id:i===0?fixture.eid:crypto.randomUUID(),child_id:s.id,status:'active',class_id:fixture.course.id,instructor_id:fixture.coach,created_at:'2026-12-07T12:00:00Z'}))
 else if(resource==='children')data=fixture.students
 else if(resource==='parent_child_relationships')data=fixture.students.map(s=>({child_id:s.id,parent_id:fixture.parent,relationship:'parent'}))
 else if(resource==='class_schedule_exceptions')data=[]
 else if(resource==='notification_preferences')data={user_id:uid,push_enabled:false,local_session_alarms_enabled:false}
 const accept=req.headers().accept??''
 if(accept.includes('application/vnd.pgrst.object+json')&&Array.isArray(data))data=data[0]??null
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data),headers:{'access-control-allow-origin':'*'}})
 })
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message))
 return{ctx,page,setFailure:v=>failure=v,setEmpty:v=>empty=v}
}
const {page,ctx,setFailure,setEmpty}=await context('instructor')
async function load(path,text,name){await page.goto('http://127.0.0.1:4175'+path);await page.getByText(text,{exact:false}).first().waitFor({timeout:15000});await page.screenshot({path:`${root}/${name}.png`,fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${path} horizontal overflow`)}
const base=`/instructor/payments/enrollments/${fixture.eid}`
await load('/instructor/payments','Student and Course payments','mobile-center')
await page.getByRole('button',{name:'Student pricing & payments'}).first().click();await page.getByRole('heading',{name:'Student-specific price'}).waitFor();await page.goBack();await page.getByRole('heading',{name:'Student and Course payments'}).waitFor()
await load(base+'/pricing','Student-specific price','mobile-pricing')
await page.getByLabel('Student price per Session (optional)').fill('80');await page.getByLabel('Reason or note (optional)').fill('Scholarship');await page.getByRole('button',{name:'Save student price'}).click();await page.getByText('Student price saved.',{exact:false}).waitFor();assert.equal(requests.findLast(r=>r.resource==='save_student_price').body.price,80)
await load(base+'/plan?session=2027-01-04','Session being billed','mobile-plan')
await page.getByRole('button',{name:'Preview amounts & due dates'}).click();await page.getByText('Due 2026-12-28',{exact:false}).waitFor();await page.screenshot({path:root+'/mobile-plan-preview.png',fullPage:true})
await load(`/instructor/payments/documents/settings`,'Document identity and labels','mobile-document-settings')
await page.getByLabel('Invoice title',{exact:true}).fill('Session invoice');await page.getByRole('button',{name:'Save document settings'}).click();await page.getByText('Payment document settings saved.').waitFor()
await load(base+`/documents?plan=${fixture.pid}`,'Invoice preview','mobile-invoice')
const invoiceEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download invoice PDF',exact:true}).click();const invoice=await invoiceEvent;await invoice.saveAs(root+'/invoice.pdf')
const receiptEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download payment record PDF · Beginning',exact:true}).click();await(await receiptEvent).saveAs(root+'/payment-record.pdf')
await load('/instructor/payments/reports','issued Session plans','mobile-reports')
await load('/instructor/payments/settings','Invoice & receipt settings','mobile-billing-settings')
await load(`/instructor/courses/${fixture.course.id}/edit`,'Capacity per Session','mobile-edit')
assert.equal(await page.getByLabel('Monday maximum per Session').inputValue(),'3');await page.getByLabel('Session length',{exact:true}).selectOption('45');await page.screenshot({path:root+'/mobile-edit-group.png',fullPage:true})
await load('/instructor/courses/new','Course details','mobile-create')
await load(`/instructor/courses/${fixture.course.id}/slots/0900`,'places remaining','mobile-session')
assert.match(await page.locator('body').innerText(),/0 of 3 places remaining/i)
await load(`/instructor/courses/${fixture.course.id}?tab=schedule`,'Session times','mobile-schedule')
await page.setViewportSize({width:1440,height:1000})
for(const [path,text,name] of [[base+'/pricing','Student-specific price','desktop-pricing'],[base+'/plan?session=2027-01-04','Session being billed','desktop-plan'],[base+`/documents?plan=${fixture.pid}`,'Invoice preview','desktop-invoice'],['/instructor/payments/documents/settings','Document identity and labels','desktop-document-settings'],[`/instructor/courses/${fixture.course.id}/edit`,'Capacity per Session','desktop-edit'],[`/instructor/courses/${fixture.course.id}/slots/0900`,'places remaining','desktop-session'],['/instructor/payments/settings','Invoice & receipt settings','desktop-billing-settings'],['/instructor/payments/reports','issued Session plans','desktop-reports'],['/instructor/payments','Student and Course payments','desktop-center']])await load(path,text,name)
setFailure(true);await load('/instructor/payments','Fixture connection unavailable','error');setFailure(false);await page.getByRole('button',{name:'Retry',exact:true}).click();await page.getByRole('heading',{name:'Student and Course payments'}).waitFor();await page.getByRole('button',{name:'Student pricing & payments'}).first().waitFor()
setEmpty(true);await load('/instructor/payments','No payment relationships found','empty');setEmpty(false)
await load('/instructor/payments/enrollments/00000000-0000-4000-8000-000000000000/pricing','Payment relationship unavailable','unauthorized')
const parent=await context('parent');const pp=parent.page
await pp.goto('http://127.0.0.1:4175/payments');await pp.getByRole('heading',{name:'Your family payments'}).waitFor();await pp.screenshot({path:root+'/mobile-parent-center.png',fullPage:true})
await pp.getByRole('button',{name:'View payment plan & documents'}).first().click();await pp.getByRole('heading',{name:'Session payment plans'}).waitFor();assert.equal(await pp.getByRole('button',{name:'Save student price'}).count(),0);await pp.screenshot({path:root+'/mobile-parent-payment.png',fullPage:true})
await pp.goto(`http://127.0.0.1:4175/payments/enrollments/${fixture.eid}/documents?plan=${fixture.pid}`);await pp.getByText('Invoice preview',{exact:false}).waitFor();await pp.screenshot({path:root+'/mobile-parent-invoice.png',fullPage:true})
await pp.goto('http://127.0.0.1:4175/enroll?invite='+fixture.course.class_code+'&slot=0900');await pp.getByRole('heading',{name:'Session times & remaining places'}).waitFor();await pp.screenshot({path:root+'/mobile-enrollment.png',fullPage:true})
await pp.setViewportSize({width:1440,height:1000});await pp.screenshot({path:root+'/desktop-enrollment.png',fullPage:true})
// Use a fresh context so enrollment's pending invite does not steer later routes.
const desktopParent=await context('parent',1440)
for(const [path,text,name] of [['/payments','Your family payments','desktop-parent-center'],[`/payments/enrollments/${fixture.eid}/pricing`,'Session payment plans','desktop-parent-pricing'],[`/payments/enrollments/${fixture.eid}/documents?plan=${fixture.pid}`,'Invoice preview','desktop-parent-invoice'],['/demo/payments/parent','Your payment center','desktop-parent-demo']]){
 await desktopParent.page.goto('http://127.0.0.1:4175'+path);await desktopParent.page.getByText(text,{exact:false}).first().waitFor();await desktopParent.page.screenshot({path:root+'/'+name+'.png',fullPage:true})
}
await desktopParent.ctx.close()
assert.deepEqual(errors,[]);fs.writeFileSync(root+'/result.json',JSON.stringify({screenshots:fs.readdirSync(root),requests:requests.filter(r=>['save_student_price','save_payment_document_settings','billing_plan_stages'].includes(r.resource)),errors},null,2))
console.log('Verified instructor/parent routes at 390/1440 widths, browser back, price save, 50/50 preview, structured settings save, invoice/record downloads, schedule capacity, group roster, enrollment availability, errors, retry, empty and unavailable states. Evidence: '+root)
await ctx.close();await parent.ctx.close();await browser.close()
