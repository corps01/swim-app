import { Capacitor } from '@capacitor/core'

/** The website stays in the same tab so the provider can return to it. The phone app uses the browser. */
export function openProviderPage(url: string) {
  if (Capacitor.isNativePlatform()) window.open(url, '_blank')
  else window.location.assign(url)
}
