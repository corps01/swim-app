import type { PaymentMethod, Profile, UserRole } from '../../types/database'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone, created_at, payment_methods')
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
    payment_methods: data.payment_methods || [],
  }
}

export async function updateOwnPhone(userId: string, phone: string): Promise<Profile> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('profiles')
    .update({ phone: phone.trim() || null })
    .eq('id', userId)
    .select('id, role, full_name, phone, created_at, payment_methods')
    .single()

  if (error) throw new Error(formatAppError(error))
  return {
    id: data.id,
    role: data.role,
    full_name: data.full_name,
    phone: data.phone,
    created_at: data.created_at,
    payment_methods: data.payment_methods || [],
  }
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
    .select('id, role, full_name, phone, created_at, payment_methods')
    .eq('id', userId)
    .maybeSingle()

  if (readError) throw new Error(formatAppError(readError))

  if (existing) {
    const { data: updatedData, error: updateError } = await supabase
      .from('profiles')
      .update(row)
      .eq('id', userId)
      .select('id, role, full_name, phone, created_at, payment_methods')
      .single()

    if (updateError) throw new Error(formatAppError(updateError))
    return {
      id: updatedData.id,
      role: updatedData.role,
      full_name: updatedData.full_name,
      phone: updatedData.phone,
      created_at: updatedData.created_at,
      payment_methods: updatedData.payment_methods || [],
    }
  }

  const { data: insertedData, error: insertError } = await supabase
    .from('profiles')
    .insert(row)
    .select('id, role, full_name, phone, created_at, payment_methods')
    .single()

  if (!insertError) {
    return {
      id: insertedData.id,
      role: insertedData.role,
      full_name: insertedData.full_name,
      phone: insertedData.phone,
      created_at: insertedData.created_at,
      payment_methods: insertedData.payment_methods || [],
    }
  }

  const { data: upsertedData, error: upsertError } = await supabase
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select('id, role, full_name, phone, created_at, payment_methods')
    .single()

  if (upsertError) throw new Error(formatAppError(upsertError))
  return {
    id: upsertedData.id,
    role: upsertedData.role,
    full_name: upsertedData.full_name,
    phone: upsertedData.phone,
    created_at: upsertedData.created_at,
    payment_methods: upsertedData.payment_methods || [],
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
