import { createClient } from 'jsr:@supabase/supabase-js@2'
import { drainNotifications } from '../_shared/deliver.ts'

// Writes the reminders that are due (Sessions at 7 days and 24 hours, open check-ins at 2 hours) and sends what is waiting.
// PostgreSQL also runs queue_reminders every five minutes. Both are safe together: each reminder has one key,
// and notification-worker and this function claim from the same queue.
function authorized(req: Request): boolean {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  return Boolean(token) && [Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), Deno.env.get('FORM_REMINDERS_CRON_SECRET')].includes(token)
}

Deno.serve(async req => {
  if (req.method !== 'POST') return Response.json({ error: 'POST required' }, { status: 405 })
  if (!authorized(req)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return Response.json({ error: 'Missing Supabase service credentials' }, { status: 500 })
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  try {
    const expired = await db.rpc('course_waitlist_expire_offers')
    if (expired.error) throw new Error(`Waitlist expiry: ${expired.error.message}`)
    const reminders = await db.rpc('queue_reminders')
    if (reminders.error) throw new Error(`Reminders: ${reminders.error.message}`)
    return Response.json({ ok: true, expired: expired.data, reminders: reminders.data, deliveries: await drainNotifications(db) })
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Reminder run failed' }, { status: 500 })
  }
})
