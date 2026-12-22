import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { resolveEvent, type EventName, type Role } from './notificationEvents.ts'

// Trusted producers resolve recipients from committed business records, never request JSON.
export async function notifyUser(db: SupabaseClient, type: EventName, occurrence: string,
  recipient: {id:string; role:Role}) {
  try {
    const spec = resolveEvent(type,recipient.role)
    if (!spec || !occurrence.trim() || occurrence.length>256) return false
    const {title,body,route,category,severity} = spec
    const {error} = await db.from('notifications').upsert({
      user_id:recipient.id,role:recipient.role,type,title,body,route,category,severity,
      dedupe:JSON.stringify([type,recipient.id,occurrence]),
    },{onConflict:'dedupe',ignoreDuplicates:true})
    if (!error) return true
  } catch { /* Producer can retry the same occurrence. */ }
  console.warn('Notification enqueue failed',type)
  return false
}
