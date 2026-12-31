export type Message = {id:string; title:string; body:string; route:string}
export type Device = {provider:'onesignal'|'apns'|'fcm'; platform:'ios'|'android'; token:string}
/** What a provider answered. `retry` is only for failures where nothing was sent, or where the provider ignores a repeat. */
export type Result = {result:'sent'|'retry'|'failed'|'skipped_unconfigured'; id?:string; reason?:string; optedOut?:boolean}
export type Report = {result:'delivered'|'failed'; reason?:string}
type Adapter<To> = {
  send(to:To, message:Message):Promise<Result>
  /** Asks the provider what became of a message it accepted. Undefined while it does not know. */
  check(providerId:string):Promise<Report|undefined>
}

const env = (name:string) => Deno.env.get(name)?.trim()
const unconfigured = (channel:string):Result => ({result:'skipped_unconfigured',reason:`${channel} is not set up`})
function link(route:string) {
  const base = env('PUBLIC_APP_URL')
  if (!base) return ''
  const url = new URL(base)
  return url.protocol==='https:' ? url.origin+route : ''
}
function escapeHtml(s:string) {
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
function clip(s:string, max:number) {
  const text = s.replace(/\s*\n\s*/g,' ').trim()
  return text.length>max ? text.slice(0,max-1).trimEnd()+'…' : text
}
type Answer = {status:number; body:Record<string,unknown>}
/** Undefined means no answer: the provider may or may not have the message. */
async function call(url:string, headers:Record<string,string>, body?:string|URLSearchParams):Promise<Answer|undefined> {
  try {
    const response = await fetch(url,{method:body===undefined?'GET':'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(10000)})
    return {status:response.status,body:await response.json().catch(()=>({})) as Record<string,unknown>}
  } catch { return }
}
const ok = (a:Answer) => a.status>=200 && a.status<300
/** For providers that take an idempotency key, so an unanswered request can safely go again. Reasons never carry addresses. */
function outcome(answer:Answer|undefined, id:unknown):Result {
  if (!answer) return {result:'retry',reason:'No answer from the provider'}
  if (ok(answer) && typeof id==='string' && id) return {result:'sent',id}
  if (answer.status===409 || answer.status===429 || answer.status>=500) return {result:'retry',reason:`Provider busy (${answer.status})`}
  return {result:'failed',reason:`Provider refused it (${answer.status})`}
}

export const email: Adapter<string> = {
  async send(to,m) {
    const key = env('RESEND_API_KEY'), from = env('NOTIFICATION_FROM')
    if (!key || !from) return unconfigured('Email')
    const url = link(m.route), settings = link('/settings?tab=notifications')
    const html = `<main style="max-width:520px;margin:auto;font:16px/1.55 system-ui;color:#142d46">
      <h2>${escapeHtml(m.title)}</h2><p>${escapeHtml(m.body).replaceAll('\n','<br>')}</p>
      ${url ? `<a style="display:inline-block;padding:12px 18px;background:#142d46;color:white;border-radius:8px" href="${escapeHtml(url)}">Open Deep Goal</a>` : ''}
      <p style="font-size:13px">Deep Goal · ${settings ? `<a href="${escapeHtml(settings)}">Change or stop these emails</a>` : 'Change or stop these emails in Settings'}</p></main>`
    const answer = await call('https://api.resend.com/emails',{
      Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':m.id,
    },JSON.stringify({from,to:[to],subject:m.title,html,text:[m.title,m.body,url,settings && `Change or stop these emails: ${settings}`].filter(Boolean).join('\n\n')}))
    return outcome(answer,answer?.body.id)
  },
  async check(id) {
    const answer = await call(`https://api.resend.com/emails/${encodeURIComponent(id)}`,{Authorization:'Bearer '+env('RESEND_API_KEY')})
    const state = answer && ok(answer) ? answer.body.last_event : undefined
    if (state==='delivered' || state==='opened' || state==='clicked' || state==='complained') return {result:'delivered'}
    if (state==='bounced' || state==='failed' || state==='suppressed') return {result:'failed',reason:'The email could not be delivered'}
  },
}

const twilio = () => {
  const sid=env('TWILIO_ACCOUNT_SID'), key=env('TWILIO_AUTH_TOKEN')
  if (sid && key) return {url:`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages`,headers:{Authorization:'Basic '+btoa(sid+':'+key)}}
}
export const sms: Adapter<string> = {
  async send(to,m) {
    const account=twilio(), from=env('TWILIO_FROM')
    if (!account || !from) return unconfigured('Text messaging')
    const answer = await call(account.url+'.json',account.headers,
      new URLSearchParams({From:from,To:to,Body:`Deep Goal: ${clip(m.title,80)}. ${clip(m.body,240)} ${link(m.route)} Reply STOP to opt out.`.replace(/ {2,}/g,' ')}))
    // Twilio has no idempotency key. Only a clear "not accepted" may go again.
    if (!answer) return {result:'failed',reason:'No answer from the provider. Not sent again, to avoid a repeat.'}
    const {sid,code,error_code:error} = answer.body
    if (ok(answer) && typeof sid==='string' && !error) return {result:'sent',id:sid}
    if (code===21610 || error===21610) return {result:'failed',reason:'They replied STOP',optedOut:true}
    if (answer.status===429 || answer.status===503) return {result:'retry',reason:`Provider busy (${answer.status})`}
    return {result:'failed',reason:`Provider refused it (${answer.status})`}
  },
  async check(id) {
    const account=twilio()
    const answer = account && await call(`${account.url}/${encodeURIComponent(id)}.json`,account.headers)
    const state = answer && ok(answer) ? answer.body.status : undefined
    if (state==='delivered' || state==='read') return {result:'delivered'}
    if (state==='undelivered' || state==='failed') return {result:'failed',reason:'The text could not be delivered'}
  },
}

export const oneSignal: Adapter<Device[]> = {
  async send(devices,m) {
    const app=env('ONESIGNAL_APP_ID'), key=env('ONESIGNAL_REST_KEY')
    if (!app || !key) return unconfigured('Push')
    const answer=await call('https://onesignal.com/api/v1/notifications',{
      Authorization:'Basic '+key,'Content-Type':'application/json',
    },JSON.stringify({app_id:app,include_player_ids:devices.map(d=>d.token),
      headings:{en:clip(m.title,65)},contents:{en:clip(m.body,178)},data:{deep_link:m.route},idempotency_key:m.id}))
    const result = outcome(answer,answer?.body.id)
    // A 200 without an id means that no phone is subscribed any more.
    return result.result==='failed' && answer && ok(answer) ? {result:'failed',reason:'No phone accepts notifications'} : result
  },
  async check(id) {
    const app=env('ONESIGNAL_APP_ID') ?? ''
    const answer=await call(`https://onesignal.com/api/v1/notifications/${encodeURIComponent(id)}?app_id=${encodeURIComponent(app)}`,{Authorization:'Basic '+env('ONESIGNAL_REST_KEY')})
    // "successful" only means Apple or Google took it. "received" is a phone confirming it.
    if (answer && ok(answer) && Number(answer.body.received)>0) return {result:'delivered'}
  },
}
/** Only OneSignal sends today. FCM or APNs can be added by provider name. */
export const pushProviders: Partial<Record<Device['provider'],Adapter<Device[]>>> = {onesignal:oneSignal}
export const push: Adapter<Device[]> = {
  async send(devices,m) {
    for (const [provider,adapter] of Object.entries(pushProviders)) {
      const mine = devices.filter(d=>d.provider===provider)
      if (mine.length) return adapter.send(mine,m)
    }
    return unconfigured('Push')
  },
  check:id=>oneSignal.check(id),
}
