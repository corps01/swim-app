export type Message = {id:string; title:string; body:string; route:string}
export type Device = {provider:'onesignal'|'apns'|'fcm'; platform:'ios'|'android'; token:string}
type Result = 'sent'|'skipped_unconfigured'|'skipped_no_token'
export interface EmailProvider { send(to:string, message:Message):Promise<Result> }
export interface SmsProvider { send(to:string, message:Message):Promise<Result> }
export interface PushProvider { send(devices:Device[], message:Message):Promise<Result> }

const env = (name:string) => Deno.env.get(name)?.trim()
function link(route:string) {
  const base = env('PUBLIC_APP_URL')
  if (!base) return ''
  const url = new URL(base)
  return url.protocol==='https:' ? url.origin+route : ''
}
function escapeHtml(s:string) {
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
async function post(url:string,headers:Record<string,string>,body:string|URLSearchParams) {
  const response = await fetch(url,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(10000)})
  if (!response.ok) throw new Error('Provider rejected submission')
  return await response.json()
}

// External channels use registry copy only. Never interpolate student, health or payment data.
export const email: EmailProvider = {
  async send(to,m) {
    const key = env('RESEND_API_KEY'), from = env('NOTIFICATION_FROM')
    if (!key || !from) return 'skipped_unconfigured'
    const url = link(m.route)
    const html = `<main style="max-width:520px;margin:auto;font:16px/1.55 system-ui;color:#142d46">
      <h2>${escapeHtml(m.title)}</h2><p>${escapeHtml(m.body)}</p>
      ${url ? `<a style="display:inline-block;padding:12px 18px;background:#142d46;color:white;border-radius:8px" href="${escapeHtml(url)}">Open SplashPass</a>` : ''}
      <p style="font-size:13px">SplashPass · Manage alerts in Settings</p></main>`
    const result = await post('https://api.resend.com/emails',{
      Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':m.id,
    },JSON.stringify({from,to:[to],subject:m.title,html,text:[m.title,m.body,url].filter(Boolean).join('\n\n')}))
    if (!result.id) throw new Error('Missing email confirmation')
    return 'sent'
  },
}
export const sms: SmsProvider = {
  async send(to,m) {
    const sid=env('TWILIO_ACCOUNT_SID'), key=env('TWILIO_AUTH_TOKEN'), from=env('TWILIO_FROM')
    if (!sid || !key || !from) return 'skipped_unconfigured'
    const result = await post(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {Authorization:'Basic '+btoa(sid+':'+key)},
      new URLSearchParams({From:from,To:to,Body:`SplashPass: ${m.title}. ${m.body} ${link(m.route)} Reply STOP to opt out.`}))
    if (!result.sid || result.error_code) throw new Error('SMS submission failed')
    return 'sent'
  },
}
export function e164(phone?:string|null) {
  const digits=phone?.replace(/[\s()+.-]/g,'')
  return digits && /^[1-9]\d{7,14}$/.test(digits) ? '+'+digits : null
}
export function quietNow(zone:string,start:string,end:string) {
  if (!zone) return true
  const now=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format()
  const a=start.slice(0,5), b=end.slice(0,5)
  return a<b ? now>=a && now<b : now>=a || now<b
}

export const oneSignal: PushProvider = {
  async send(devices,m) {
    const app=env('ONESIGNAL_APP_ID'), key=env('ONESIGNAL_REST_KEY')
    if (!app || !key) return 'skipped_unconfigured'
    const result=await post('https://onesignal.com/api/v1/notifications',{
      Authorization:'Basic '+key,'Content-Type':'application/json',
    },JSON.stringify({app_id:app,include_player_ids:devices.map(d=>d.token),
      headings:{en:m.title},contents:{en:m.body},data:{deep_link:m.route},idempotency_key:m.id}))
    if (!result.id) throw new Error('Push submission failed')
    return 'sent'
  },
}
export class PushChannelAdapter implements PushProvider {
  constructor(private providers:Partial<Record<Device['provider'],PushProvider>> = {onesignal:oneSignal}) {}
  async send(devices:Device[],m:Message):Promise<Result> {
    if (!devices.length) return 'skipped_no_token'
    const results=await Promise.all([...new Set(devices.map(d=>d.provider))].map(provider=>
      this.providers[provider]?.send(devices.filter(d=>d.provider===provider),m)))
    return results.includes('sent') ? 'sent' : 'skipped_unconfigured'
  }
}
