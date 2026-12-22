import { createClient } from 'jsr:@supabase/supabase-js@2'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
}
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers })
const url = Deno.env.get('SUPABASE_URL')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

// Per-worker backstop. Distributed limits belong at the gateway.
const requests = new Map<string, number>()
let resetAt = 0
function allowLookup(userId: string) {
  const now = Date.now()
  if (now >= resetAt) {
    requests.clear()
    resetAt = now + 60_000
  }
  const count = requests.get(userId) ?? 0
  if (count >= 60) return false
  requests.set(userId, count + 1)
  return true
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST') return reply({}, 405)
  const authorization = req.headers.get('Authorization') || ''
  const token = authorization.match(/^Bearer (.+)$/i)?.[1]
  if (!token) return reply({}, 401)
  const { data: auth, error } = await admin.auth.getUser(token)
  if (error || !auth.user) return reply({}, 401)
  if (!allowLookup(auth.user.id)) return reply({}, 429)
  if (Number(req.headers.get('content-length')) > 4096) return reply({}, 413)
  const body = await req.json().catch(() => null)
  const id = body?.instructorId
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return reply({}, 400)

  // The caller's published directory determines which instructor and facilities are visible.
  // Never sign a storage path supplied by the client.
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  })
  const { data, error: directoryError } = await client.rpc('discover_booking_courses')
  if (directoryError) return reply({}, 503)
  const courses = (data ?? []).filter((row: { instructorId: string }) => row.instructorId === id)
  if (!courses.length) return reply({}, 404)
  const visible = new Set<string>()
  for (const course of courses) {
    for (const slot of course.slots) if (slot.facilityId) visible.add(slot.facilityId)
  }

  const [profile, venues] = await Promise.all([
    admin.from('profiles').select('avatar_path').eq('id', id).eq('role', 'instructor').single(),
    admin.from('instructor_locations').select('id,photo_path').eq('instructor_id', id).eq('is_public', true),
  ])
  if (profile.error || venues.error) return reply({}, 503)
  const sign = async (bucket: string, path: string | null, prefix: string) => {
    if (!path?.startsWith(prefix) || !/^[a-f0-9-]+\.(png|jpg|webp)$/i.test(path.slice(prefix.length))) return null
    const result = await admin.storage.from(bucket).createSignedUrl(path, 900)
    return result.data?.signedUrl ?? null
  }
  const locations: Record<string,string> = {}
  const avatar = await sign('profile-photos', profile.data.avatar_path, id + '/avatar-')
  await Promise.all(venues.data.filter(row => visible.has(row.id)).map(async row => {
    const photo = await sign('instructor-branding', row.photo_path, id + '/locations/' + row.id + '/')
    if (photo) locations[row.id] = photo
  }))
  return reply({ avatar, locations })
})
