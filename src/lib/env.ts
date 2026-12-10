const PLACEHOLDER_KEY = 'your-anon-key'

export const env = {
  supabaseUrl: import.meta.env.SUPABASE_URL?.trim() ?? '',
  supabaseAnonKey: import.meta.env.SUPABASE_ANON_KEY?.trim() ?? '',
  publicAppUrl: import.meta.env.PUBLIC_APP_URL?.trim() ?? '',
  androidAppUrl: import.meta.env.PUBLIC_ANDROID_APP_URL?.trim() ?? '',
  iosAppUrl: import.meta.env.PUBLIC_IOS_APP_URL?.trim() ?? '',
  /** Public OneSignal App ID. The REST API key stays in Supabase secrets. */
  oneSignalAppId: import.meta.env.ONESIGNAL_APP_ID?.trim() ?? '',
} as const

/** Canonical app origin for invite links / QR (falls back to current browser origin). */
export function publicAppOrigin(): string {
  const configured = env.publicAppUrl.replace(/\/$/, '')
  if (configured) return configured
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return ''
}

export function assertSupabaseEnv(): void {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Missing Supabase configuration. Set SUPABASE_URL and SUPABASE_ANON_KEY in .env.',
    )
  }
}

function normalizeSupabaseUrl(url: string): string {
  return url.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
}

export function getSupabaseUrl(): string {
  return normalizeSupabaseUrl(env.supabaseUrl)
}

export function isSupabaseConfigured(): boolean {
  const supabaseUrl = getSupabaseUrl()
  const { supabaseAnonKey } = env
  if (!supabaseUrl || !supabaseAnonKey) return false
  if (supabaseUrl.includes('your-project')) return false
  if (supabaseAnonKey === PLACEHOLDER_KEY) return false
  if (supabaseUrl === 'https://example.supabase.co') return false
  return true
}
