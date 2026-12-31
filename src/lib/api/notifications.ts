import { Capacitor } from '@capacitor/core'
import { env } from '../env'
import { getSupabaseClient } from '../supabase'

let started = false
let loggedIn = false
let activeUserId: string | undefined
let lastSaved: { userId: string; playerId: string } | null = null

/** Gives this phone's alerts to the signed-in account. An account used here earlier stops receiving them. */
async function savePlayerId(userId: string, playerId: string): Promise<void> {
  if (!playerId || (lastSaved?.userId === userId && lastSaved.playerId === playerId)) return
  const { error } = await getSupabaseClient().rpc('register_notification_device',
    { p_platform: Capacitor.getPlatform(), p_provider: 'onesignal', p_token: playerId })
  if (!error) lastSaved = { userId, playerId }
}

/** Stops alerts to this phone. Call it before signing out, while the account can still make requests. */
export async function releaseDevice(): Promise<void> {
  activeUserId = undefined
  if (!started) return
  try {
    const { default: OneSignal } = await import('@onesignal/capacitor-plugin')
    const playerId = lastSaved?.playerId ?? await OneSignal.User.pushSubscription.getIdAsync()
    if (playerId) await getSupabaseClient().rpc('unregister_notification_device', { p_provider: 'onesignal', p_token: playerId })
  } catch {
    // Offline: the next account to sign in on this phone takes its alerts over.
  }
  lastSaved = null
}

/**
 * Start OneSignal on a native build and register this device for the signed-in
 * account. Browsers and missing app ids are ignored.
 * The REST API key is never read here.
 */
export async function startOneSignal(userId: string | undefined): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const appId = env.oneSignalAppId
  if (!appId) return

  const { default: OneSignal } = await import('@onesignal/capacitor-plugin')
  activeUserId = userId
  if (!started) {
    await OneSignal.initialize(appId)
    await OneSignal.Notifications.requestPermission(false)
    started = true
    OneSignal.Notifications.addEventListener('click', ({ notification }) => {
      const link = (notification.additionalData as { deep_link?: unknown } | undefined)?.deep_link
      if (typeof link !== 'string' || !/^\/(?!\/)/.test(link)) return
      // Same entry shape as useAppPath, which hears this event and routes by role.
      window.history.pushState({ splashpass: true, depth: Number(window.history.state?.depth ?? 0) + 1 }, '', link)
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    OneSignal.User.pushSubscription.addEventListener('change', (event) => {
      const id = event.current.id
      if (activeUserId && id) void savePlayerId(activeUserId, id)
    })
  }

  if (!userId) {
    if (loggedIn) {
      await OneSignal.logout()
      loggedIn = false
    }
    return
  }
  await OneSignal.login(userId)
  loggedIn = true
  const playerId = await OneSignal.User.pushSubscription.getIdAsync()
  if (playerId) await savePlayerId(userId, playerId)
}
