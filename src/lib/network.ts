import { useSyncExternalStore } from 'react'

// navigator.onLine is only a hint: it stays true on Wi-Fi with no way out. AuthProvider corrects it from its own requests.
let reachable = true
const listeners = new Set<() => void>()

export const isOnline = () => navigator.onLine && reachable
export const isReachable = () => reachable
export function setReachable(value: boolean) {
  if (value === reachable) return
  reachable = value
  listeners.forEach(listener => listener())
}
export function subscribeOnline(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}
export const useConnection = () => useSyncExternalStore(subscribeOnline, isOnline)

/** The request got no usable answer, as opposed to being refused. */
export function isNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { name, message, cause } = error as { name?: string; message?: string; cause?: unknown }
  return ['AuthRetryableFetchError', 'FunctionsFetchError', 'AbortError', 'TimeoutError'].includes(name ?? '')
    || /failed to fetch|networkerror|load failed|network request failed|fetch failed|aborted|timed out|couldn’t connect/i.test(message ?? '')
    || isNetworkError(cause)
}
