import { validatedUpload, rasterFile } from './validatedUpload'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

const LOCATION_PHOTO_BUCKET = 'instructor-branding'
const LOCATION_COLUMNS = 'id,instructor_id,name,address,city,parking,directions,what_to_bring,map_url,booked_only,lat,lng,photo_path,is_public,created_at,updated_at'

/** Details that can be held back until a student is enrolled or booked. */
export type BookedOnlyField = 'address' | 'parking' | 'directions' | 'what_to_bring'

export interface InstructorLocation {
  id: string
  instructor_id: string
  name: string
  address: string | null
  city: string | null
  parking: string | null
  directions: string | null
  what_to_bring: string | null
  map_url: string | null
  booked_only: BookedOnlyField[]
  lat: number | null
  lng: number | null
  photo_path: string | null
  is_public: boolean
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

export type InstructorLocationInput = Omit<InstructorLocation, 'photo_url' | 'created_at' | 'updated_at'>

/** Creates or updates by id, so a retry after a dropped reply never adds a second location. */
export async function saveInstructorLocation(input: InstructorLocationInput): Promise<InstructorLocation> {
  const text = (value: string | null) => value?.trim() || null
  const { data, error } = await getSupabaseClient().from('instructor_locations').upsert({
    ...input, name: input.name.trim(), address: text(input.address), city: text(input.city), parking: text(input.parking),
    directions: text(input.directions), what_to_bring: text(input.what_to_bring), map_url: text(input.map_url), updated_at: new Date().toISOString(),
  }).select(LOCATION_COLUMNS).single()
  if (error) throw new Error(formatAppError(error))
  const location = data as InstructorLocation
  return { ...location, photo_url: location.photo_path ? await signedLocationPhoto(location.photo_path) : null }
}

/** The owner's private entry details. Ask for them only when needed; never store, log or link them. */
export interface LocationAccess { gate_code: string | null; entry_instructions: string | null; release_hours: number }

export async function fetchLocationAccess(locationId: string): Promise<LocationAccess> {
  const { data, error } = await getSupabaseClient().rpc('get_location_access', { p_location_id: locationId })
  if (error) throw new Error(formatAppError(error))
  return data as LocationAccess
}

export async function saveLocationAccess(locationId: string, access: LocationAccess): Promise<void> {
  const { error } = await getSupabaseClient().rpc('save_location_access', {
    p_location_id: locationId, p_gate_code: access.gate_code, p_entry_instructions: access.entry_instructions, p_release_hours: access.release_hours,
  })
  if (error) throw new Error(formatAppError(error))
}

/** Uses a saved location for every Session in a course. Null keeps the course's written location. */
export async function setCourseLocation(courseId: string, locationId: string | null): Promise<void> {
  const { error } = await getSupabaseClient().rpc('set_course_location', { p_course_id: courseId, p_location_id: locationId })
  if (error) throw new Error(formatAppError(error))
}

export async function fetchCourseLocationId(courseId: string): Promise<string | null> {
  const { data, error } = await getSupabaseClient().from('classes').select('facility_id').eq('id', courseId).single()
  if (error) throw new Error(formatAppError(error))
  return data.facility_id
}

/** Courses open to public booking at one location. They disappear for families if the location is hidden. */
export async function fetchPublicCourseNames(locationId: string): Promise<string[]> {
  const { data, error } = await getSupabaseClient().from('classes').select('name').eq('facility_id', locationId).eq('is_public', true).eq('status', 'open').order('name')
  if (error) throw new Error(formatAppError(error))
  return (data ?? []).map(row => row.name as string)
}

export async function removeInstructorLocationPhoto(path: string): Promise<void> {
  const { error } = await getSupabaseClient().storage.from(LOCATION_PHOTO_BUCKET).remove([path])
  if (error) throw new Error(formatAppError(error))
}

export async function deleteInstructorLocation(id: string, instructorId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('instructor_locations').delete().eq('id', id).eq('instructor_id', instructorId)
  if (error) throw new Error(formatAppError(error))
}
