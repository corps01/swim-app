import { createClient } from 'jsr:@supabase/supabase-js@2'
import { drainNotifications } from '../_shared/deliver.ts'

Deno.serve(async req=>{
  const secret=Deno.env.get('NOTIFICATION_WORKER_SECRET')
  if (req.method!=='POST' || !secret || req.headers.get('x-worker-secret')!==secret)
    return new Response(null,{status:403})
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {auth:{persistSession:false,autoRefreshToken:false}})
  try { return Response.json(await drainNotifications(db)) } catch (error) {
    console.error('Notification delivery stopped',error instanceof Error ? error.message : '')
    return new Response(null,{status:503})
  }
})
