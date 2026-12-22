import { createContext, useContext } from 'react'
import type { AuthUser } from '../lib/auth'
import type { UserRole } from '../types/database'
import type { Provider } from '@supabase/supabase-js'

export type AuthContextValue = {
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

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
