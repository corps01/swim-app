import { PAYMENTS_DEMO } from '../paymentMode'
import { validatedUpload, rasterFile } from './validatedUpload'
import type { PaymentMethod, Profile, UserRole } from '../../types/database'
import { formatAppError } from '../errors'
import { isPhoneNumber } from '../phone'
import { getSupabaseClient } from '../supabase'

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone, created_at, avatar_path')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw new Error(formatAppError(error))
  if (!data) return null
  return {
    id: data.id,
    role: data.role,
    full_name: data.full_name,
    phone: data.phone,
    created_at: data.created_at,
    avatar_path: data.avatar_path,
  }
}

const PHOTO_BUCKET = 'profile-photos'
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp']
function photoExtension(file: File) { return file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg' }

export async function getProfilePhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null
  const { data, error } = await getSupabaseClient().storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600)
  if (error) throw new Error(formatAppError(error))
  return data.signedUrl
}

export async function updateOwnProfilePhoto(userId: string, file: File | null): Promise<string | null> {
  const supabase = getSupabaseClient()
  if (file && (!PHOTO_TYPES.includes(file.type) || file.size > 2 * 1024 * 1024)) throw new Error('Use a PNG, JPG, or WebP image up to 2 MB.')
  const current = await fetchProfile(userId)
  if (file) file = await rasterFile(file)
  const path = file ? `${userId}/avatar-${crypto.randomUUID()}.${photoExtension(file)}` : null
  if (file && path) {
    const { error } = await validatedUpload(PHOTO_BUCKET, path, file)
    if (error) throw new Error(formatAppError(error))
  }
  const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId)
  if (error) throw new Error(formatAppError(error))
  if (current?.avatar_path) await supabase.storage.from(PHOTO_BUCKET).remove([current.avatar_path])
  return path
}

async function updateOwnProfile(userId: string, change: { phone: string | null } | { full_name: string }): Promise<Profile> {
  const { data, error } = await getSupabaseClient()
    .from('profiles')
    .update(change)
    .eq('id', userId)
    .select('id, role, full_name, phone, created_at, avatar_path')
    .single()

  if (error) throw new Error(formatAppError(error))
  return {
    id: data.id,
    role: data.role,
    full_name: data.full_name,
    phone: data.phone,
    created_at: data.created_at,
    avatar_path: data.avatar_path,
  }
}

export async function updateOwnPhone(userId: string, phone: string): Promise<Profile> {
  const value = phone.trim()
  if (value && !isPhoneNumber(value)) throw new Error('Enter a phone number with 7 to 15 digits.')
  return updateOwnProfile(userId, { phone: value || null })
}

export async function updateOwnName(userId: string, name: string): Promise<Profile> {
  const value = name.trim().replace(/\s+/g, ' ')
  if (!value) throw new Error('Enter your name.')
  return updateOwnProfile(userId, { full_name: value })
}

export async function upsertProfile(userId: string, fullName: string, role: UserRole): Promise<Profile> {
  const supabase = getSupabaseClient()
  const row = {
    id: userId,
    role,
    full_name: fullName.trim(),
  }

  const { data: existing, error: readError } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone, created_at, avatar_path')
    .eq('id', userId)
    .maybeSingle()

  if (readError) throw new Error(formatAppError(readError))

  if (existing) {
    const { data: updatedData, error: updateError } = await supabase
      .from('profiles')
      .update(row)
      .eq('id', userId)
      .select('id, role, full_name, phone, created_at, avatar_path')
      .single()

    if (updateError) throw new Error(formatAppError(updateError))
    return {
      id: updatedData.id,
      role: updatedData.role,
      full_name: updatedData.full_name,
      phone: updatedData.phone,
      created_at: updatedData.created_at,
      avatar_path: updatedData.avatar_path,
    }
  }

  const { data: insertedData, error: insertError } = await supabase
    .from('profiles')
    .insert(row)
    .select('id, role, full_name, phone, created_at, avatar_path')
    .single()

  if (!insertError) {
    return {
      id: insertedData.id,
      role: insertedData.role,
      full_name: insertedData.full_name,
      phone: insertedData.phone,
      created_at: insertedData.created_at,
      avatar_path: insertedData.avatar_path,
    }
  }

  const { data: upsertedData, error: upsertError } = await supabase
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select('id, role, full_name, phone, created_at, avatar_path')
    .single()

  if (upsertError) throw new Error(formatAppError(upsertError))
  return {
    id: upsertedData.id,
    role: upsertedData.role,
    full_name: upsertedData.full_name,
    phone: upsertedData.phone,
    created_at: upsertedData.created_at,
    avatar_path: upsertedData.avatar_path,
  }
}

export async function getPaymentMethods(userId: string): Promise<PaymentMethod[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_payment_methods', { p_user_id: userId })

  if (error) throw new Error(formatAppError(error))
  return data || []
}

export async function updateProfilePaymentMethods(userId: string, paymentMethods: PaymentMethod[]): Promise<PaymentMethod[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('update_payment_methods', {
    p_user_id: userId,
    p_methods: paymentMethods,
  })

  if (error) throw new Error(formatAppError(error))
  return data || []
}

export async function getCoursePaymentMethods(courseId: string): Promise<PaymentMethod[]> {
  if (PAYMENTS_DEMO) return []
  const { data, error } = await getSupabaseClient().from('classes')
    .select('instructor_id').eq('id', courseId).maybeSingle()
  if (error) throw new Error(formatAppError(error))
  if (!data?.instructor_id) return []
  const methods = await getPaymentMethods(data.instructor_id)
  return methods.filter(method => method.is_active)
}
