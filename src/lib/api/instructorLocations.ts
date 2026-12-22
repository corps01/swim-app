import { validatedUpload, rasterFile } from './validatedUpload'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

const LOCATION_PHOTO_BUCKET = 'instructor-branding'
const LOCATION_COLUMNS = 'id,instructor_id,name,address,notes,lat,lng,photo_path,neighborhood,pool_type,access_type,is_public,created_at,updated_at'

export interface InstructorLocation {
  id: string
  instructor_id: string
  name: string
  address: string | null
  notes: string | null
  lat: number | null
  lng: number | null
  photo_path: string | null
  neighborhood?: string | null
  pool_type?: 'indoor' | 'outdoor' | null
  access_type?: 'public' | 'private' | null
  is_public?: boolean
  photo_url?: string | null
  created_at: string
  updated_at: string
}

export async function fetchInstructorLocations(instructorId: string): Promise<InstructorLocation[]> {
  const { data, error } = await getSupabaseClient()
    .from('instructor_locations')
    .select(LOCATION_COLUMNS)
    .eq('instructor_id', instructorId)
    .order('name')
  if (error) throw new Error(formatAppError(error))
  return Promise.all(((data ?? []) as InstructorLocation[]).map(async (location) => ({
    ...location,
    photo_url: location.photo_path ? await signedLocationPhoto(location.photo_path) : null,
  })))
}

async function signedLocationPhoto(path: string): Promise<string | null> {
  const { data, error } = await getSupabaseClient().storage.from(LOCATION_PHOTO_BUCKET).createSignedUrl(path, 60 * 60)
  if (error) return null
  return data?.signedUrl ?? null
}

export async function uploadInstructorLocationPhoto(instructorId: string, locationId: string, file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPG or WebP image.')
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose a nonempty image smaller than 2 MB.')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const valid = file.type === 'image/png' ? bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 : file.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : new TextDecoder().decode(bytes.slice(0,4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8,12)) === 'WEBP'
  if (!valid) throw new Error('The image contents do not match its file type.')
  file = await rasterFile(file)
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1]
  const path = `${instructorId}/locations/${locationId}/${crypto.randomUUID()}.${extension}`
  const { error } = await validatedUpload(LOCATION_PHOTO_BUCKET, path, file)
  if (error) throw new Error(formatAppError(error))
  return path
}

export async function saveInstructorLocation(input: { id?: string; instructor_id: string; name: string; address?: string; notes?: string; lat?: number | null; lng?: number | null; photo_path?: string | null; neighborhood?: string | null; pool_type?: 'indoor' | 'outdoor' | null; access_type?: 'public' | 'private' | null; is_public?: boolean }): Promise<InstructorLocation> {
  const payload = { instructor_id: input.instructor_id, name: input.name.trim(), address: input.address?.trim() || null, notes: input.notes?.trim() || null, lat: input.lat ?? null, lng: input.lng ?? null, photo_path: input.photo_path ?? null, neighborhood: input.neighborhood ?? (input.id ? undefined : null), pool_type: input.pool_type ?? (input.id ? undefined : null), access_type: input.access_type ?? (input.id ? undefined : null), is_public: input.is_public ?? (input.id ? undefined : false), updated_at: new Date().toISOString() }
  const supabase = getSupabaseClient()
  const newId = input.id ?? crypto.randomUUID()
  const query = input.id
    ? supabase.from('instructor_locations').update(payload).eq('id', input.id).eq('instructor_id', input.instructor_id)
    : supabase.from('instructor_locations').insert({ ...payload, id: newId })
  const { data, error } = await query.select(LOCATION_COLUMNS).single()
  if (error) throw new Error(formatAppError(error))
  const location = data as InstructorLocation
  return { ...location, photo_url: location.photo_path ? await signedLocationPhoto(location.photo_path) : null }
}

export async function removeInstructorLocationPhoto(path: string): Promise<void> {
  const { error } = await getSupabaseClient().storage.from(LOCATION_PHOTO_BUCKET).remove([path])
  if (error) throw new Error(formatAppError(error))
}

export async function deleteInstructorLocation(id: string, instructorId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('instructor_locations').delete().eq('id', id).eq('instructor_id', instructorId)
  if (error) throw new Error(formatAppError(error))
}
