import { validatedUpload, rasterFile } from './validatedUpload'
import { normalizeDateOnlyString } from '../dateOnly'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

const PHOTO_BUCKET = 'profile-photos'
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const photoExtension = (file: File) => file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'

export async function getChildPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null
  const { data, error } = await getSupabaseClient().storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600)
  if (error) throw new Error(formatAppError(error))
  return data.signedUrl
}

export async function updateChildPhoto(childId: string, file: File | null): Promise<string | null> {
  const supabase = getSupabaseClient()
  const { data: current, error: readError } = await supabase.from('children').select('avatar_path').eq('id', childId).maybeSingle()
  if (readError) throw new Error(formatAppError(readError))
  if (file && (!PHOTO_TYPES.includes(file.type) || file.size > 2 * 1024 * 1024)) throw new Error('Use a PNG, JPG, or WebP image up to 2 MB.')
  if (file) file = await rasterFile(file)
  const path = file ? `children/${childId}/avatar-${crypto.randomUUID()}.${photoExtension(file)}` : null
  if (file && path) {
    const { error } = await validatedUpload(PHOTO_BUCKET, path, file)
    if (error) throw new Error(formatAppError(error))
  }
  const { error } = await supabase.from('children').update({ avatar_path: path }).eq('id', childId)
  if (error) throw new Error(formatAppError(error))
  if (current?.avatar_path) await supabase.storage.from(PHOTO_BUCKET).remove([current.avatar_path])
  return path
}

export interface UpdateChildInput {
  firstName: string
  lastName: string
  dateOfBirth: string
  notes: string
}

export async function createChildForParent(input: UpdateChildInput): Promise<string> {
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const dateOfBirth = normalizeDateOnlyString(input.dateOfBirth)
  if (!firstName || !lastName || !dateOfBirth) {
    throw new Error('First name, last name, and a valid date of birth are required.')
  }

  const { data, error } = await getSupabaseClient().rpc('create_child_for_parent', {
    p_first_name: firstName,
    p_last_name: lastName,
    p_date_of_birth: dateOfBirth,
    p_notes: input.notes.trim() || null,
  })
  if (error) throw new Error(formatAppError(error))
  if (typeof data !== 'string' || !data) {
    throw new Error('The child profile could not be created. Please try again.')
  }
  return data
}

export async function updateChildForParent(childId: string, input: UpdateChildInput): Promise<void> {
  const dateOfBirth = normalizeDateOnlyString(input.dateOfBirth)
  if (!dateOfBirth) {
    throw new Error('Date of birth must be a valid YYYY-MM-DD value.')
  }

  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('children')
    .update({
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
      date_of_birth: dateOfBirth,
      notes: input.notes.trim() || null,
    })
    .eq('id', childId)

  if (error) throw new Error(formatAppError(error))
}
