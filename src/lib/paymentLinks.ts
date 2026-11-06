import type { PaymentMethod } from '../types/database'

export const paymentProviders = {
  paypal: 'PayPal', square: 'Square', venmo: 'Venmo',
  zelle: 'Zelle', cashapp: 'Cash App', custom: 'Other',
}

export function checkoutLink(method: PaymentMethod): string | undefined {
  const hosts = method.provider === 'paypal' ? ['paypal.me', 'paypal.com']
    : method.provider === 'square' ? ['square.link', 'squareup.com', 'square.site'] : []
  const value = method.account_identifier.trim()
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname === '/') return
    if (hosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) return url.href
  } catch {
    // Older methods can contain an email or handle instead of a checkout link.
  }
}
