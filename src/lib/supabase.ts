import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { INSTRUCTOR_PAYMENT_PROVIDERS_PATH } from './appNavigation'
import { assertSupabaseEnv, env, getSupabaseUrl } from './env'

export { assertSupabaseEnv, isSupabaseConfigured } from './env'

let client: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient {
  assertSupabaseEnv()

  if (!client) {
    client = createClient(getSupabaseUrl(), env.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Square returns its own code or error here. Neither belongs to the app's sign-in.
        detectSessionInUrl: window.location.pathname !== INSTRUCTOR_PAYMENT_PROVIDERS_PATH,
      },
    })
  }

  return client
}
