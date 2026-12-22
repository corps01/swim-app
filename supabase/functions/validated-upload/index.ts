import { createClient } from 'jsr:@supabase/supabase-js@2'
import { allowedPath, cleanFile } from './content.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number) => Response.json({ok: status === 200}, {status,headers})
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null,{headers})
  if (request.method !== 'POST') return reply(405)
  const authorization = request.headers.get('authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) return reply(401)
  const url = Deno.env.get('SUPABASE_URL')!
  const client = createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization: authorization}}})
  const {data:{user},error} = await client.auth.getUser(authorization.slice(7))
  if (error || !user) return reply(401)
  const size = Number(request.headers.get('content-length'))
  if (!size || size > 11 * 1024 ** 2) return reply(413)
  const form = await request.formData().catch(() => null)
  const bucket = form?.get('bucket'), path = form?.get('path'), file = form?.get('file')
  if (typeof bucket !== 'string' || typeof path !== 'string' ||
      !(file instanceof File) || !allowedPath(bucket,path)) return reply(400)
  const access = await client.rpc('can_upload_file',{bucket,object_path:path})
  if (access.error || access.data !== true) return reply(403)
  const bytes = await cleanFile(bucket,path,file).catch(() => null)
  if (!bytes) return reply(422)
  const admin = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  if (bucket === 'progress-photos') {
    // Use user-scoped Storage so owner_id remains the instructor. Never expose
    // the random destination to the caller while its permit is active.
    const destination = path.split('/')[0] + '/' + crypto.randomUUID() + '.jpg'
    const permit = (uploader: string | null) => admin.rpc('progress_upload_permit',{destination,uploader})
    if ((await permit(user.id)).error) return reply(503)
    const upload = await client.storage.from(bucket).upload(destination,bytes,{contentType:file.type})
      .catch(() => null)
    const revoke = await permit(null)
    if (revoke.error) return reply(503)
    if (!upload || upload.error) return reply(409)
    return Response.json({ok:true,path:destination},{headers})
  }
  const storage = admin.storage
  const result = await storage.from(bucket).upload(path,bytes,{
    contentType:file.type, upsert:bucket === 'instructor-branding' && path.includes('/logo.'),
  })
  return reply(result.error ? 409 : 200)
})
