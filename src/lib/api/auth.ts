import { releaseDevice } from './notifications'
import { BOOKING_REVIEW_PATH, bookingReviewPath, PARENT_WAITLIST_PATH, familyWaitlistPath, waitlistInstructor, parentEnrollPath, PASSWORD_PATH } from '../appNavigation'
import { publicAppOrigin } from '../env'
import { getStoredPendingInviteCode, getStoredPendingSlot } from '../pendingInvite'
import type { UserRole } from '../../types/database'
import { fetchProfile, upsertProfile } from './profile'
import { formatAppError } from '../errors'
import { isNetworkError } from '../network'
import { getSupabaseClient } from '../supabase'
import type { Provider } from '@supabase/supabase-js'

export interface AuthUser {
  id: string
  fullName: string
  role: UserRole
}

const PENDING_SOCIAL_ROLE_KEY = 'deepgoal:pending-social-role'

function pendingSocialRole(): UserRole | null {
  if (typeof window === 'undefined') return null
  const value = window.localStorage.getItem(PENDING_SOCIAL_ROLE_KEY)
  return value === 'instructor' || value === 'parent' ? value : null
}

function clearPendingSocialRole(): void {
  if (typeof window !== 'undefined') window.localStorage.removeItem(PENDING_SOCIAL_ROLE_KEY)
}

function roleFromMetadata(metadata: Record<string, unknown> | undefined): UserRole {
  return metadata?.role === 'instructor' ? 'instructor' : 'parent'
}

async function mapAuthUser(userId: string): Promise<AuthUser | null> {
  const profile = await fetchProfile(userId)
  if (!profile) return null

  return {
    id: profile.id,
    fullName: profile.full_name,
    role: profile.role,
  }
}

async function ensureProfile(
  userId: string,
  fullName: string,
  role: UserRole,
): Promise<AuthUser> {
  await upsertProfile(userId, fullName, role)
  const mapped = await mapAuthUser(userId)
  if (mapped) return mapped
  throw new Error('Your account was created but could not be opened. Try signing in again.')
}

export async function getAuthUser(): Promise<AuthUser | null> {
  const supabase = getSupabaseClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error) throw new Error(formatAppError(error), { cause: error })
  if (!user) return null

  const existing = await mapAuthUser(user.id)
  if (existing) {
    clearPendingSocialRole()
    return existing
  }

  const role = pendingSocialRole() ?? roleFromMetadata(user.user_metadata)
  const metaName = String(user.user_metadata?.full_name ?? '').trim()
  const emailLocal = user.email?.split('@')[0]?.trim() ?? ''
  const fallbackName = role === 'instructor' ? 'Instructor' : 'Parent'
  const fullName = metaName || emailLocal || fallbackName

  try {
    return await ensureProfile(user.id, fullName, role)
  } catch (err) {
    throw new Error(formatAppError(err))
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error) throw new Error(formatAppError(error))
}

/** Page a new parent was on, so the confirmation email brings them back to it. */
function pageReturn(role: UserRole) {
  if (role !== 'parent') return null
  if (window.location.pathname === BOOKING_REVIEW_PATH) {
    const params = new URLSearchParams(window.location.search)
    const course = params.get('course'), rule = params.get('rule'), start = params.get('start')
    return course && rule && start ? new URL(bookingReviewPath(course, rule, start), publicAppOrigin()).href : null
  }
  if (window.location.pathname !== PARENT_WAITLIST_PATH) return null
  const teacher = waitlistInstructor(window.location.search)
  return teacher ? new URL(familyWaitlistPath(teacher), publicAppOrigin()).href : null
}

export async function signInWithProvider(provider: Extract<Provider, 'google' | 'facebook'>, role: UserRole): Promise<void> {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(PENDING_SOCIAL_ROLE_KEY, role)
  }

  const { error } = await getSupabaseClient().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: pageReturn(role) ?? publicAppOrigin(),
    },
  })
  if (error) {
    clearPendingSocialRole()
    throw new Error(formatAppError(error))
  }
}

export type SignUpResult = {
  /** True when Supabase requires email confirmation before a session exists. */
  needsEmailConfirmation: boolean
}

export async function signUp(
  fullName: string,
  email: string,
  password: string,
  role: UserRole = 'parent',
): Promise<SignUpResult> {
  const supabase = getSupabaseClient()
  const trimmedEmail = email.trim()
  const signupPassword = password
  const trimmedName = fullName.trim()

  const inviteCode = role === 'parent' ? getStoredPendingInviteCode() : ''
  const confirmationUrl = inviteCode ? new URL(parentEnrollPath({ inviteCode, slot: getStoredPendingSlot() }), publicAppOrigin()).href : publicAppOrigin()
  if (!trimmedName) throw new Error('Your name is required.')
  const { data, error } = await supabase.auth.signUp({
    email: trimmedEmail,
    password: signupPassword,
    options: {
      emailRedirectTo: pageReturn(role) ?? confirmationUrl,
      data: {
        full_name: trimmedName,
        role,
      },
    },
  })
  if (error) throw new Error(formatAppError(error))

  if (data.session && data.user) {
    try {
      await upsertProfile(data.user.id, trimmedName, role)
    } catch (err) {
      throw new Error(formatAppError(err))
    }
  }

  return { needsEmailConfirmation: !data.session }
}

export async function resendConfirmation(email: string, role: UserRole): Promise<void> {
  const { error } = await getSupabaseClient().auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: pageReturn(role) ?? publicAppOrigin() },
  })
  if (error) throw new Error(formatAppError(error))
}

export async function signOut(): Promise<void> {
  const supabase = getSupabaseClient()
  localStorage.removeItem(IDENTITY_KEY)
  await releaseDevice()
  const { error } = navigator.onLine ? await supabase.auth.signOut() : { error: null }
  // With no answer from the server the library can leave the session behind, and a reload would sign back in.
  if (!error || isNetworkError(error)) localStorage.removeItem(sessionKey())
  else throw new Error(formatAppError(error))
}

export function subscribeToAuthChanges(onChange: () => void): () => void {
  const supabase = getSupabaseClient()
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange(() => onChange())
  return () => subscription.unsubscribe()
}

export async function requestPasswordReset(email: string) {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: new URL(PASSWORD_PATH, publicAppOrigin()).href,
  })
  if (error) throw new Error(formatAppError(error))
}
export async function changePassword(password: string) {
  const { error } = await getSupabaseClient().auth.updateUser({ password })
  if (error) throw new Error(formatAppError(error))
}

export async function hasAuthenticatedSession(): Promise<boolean> {
  const { data, error } = await getSupabaseClient().auth.getUser()
  if (error) throw new Error(formatAppError(error))
  return Boolean(data.user)
}

const IDENTITY_KEY = 'deepgoal:identity'
const sessionKey = () => (getSupabaseClient().auth as unknown as { storageKey: string }).storageKey

/** Account whose session is on this device. getSession() reports none once an expired token cannot be refreshed offline. */
export function storedUserId(): string | null {
  try {
    const id: unknown = JSON.parse(localStorage.getItem(sessionKey()) ?? 'null')?.user?.id
    return typeof id === 'string' ? id : null
  } catch { return null }
}

export function rememberIdentity({ id, fullName, role }: AuthUser) {
  try { localStorage.setItem(IDENTITY_KEY, JSON.stringify({ id, fullName, role })) } catch { /* full or blocked storage */ }
}

/** Name and role last confirmed by the server, so the app can open offline. Every request is still checked by the server. */
export function rememberedIdentity(): AuthUser | null {
  try {
    const known = JSON.parse(localStorage.getItem(IDENTITY_KEY) ?? 'null') as AuthUser | null
    return known && known.id === storedUserId() && (known.role === 'instructor' || known.role === 'parent') ? known : null
  } catch { return null }
}

/** Address this account signs in with, from the session already on the device. */
export async function signInEmail(): Promise<string | null> {
  const { data } = await getSupabaseClient().auth.getSession()
  return data.session?.user.email ?? null
}
