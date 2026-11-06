/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly SUPABASE_URL: string
  readonly SUPABASE_ANON_KEY: string
  readonly PUBLIC_APP_URL?: string
  readonly PUBLIC_ANDROID_APP_URL?: string
  readonly PUBLIC_IOS_APP_URL?: string
  readonly ONESIGNAL_APP_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __APP_VERSION__: string
declare const __BUILD_REVISION__: string
