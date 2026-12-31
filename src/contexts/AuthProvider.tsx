import { scheduleRequest } from '../lib/scheduleRequest'
import { AuthContext } from './AuthContext'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  getAuthUser,
  signIn as signInRequest,
  signInWithProvider as signInWithProviderRequest,
  signOut as signOutRequest,
  signUp as signUpRequest,
  subscribeToAuthChanges,
  type AuthUser,
} from '../lib/auth'
import { formatAppError } from '../lib/errors'
import { hasAuthenticatedSession, rememberedIdentity, rememberIdentity, storedUserId } from '../lib/api/auth'
import { isNetworkError, isReachable, setReachable } from '../lib/network'
import { clearRosters } from '../lib/progressOutbox'
import type { UserRole } from '../types/database'
import type { Provider } from '@supabase/supabase-js'

const PROFILE_SETUP_MESSAGE = 'You’re signed in, but we couldn’t open your profile. Try again in a moment or contact support.'



async function loadAuthUser(): Promise<AuthUser | null> {
  return getAuthUser()
}

async function assertSignedInUser(): Promise<AuthUser> {
  const nextUser = await loadAuthUser()
  if (nextUser) return nextUser

  if (await hasAuthenticatedSession()) {
    throw new Error(PROFILE_SETUP_MESSAGE)
  }

  throw new Error('Sign-in failed. Check your email and password.')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Only the newest refresh may answer, so a slow one cannot bring back an account that was left.
  const latest = useRef(0), busy = useRef(false)

  const refresh = useCallback(async () => {
    const run = ++latest.current
    busy.current = true
    try {
      const nextUser = await loadAuthUser()
      if (run !== latest.current) return
      setReachable(true)
      if (nextUser) rememberIdentity(nextUser)
      setUser(nextUser)
      setError(null)
    } catch (err) {
      if (run !== latest.current) return
      setError(formatAppError(err))
      // A dropped connection must not close the account and lose an unfinished form.
      // Only an ended session signs the person out.
      const unreachable = isNetworkError(err), stored = storedUserId()
      if (unreachable) setReachable(false)
      const known = unreachable ? rememberedIdentity() : null
      setUser(current => stored && current?.id === stored ? current : known)
    } finally {
      if (run === latest.current) { busy.current = false; setLoading(false) }
    }
  }, [])

  useEffect(() => {
    let cancel = scheduleRequest(refresh)
    const unsubscribe = subscribeToAuthChanges(() => {
      cancel()
      cancel = scheduleRequest(refresh)
    })
    // Open from the remembered name at once when offline, or when a weak connection keeps the check waiting.
    const open = () => {
      const known = latest.current && !busy.current ? null : rememberedIdentity()
      if (known) { setUser(current => current ?? known); setLoading(false) }
    }
    const wait = window.setTimeout(open, navigator.onLine ? 4_000 : 0)
    const online = () => { void refresh() }
    const retry = window.setInterval(() => { if (!isReachable() && !busy.current) void refresh() }, 15_000)
    window.addEventListener('online', online)
    return () => { cancel(); unsubscribe(); clearTimeout(wait); clearInterval(retry); window.removeEventListener('online', online) }
  }, [refresh])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    try {
      await signInRequest(email, password)
      const nextUser = await assertSignedInUser()
      setUser(nextUser)
      setError(null)
    } catch (err) {
      const message = formatAppError(err)
      setError(message)
      setUser(null)
      throw new Error(message)
    }
  }, [])

  const signInWithProvider = useCallback(async (provider: Extract<Provider, 'google' | 'facebook'>, role: UserRole) => {
    setError(null)
    try {
      await signInWithProviderRequest(provider, role)
    } catch (err) {
      const message = formatAppError(err)
      setError(message)
      setUser(null)
      throw new Error(message)
    }
  }, [])

  const signUp = useCallback(
    async (fullName: string, email: string, password: string, role: UserRole) => {
      setError(null)
      try {
        const result = await signUpRequest(fullName, email, password, role)
        if (result.needsEmailConfirmation) {
          setUser(null)
          setError(null)
          return result
        }
        const nextUser = await assertSignedInUser()
        setUser(nextUser)
        setError(null)
        return result
      } catch (err) {
        const message = formatAppError(err)
        setError(message)
        setUser(null)
        throw new Error(message)
      }
    },
    [],
  )

  const signOut = useCallback(async () => {
    const id = storedUserId()
    latest.current++
    busy.current = false
    setError(null)
    setUser(null)
    if (id) void clearRosters(id).catch(() => undefined)
    await signOutRequest()
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      signedIn: Boolean(user),
      isInstructor: user?.role === 'instructor',
      signIn,
      signInWithProvider,
      signUp,
      signOut,
      refresh,
    }),
    [user, loading, error, signIn, signInWithProvider, signUp, signOut, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
