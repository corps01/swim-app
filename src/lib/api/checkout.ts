import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'
import type { Payment } from './paypal'

export type HostedProvider = 'stripe' | 'square'
export const providerName = (provider?: string) => provider === 'stripe' ? 'Stripe' : provider === 'square' ? 'Square' : 'PayPal'

export interface HostedConnection {
  state: 'setup' | 'disconnected' | 'pending' | 'restricted' | 'connected' | 'duplicate' | 'expired' | 'unavailable'
  account?: string
  url?: string
}

export async function paymentAccount(provider: HostedProvider, action: 'status' | 'start' | 'finish' | 'disconnect',
  extra: { consent?: boolean; code?: string; state?: string } = {}): Promise<HostedConnection> {
  const { data, error } = await getSupabaseClient().functions.invoke('payment-accounts', { body: { provider, action, ...extra } })
  if (error || !data?.state) throw new Error(`Could not reach ${providerName(provider)}.`)
  return data
}

export interface PaymentOptions { paypal: boolean; stripe: boolean; square: boolean }

export async function paymentOptions(bookingRequestId: string): Promise<PaymentOptions> {
  const { data, error } = await getSupabaseClient().functions.invoke('hosted-checkout', { body: { bookingRequestId, action: 'options' } })
  if (error) throw new Error(formatAppError(error))
  return data
}

/** Opens the provider's own payment page. A receipt comes back when the booking was already paid. */
export async function startCheckout(bookingRequestId: string, provider: HostedProvider): Promise<{ url?: string; payment?: Payment }> {
  const { data, error } = await getSupabaseClient().functions.invoke('hosted-checkout', { body: { bookingRequestId, provider, action: 'start' } })
  if (error || !(data?.url || data?.payment)) throw new Error(`${providerName(provider)} checkout could not open. Refresh Payments before trying again.`)
  return data
}

export async function checkCheckout(bookingRequestId: string): Promise<Payment | null> {
  const { data, error } = await getSupabaseClient().functions.invoke('hosted-checkout', { body: { bookingRequestId, action: 'check' } })
  if (error) throw new Error(formatAppError(error))
  return data.payment
}
