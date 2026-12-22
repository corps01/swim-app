// Synthetic browser fixture API. Bind only to loopback; never uses live Supabase or sends messages.
// Run: node scripts/verification/calendar-fixture.mjs
// Only synthetic accounts calendar@fixture.test and parent@fixture.test are accepted.
// Then: SUPABASE_URL=http://127.0.0.1:54329 SUPABASE_ANON_KEY=sb_publishable_calendar_fixture ONESIGNAL_APP_ID= npm run dev -- --port 4176 --host 127.0.0.1
import http from 'node:http'
import fs from 'node:fs'
// Optional isolated billing documents; never point this at customer records.
const billingFixture=process.env.SPLASHPASS_BILLING_FIXTURE?JSON.parse(fs.readFileSync(process.env.SPLASHPASS_BILLING_FIXTURE,'utf8')):null
const instructor='11111111-1111-4111-8111-111111111111',parent='22222222-2222-4222-8222-222222222222'
const cid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',cid2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',cid3='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const id=n=>`cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12,'0')}`
const user={id:instructor,email:'calendar@fixture.test',role:'authenticated',aud:'authenticated',user_metadata:{role:'instructor',full_name:'Cynthia Rivera'},created_at:'2026-12-01T12:00:00Z'}
const course={id:cid,instructor_id:instructor,name:'Foundations',location:'Studio A',timezone:'America/Chicago',class_code:'ABC123',max_capacity:15,slot_interval_minutes:30,price:25,currency:'USD',created_at:'2026-12-01T12:00:00Z'}
const classes=[course,{...course,id:cid2,name:'Confidence group',location:'Studio B',class_code:'DEF456',slot_interval_minutes:45},{...course,id:cid3,name:'Evening practice',location:'Studio A',class_code:'GHI789'}]
const rules=classes.flatMap((c,i)=>[1,2,3,4,5].map(day=>({id:id(10+i*10+day),class_id:c.id,day_of_week:day,start_time:i===2?'18:00:00':i?'09:30:00':'09:00:00',end_time:i===2?'19:00:00':'11:00:00',effective_from:'2026-12-01',effective_until:'2027-03-31',max_students:i===2?2:i?4:1,location_detail:null})))
const children=['Ava Lane','Leo Chen','Mia Patel','Noah Reed','Zoe Grant','Eli Brooks'].map((name,i)=>({id:id(100+i),first_name:name.split(' ')[0],last_name:name.split(' ')[1],date_of_birth:'2020-05-09',notes:i===1?'Review health check before participation.':''}))
const links=children.map((child,i)=>({id:id(200+i),class_id:i<2?cid:i===5?cid3:cid2,child_id:child.id,instructor_id:instructor,status:'active',created_at:'2026-12-01T12:00:00Z'}))
let assignments=links.filter((_,i)=>i!==4).flatMap((link,i)=>[1,2,3,4,5].map(day=>({class_id:link.class_id,child_id:link.child_id,day_of_week:day,slot_start_time:link.class_id===cid3?'18:00:00':i===0?'09:00:00':'09:30:00'})))
links.forEach(link=>{link.classes=classes.find(c=>c.id===link.class_id)})
const buds=id(300),waiver=id(301),question=id(302),submission=id(303)
const classForms=classes.flatMap(c=>[{class_id:c.id,template_id:buds,is_mandatory_for_enrollment:true,form_templates:{id:buds,title:'Daily BUDS',is_active:true,form_template_questions:[{question_id:question}]}},{class_id:c.id,template_id:waiver,is_mandatory_for_enrollment:true,form_templates:{id:waiver,title:'Participation waiver',is_active:true,form_template_questions:[]}}])
const submissions=[...links.filter((_,i)=>i!==2).map((link,i)=>({id:id(400+i),child_id:link.child_id,class_id:link.class_id,template_id:waiver,session_date:null,signed_at:'2026-12-01T12:00:00Z',answers_json:[],signed_by:parent})),{id:submission,child_id:children[1].id,class_id:cid,template_id:buds,session_date:'2026-12-09',signed_at:'2026-12-09T12:00:00Z',answers_json:[{question_text:'Fever since the last session?',input_type:'yes_no',answer:'Yes'}],signed_by:parent}]
const control={calendarError:false,agendaError:false,reminderError:false,delay:0,empty:false,studentsEmpty:false,studentsError:false,billingMalformed:false,receiptError:false}
const requests=[]
const rows={classes,class_schedule_rules:rules,class_schedule_exceptions:[{id:id(500),class_id:cid,exception_date:'2026-12-10',is_cancelled:true,note:'Location closed'},{id:id(501),class_id:cid2,exception_date:'2026-12-11',is_cancelled:false,override_start_time:'10:00:00',override_end_time:'11:30:00',note:'Later start'}],children,child_instructor_relationships:links,parent_child_relationships:children.map(c=>({parent_id:parent,child_id:c.id})),class_forms:classForms,form_submissions:submissions,question_bank:[{id:question,category:'isr_buds',question_text:'Fever since the last session?',bank_order:1}],form_template_questions:[{template_id:buds,question_id:question,question_bank:{category:'isr_buds'}}],form_templates:[{id:buds,title:'Daily BUDS'},{id:waiver,title:'Participation waiver'}],profiles:[{id:instructor,role:'instructor',full_name:'Cynthia Rivera',created_at:user.created_at},{id:parent,role:'parent',full_name:'Jordan Lane',created_at:user.created_at}],instructor_branding:[{instructor_id:instructor,business_name:'Cynthia Learning Studio',logo_path:null,student_term_singular:'student',student_term_plural:'students'}]}
function filter(data,url){return data.filter(row=>[...url.searchParams].every(([key,v])=>{if(['select','order','offset','limit','or'].includes(key))return true;const [op,...rest]=v.split('.'),value=rest.join('.');if(op==='eq')return String(row[key])===value;if(op==='in')return value.slice(1,-1).split(',').includes(String(row[key]));if(op==='gte')return row[key]>=value;if(op==='lte')return row[key]<=value;if(op==='is')return value==='null'?row[key]==null:true;return true})).slice(Number(url.searchParams.get('offset')??0),Number(url.searchParams.get('offset')??0)+Number(url.searchParams.get('limit')??10000))}
const attendance=[]
export const server=http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,DELETE,OPTIONS');res.setHeader('Content-Type','application/json')
 if(req.method==='OPTIONS'){res.end('{}');return}
 const url=new URL(req.url,'http://127.0.0.1:54329'),resource=url.pathname.split('/').at(-1)
 let raw='';for await(const part of req)raw+=part;let body={};try{body=JSON.parse(raw||'{}')}catch{}
 if(resource==='__control'){Object.assign(control,body);res.end(JSON.stringify(control));return}
 if(resource==='__evidence'){res.end(JSON.stringify({control,requests,assignments}));return}
 if(url.pathname.startsWith('/storage/v1/object/')){const path=url.pathname.split('/payment-receipts/')[1],file=billingFixture?.files?.[path];if(control.receiptError||!file){res.statusCode=control.receiptError?503:404;res.end(JSON.stringify({message:'Receipt unavailable in isolated fixture'}));return}res.setHeader('Content-Type',file.type);res.end(Buffer.from(file.base64,'base64'));return}
 requests.push({resource,method:req.method,body:url.pathname.includes('/auth/')?{redacted:true}:body})
 let data=[],error=false
 if(url.pathname.includes('/auth/')) {
  if(resource==='token'&&!['calendar@fixture.test','parent@fixture.test'].includes(String(body.email??''))){res.statusCode=400;res.end(JSON.stringify({error:'invalid_credentials',error_description:'This is a synthetic preview. Use the normal app server to sign in with a real account.'}));return}
  if(resource==='token'){const loginUser=String(body.email??'').startsWith('parent')?{...user,id:parent,email:'parent@fixture.test',user_metadata:{role:'parent',full_name:'Jordan Lane'}}:user;const exp=Math.floor(Date.now()/1000)+86400;data={access_token:`eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({sub:loginUser.id,exp,role:'authenticated'})).toString('base64url')}.fixture`,refresh_token:'fixture',expires_in:86400,expires_at:exp,token_type:'bearer',user:loginUser}}
  else {let subject=instructor;try{subject=JSON.parse(Buffer.from((req.headers.authorization??'').split('.')[1]??'','base64url').toString()).sub}catch{}data=subject===parent?{...user,id:parent,email:'parent@fixture.test',user_metadata:{role:'parent',full_name:'Jordan Lane'}}:user}
 } else if(url.pathname.includes('/rpc/')) {
  if(resource==='get_instructor_agenda'){
   if(control.agendaError)error=true
   const date=body.p_date;const day=new Date(date+'T12:00:00Z').getUTCDay()||7
   data={date,sessions:rules.filter(r=>r.day_of_week===day&&date>=r.effective_from&&date<=r.effective_until&&!rows.class_schedule_exceptions.some(e=>e.class_id===r.class_id&&e.exception_date===date&&e.is_cancelled)).map(r=>{
    const c=classes.find(c=>c.id===r.class_id),exception=rows.class_schedule_exceptions.find(e=>e.class_id===c.id&&e.exception_date===date)
    const shift=exception?.override_start_time==='10:00:00'?30:0
    return {schedule_rule_id:r.id,class_id:c.id,class_name:c.name,class_code:c.class_code,timezone:c.timezone,location:c.location,start_time:exception?.override_start_time??r.start_time,end_time:exception?.override_end_time??r.end_time,slot_interval_minutes:c.slot_interval_minutes,swimmers:links.filter(l=>l.class_id===c.id).map(l=>{const child=children.find(s=>s.id===l.child_id),a=assignments.find(a=>a.class_id===l.class_id&&a.child_id===l.child_id&&a.day_of_week===day);let time=a?.slot_start_time??null;if(time&&shift){const [h,m]=time.split(':').map(Number),t=h*60+m+shift;time=`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}:00`}return{child_id:child.id,first_name:child.first_name,last_name:child.last_name,enrollment_status:'active',slot_start_time:time}})}
   })}
  } else if(resource==='get_instructor_reminder_status'){
   error=control.reminderError
   data=body.p_date==='2026-12-09'?[{course_id:cid,child_id:children[0].id,session_date:body.p_date,pending_count:0,sent_count:0,failed_count:1,last_attempt_at:'2026-12-09T12:00:00Z'},{course_id:cid2,child_id:children[2].id,session_date:body.p_date,pending_count:0,sent_count:1,failed_count:0,last_attempt_at:'2026-12-09T12:00:00Z'}]:[]
  } else if(resource==='get_billing_workspace')data=control.billingMalformed?null:(billingFixture?.rows??links.map(link=>{const c=classes.find(c=>c.id===link.class_id),child=children.find(s=>s.id===link.child_id);return{enrollmentStatus:'active',id:link.id,childId:link.child_id,studentName:child.first_name+' '+child.last_name,courseId:c.id,courseName:c.name,instructorId:instructor,timezone:c.timezone,enrolledAt:user.created_at,basePrice:25,baseCurrency:'USD',pricing:null,plans:[],history:[]}})).filter(row=>!body.eid||body.eid===row.id)
  else if(resource==='get_class_by_code')data={...classes.find(c=>c.class_code===(body.p_code??body.p_class_code)),instructor_name:'Cynthia Rivera'}
  else if(resource==='get_payment_methods')data=[]
  else if(resource==='class_slot_availability')data=rules.filter(rule=>classes.find(c=>c.id===rule.class_id)?.class_code===body.p_class_code).flatMap(rule=>{const c=classes.find(c=>c.id===rule.class_id),minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5)),result=[];for(let t=minutes(rule.start_time);t+c.slot_interval_minutes<=minutes(rule.end_time);t+=c.slot_interval_minutes){const start=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');result.push({day:rule.day_of_week,start:start+':00',duration:c.slot_interval_minutes,capacity:rule.max_students,remaining:rule.max_students-assignments.filter(a=>a.class_id===c.id&&a.day_of_week===rule.day_of_week&&a.slot_start_time===start+':00').length})}return result})
  else if(resource==='class_slot_open_days')data=[1,2,3,4,5]
  else if(resource==='enroll_with_slot'){const c=classes.find(c=>c.class_code===body.p_class_code),child=children.find(c=>c.id===body.p_child_id)??children[0];data={childId:child.id,classId:c.id,classLabel:c.name,instructorId:instructor,instructorName:'Cynthia Rivera',scheduleDetails:'Weekdays, 6:00–7:00 PM',childName:child.first_name+' '+child.last_name,claimedDays:body.p_days??[1,2,3,4,5]}}
  else if(resource==='assign_class_slot'){
   assignments=assignments.filter(a=>!(a.class_id===body.p_class_id&&a.child_id===body.p_child_id&&a.day_of_week===body.p_day_of_week));if(body.p_slot_start)assignments.push({class_id:body.p_class_id,child_id:body.p_child_id,day_of_week:body.p_day_of_week,slot_start_time:body.p_slot_start});data=null
  } else data=null
 } else if(resource==='class_schedule_exceptions' && req.method==='POST'){
  rows.class_schedule_exceptions=rows.class_schedule_exceptions.filter(row=>row.class_id!==body.class_id||row.exception_date!==body.exception_date)
  rows.class_schedule_exceptions.push(body)
 } else if(resource==='attendance_logs'){
  if(req.method==='POST'){
   const prior=attendance.find(row=>row.child_id===body.child_id&&row.class_id===body.class_id&&row.session_date===body.session_date)
   if(prior)Object.assign(prior,body)
   else attendance.push(body)
  }else if(req.method==='DELETE'){
   for(const row of filter(attendance,url))attendance.splice(attendance.indexOf(row),1)
  }else data=filter(attendance,url)
 } else if(resource==='class_slot_assignments')data=filter(assignments,url)
 else if(resource==='notification_preferences')data={user_id:instructor,push_notifications_enabled:false,local_session_alarms_enabled:false}
 else if(rows[resource]){
  error=(control.calendarError&&resource==='class_schedule_rules')||(control.studentsError&&resource==='children')
  data=(control.empty&&resource==='classes')||(control.studentsEmpty&&['parent_child_relationships','child_instructor_relationships','children'].includes(resource))?[]:filter(rows[resource],url)
 }
 if(control.delay&&(resource==='get_instructor_agenda'||resource==='class_schedule_rules'))await new Promise(r=>setTimeout(r,control.delay))
 if((req.headers.accept??'').includes('application/vnd.pgrst.object+json')&&Array.isArray(data))data=data[0]??null
 if(error){res.statusCode=503;data={message:'Fixture connection unavailable'}}
 res.end(JSON.stringify(data))
}).listen(54329,'127.0.0.1',()=>console.log('Synthetic calendar API: http://127.0.0.1:54329'))
