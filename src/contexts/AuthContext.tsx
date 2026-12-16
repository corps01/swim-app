import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import { hasAuthenticatedSession } from '../lib/api/auth'
import type { UserRole } from '../types/database'
import type { Provider } from '@supabase/supabase-js'

const PROFILE_SETUP_MESSAGE =
  'Password sign-in succeeded in Supabase Auth, but Deep Goal could not load your row in Table Editor → profiles (same UUID as Authentication → Users). Run docs/sql/01-core-rls.sql in the SQL editor, or insert that profile row manually, then sign in again.'

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  error: string | null
  signedIn: boolean
  isInstructor: boolean
  signIn: (email: string, password: string) => Promise<void>
  signInWithProvider: (provider: Extract<Provider, 'google' | 'facebook'>, role: UserRole) => Promise<void>
  signUp: (
    fullName: string,
    email: string,
    password: string,
    role: UserRole,
  ) => Promise<{ needsEmailConfirmation: boolean }>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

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

  const refresh = useCallback(async () => {
    try {
      const nextUser = await loadAuthUser()
      setUser(nextUser)
      setError(null)
    } catch (err) {
      const message = formatAppError(err)
      setError(message)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    return subscribeToAuthChanges(() => {
      void refresh()
    })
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
    setError(null)
    setUser(null)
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
