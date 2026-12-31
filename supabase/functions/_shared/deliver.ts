import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { noticeRoute, resolveEvent, spanish, type EventName, type NoticeFacts, type Role } from './notificationEvents.ts'
import { email, push, sms, type Device, type Report, type Result } from './channels.ts'

type Job = {id:string; claim_id:string; channel:'email'|'sms'|'push'; type:string; role:Role; metadata:NoticeFacts; locale:string}
type Plan = {action:'stop'; status:string} | {action:'send'; to:unknown; title:string; body:string}

async function rpc<T>(db:SupabaseClient, name:string, args:Record<string,unknown> = {}):Promise<T> {
  const {data,error} = await db.rpc(name,args)
  if (error) throw new Error(`${name}: ${error.code ?? 'failed'}`)
  return data as T
}

/** PostgreSQL makes every decision (preferences, contact, quiet hours, a moved Session) in the last call before sending. */
async function deliver(db:SupabaseClient, job:Job):Promise<string> {
  const copy = (job.locale==='es' && spanish[job.type as EventName]) || resolveEvent(job.type,job.role)
  const plan = await rpc<Plan>(db,'prepare_notification_delivery',{p_id:job.id,p_claim:job.claim_id,p_title:copy?.title ?? 'New update',p_body:copy?.body ?? ''})
  if (plan.action!=='send') return plan.status
  const message = {id:job.id,title:plan.title,body:plan.body,route:noticeRoute(job.type,job.role,job.metadata) ?? '/'}
  let result:Result
  try {
    result = job.channel==='push' ? await push.send(plan.to as Device[],message)
      : await (job.channel==='email' ? email : sms).send(plan.to as string,message)
  } catch { result = {result:'failed',reason:'The message could not be prepared'} }
  return await rpc<string>(db,'finish_notification_delivery',{p_id:job.id,p_claim:job.claim_id,p_result:result.result,
    p_provider_id:result.id ?? null,p_reason:result.reason ?? null,p_opted_out:result.optedOut ?? false})
}

async function confirm(db:SupabaseClient) {
  const rows = await rpc<{id:string; channel:Job['channel']; provider_message_id:string}[]>(db,'claim_delivery_checks')
  const reports = await Promise.allSettled(rows.map(async row => {
    const report:Report|undefined = await {push,email,sms}[row.channel].check(row.provider_message_id)
    if (report) await rpc(db,'record_delivery_report',{p_id:row.id,p_provider_id:row.provider_message_id,p_result:report.result,p_reason:report.reason ?? null})
    return report?.result
  }))
  return reports.filter(r=>r.status==='fulfilled' && r.value==='delivered').length
}

/** Sends what is due, in batches, until the queue is empty or the time is up. Safe to run in several places at once. */
export async function drainNotifications(db:SupabaseClient, budgetMs = 45000) {
  const until = Date.now()+budgetMs, counts:Record<string,number> = {}
  while (Date.now()<until) {
    const jobs = await rpc<Job[]>(db,'claim_notification_deliveries')
    if (!jobs.length) break
    for (const done of await Promise.allSettled(jobs.map(job=>deliver(db,job)))) {
      const status = done.status==='fulfilled' ? done.value : 'interrupted'
      counts[status] = (counts[status] ?? 0)+1
    }
  }
  return {...counts,confirmed:await confirm(db)}
}
