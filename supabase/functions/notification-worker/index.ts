import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { resolveEvent } from '../_shared/notificationEvents.ts'
import { email, sms, e164, quietNow, PushChannelAdapter } from './channels.ts'

type Job = {id:string; notification_id:string; channel:'email'|'sms'|'push'}
const push = new PushChannelAdapter()

async function deliver(db:SupabaseClient, job:Job) {
  const {data:n}=await db.from('notifications').select('user_id,type,role,category')
    .eq('id',job.notification_id).single().throwOnError()
  if (!n) return 'failed'
  const spec=resolveEvent(n.type,n.role)
  if (!spec) return 'skipped_policy'
  const {title,body,route,category,severity}=spec
  if (!n.category) {
    await db.from('notifications').update({route,category,severity})
      .eq('id',job.notification_id).is('category',null).throwOnError()
  }
  if (!spec.channels.includes(job.channel)) return 'skipped_policy'
  const {data:p}=await db.from('notification_preferences').select('*').eq('user_id',n.user_id)
    .maybeSingle().throwOnError()
  const message={id:job.id,title,body,route}
  if (job.channel==='push') {
    if (!p?.push_notifications_enabled) return 'disabled_by_user'
    const {data}=await db.from('notification_devices').select('platform,provider,token')
      .eq('user_id',n.user_id).throwOnError()
    return push.send(data ?? [],message)
  }
  if (!p?.[job.channel+'_enabled']) return 'disabled_by_user'
  const {data:{user},error}=await db.auth.admin.getUserById(n.user_id)
  if (error) return error.status===404 ? 'skipped_no_contact' : 'failed'
  if (job.channel==='email') {
    if (!user?.email_confirmed_at || !user.email) return 'skipped_no_contact'
    return email.send(user.email,message)
  }
  const number=e164(user?.phone)
  if (!user?.phone_confirmed_at || !number || number!==p.sms_phone) return 'skipped_no_contact'
  if (!p.sms_timezone || p.quiet_start===p.quiet_end) return 'skipped_policy'
  if (quietNow(p.sms_timezone,p.quiet_start,p.quiet_end)) {
    // Don't send stale reminders after quiet hours.
    return 'skipped_policy'
  }
  return sms.send(number,message)
}

async function processJob(db:SupabaseClient, job:Job) {
  let status:string
  try {
    status=await deliver(db,job)
  } catch {
    status='failed'
  }
  await db.from('notification_deliveries').update({status,updated_at:new Date().toISOString()})
    .eq('id',job.id).eq('status','sending').throwOnError()
  return status
}

Deno.serve(async req=>{
  const secret=Deno.env.get('NOTIFICATION_WORKER_SECRET')
  if (req.method!=='POST' || !secret || req.headers.get('x-worker-secret')!==secret)
    return new Response(null,{status:403})
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {auth:{persistSession:false,autoRefreshToken:false}})
  const {data,error}=await db.rpc('claim_notification_deliveries')
  if (error) return new Response(null,{status:503})
  const results=await Promise.allSettled((data as Job[]).map(job=>processJob(db,job)))
  const failed=results.filter(r=>r.status==='rejected'||r.value==='failed').length
  return Response.json({claimed:results.length,failed})
})
